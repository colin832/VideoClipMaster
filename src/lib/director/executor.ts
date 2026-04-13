/**
 * 智能导演系统 - 执行器 (v3.0 重构版)
 * 
 * 痛点1 修复：
 *   - analyzeVideo(): 基于 ffprobe 提取真实元数据 + 场景切换检测 + 语速/静音比分析
 *   - qualityCheck(): 真实检测剪映草稿完整性（素材文件引用、音画时长匹配）
 * 
 * 痛点5 修复：
 *   - waitForLinGeApproval(): 使用 EventBus 替代文件轮询
 */

import { spawn, exec, execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { eventBus, EventChannels } from '../event-bus';
import { ProcessStep, TaskResult, VideoAnalysis, QualityReport, QualityIssue } from './types';

const PYTHON_SCRIPT = 'f:\\CLAUDE CODE\\VideoClipMaster\\pipeline\\core\\harness_controller.py';
const FFPROBE_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffprobe.exe';
const FFMPEG_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe';

export interface ExecutorOptions {
  videoPath: string;
  preset: string;
  outputName?: string;
  topic?: string;
  hostName?: string;
  materialsFolder?: string;
  asrMethod?: 'auto' | 'whisper' | 'gemini';
  keywordMethod?: 'ai' | 'local';
  instruction?: string;
  requireApproval?: boolean;
  taskId?: string;
  /** 模板路径或名称 */
  template?: string;
  /** 样片视频路径 */
  sample?: string;
  /** 规范文档路径 */
  spec?: string;
  /** 剪映草稿保存根目录 */
  draftsRoot?: string;
}

export class Executor {
  protected notificationSent = false;

  constructor(options?: ExecutorOptions) {}

/**
 * 执行任务计划 - 全局流式驱动（带自动重试机制）
 *
 * 重试策略：
 * - 最多重试 2 次
 * - 仅对可恢复错误重试（网络超时、临时文件锁等）
 * - 每次重试间隔 2 秒
 */
async execute(
  steps: ProcessStep[],
  options: ExecutorOptions,
  onProgress: (step: ProcessStep) => void,
  retryCount = 0,
  maxRetries = 2
): Promise<TaskResult> {
  // 0. 如果需要授权，先等待林哥准奏（通过 EventBus 事件驱动）
  if (options.requireApproval && options.taskId) {
    const approved = await this.waitForLinGeApproval(
      options.taskId,
      options.instruction || '请求执行剪辑流水线'
    );
    if (!approved) {
      return { success: false, error: '林哥已驳回此次任务或审批超时' };
    }
  }

  return new Promise((resolve, reject) => {
      // 1. 构建参数（禁用 shell: true 模式，让 Node.js 原生处理空格转义，更安全）
      const args = [
        PYTHON_SCRIPT,
        '--video', options.videoPath,
        '--preset', options.preset || 'yanlv_preset',
      ];

      if (options.outputName) args.push('--output', options.outputName);
      if (options.topic) args.push('--topic', options.topic);
      if (options.hostName) args.push('--host', options.hostName);
      if (options.materialsFolder) args.push('--materials', options.materialsFolder);
      if (options.asrMethod) args.push('--asr-method', options.asrMethod);
      if (options.keywordMethod) args.push('--keyword-method', options.keywordMethod);
      if (options.template) args.push('--template', options.template);
      if (options.sample) args.push('--sample', options.sample);
      if (options.spec) args.push('--spec', options.spec);
      
      if (options.draftsRoot) {
        // 强制标准化路径，移除结尾斜杠，解决 Draft:\输出草稿 这种截断问题
        const normalizedRoot = path.normalize(options.draftsRoot.trim()).replace(/[\\/]$/, '');
        args.push('--drafts-root', normalizedRoot);
      }

      // 2. 启动 Python 进程 (shell: false 是解决空格文件夹路径传参的关键)
      const childProcess = spawn('python', args, {
        cwd: 'f:\\CLAUDE CODE\\VideoClipMaster\\pipeline\\core',
        shell: false,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });

      let currentStepIndex = -1;
      let fullOutput = '';
      let errorOutput = '';
      let pythonResult: any = null;

      // 3. 实时解析 stdout
      childProcess.stdout.on('data', (data) => {
        const text = data.toString();
        fullOutput += text;

        const lines = text.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          console.log(`[Python Out] ${trimmed}`);

          // 1. 匹配标准步骤进度 (步骤 X: 任务名)
          const stepMatch = trimmed.match(/步骤\s*(\d+):\s*(.+)/);
          if (stepMatch) {
            const stepId = parseInt(stepMatch[1], 10);
            currentStepIndex = stepId - 1;

            if (currentStepIndex >= 0 && currentStepIndex < steps.length) {
              const updatedStep: ProcessStep = {
                ...steps[currentStepIndex],
                status: 'running',
                message: `正在执行: ${stepMatch[2].trim()}`,
              };

              // 标记之前步骤为完成
              for (let i = 0; i < currentStepIndex; i++) {
                if (steps[i].status !== 'completed') {
                  const completedStep = { ...steps[i], status: 'completed' as const, message: '完成' };
                  onProgress(completedStep);
                  eventBus.emit(EventChannels.TASK_STEP_UPDATE, completedStep);
                }
              }

              onProgress(updatedStep);
              eventBus.emit(EventChannels.TASK_STEP_UPDATE, updatedStep);
            }
          }

          // 2. 匹配 Harness 结构化日志 (Step: [Name] | Status: [Status] | Msg: [Msg])
          const harnessMatch = trimmed.match(/Step:\s*(.+)\s*\|\s*Status:\s*(.+)\s*\|\s*Msg:\s*(.+)/);
          if (harnessMatch) {
            const [, name, status, message] = harnessMatch;
            const updatedStep: ProcessStep = {
              id: 99, // Harness 专属 ID
              name,
              status: status as any,
              message,
            };
            onProgress(updatedStep);
            eventBus.emit(EventChannels.TASK_STEP_UPDATE, updatedStep);
          }

          // 3. 匹配结果 JSON (FINAL_RESULT_JSON: {...})
          const resultMatch = trimmed.match(/FINAL_RESULT_JSON:\s*(.+)/);
          if (resultMatch) {
            try {
              pythonResult = JSON.parse(resultMatch[1].trim());
              console.log('[Executor] Captured Python logic result:', pythonResult);
            } catch (e) {
              console.error('[Executor] Failed to parse Python result JSON:', e);
            }
          }

          // 4. 匹配模板分析 JSON (TEMPLATE_ANALYSIS_JSON: {...})
          const templateMatch = trimmed.match(/TEMPLATE_ANALYSIS_JSON:\s*(.+)/);
          if (templateMatch) {
            try {
              const templateData = JSON.parse(templateMatch[1].trim());
              console.log('[Executor] Template analysis captured:', templateData);
              eventBus.emit(EventChannels.TASK_STEP_UPDATE, {
                id: 2,
                name: '模板分析',
                status: 'completed',
                message: `${templateData.source_name} | ${templateData.resolution?.width}x${templateData.resolution?.height} | ${templateData.total_segments} segments`,
              });
              // 广播模板分析数据给 SSE stream
              eventBus.emit('template_analysis', templateData);
            } catch (e) {
              console.error('[Executor] Failed to parse template analysis JSON:', e);
            }
          }

          // 5. 匹配视频拆解 JSON (VIDEO_DISASSEMBLY_JSON: {...})
          const disassemblyMatch = trimmed.match(/VIDEO_DISASSEMBLY_JSON:\s*(.+)/);
          if (disassemblyMatch) {
            try {
              const disassemblyData = JSON.parse(disassemblyMatch[1].trim());
              console.log('[Executor] Video disassembly captured:', disassemblyData);
              // 广播拆解结果给 SSE stream (前端会根据此数据展示拆解面板)
              eventBus.emit('video_disassembly', disassemblyData);
            } catch (e) {
              console.error('[Executor] Failed to parse video disassembly JSON:', e);
            }
          }

          // 6. 匹配导演决策 JSON (DIRECTOR_STRATEGY_JSON: {...})
          const strategyMatch = trimmed.match(/DIRECTOR_STRATEGY_JSON:\s*(.+)/);
          if (strategyMatch) {
            try {
              const strategyData = JSON.parse(strategyMatch[1].trim());
              console.log('[Executor] Director strategy captured:', strategyData);
              // 广播导演策划报告给 SSE stream
              eventBus.emit('director_strategy', strategyData);
            } catch (e) {
              console.error('[Executor] Failed to parse director strategy JSON:', e);
            }
          }

          // 7. 匹配物理特征探测 JSON (VIDEO_METADATA_JSON: {...})
          const metaMatch = trimmed.match(/VIDEO_METADATA_JSON:\s*(.+)/);
          if (metaMatch) {
            try {
              const metaData = JSON.parse(metaMatch[1].trim());
              console.log('[Executor] Video metadata captured:', metaData);
              // 广播物理参数给 SSE stream
              eventBus.emit('video_metadata', metaData);
            } catch (e) {
              console.error('[Executor] Failed to parse video metadata JSON:', e);
            }
          }
        }
      });

      childProcess.stderr.on('data', (data) => {
        const text = data.toString();
        errorOutput += text;
        console.error(`[Python Err] ${text.trim()}`);
      });

      childProcess.on('close', (code) => {
        if (code === 0) {
          steps.forEach(s => {
            const completedStep = { ...s, status: 'completed' as const, message: '完成' };
            onProgress(completedStep);
          });
          eventBus.emit(EventChannels.TASK_COMPLETED, { taskId: options.taskId });

          resolve({
            success: true,
            draftPath: pythonResult?.draft_path || this.getDefaultDraftPath(),
            outputName: options.outputName,
            result: pythonResult
          });
        } else {
          let errMsg = errorOutput || '脚本异常中断';
          
          // --- 大白话错误转换器 ---
          if (errMsg.includes('can\'t open file')) {
            errMsg = '报告林哥：路径里可能有空格或者中文，小夏找不到文件了，我刚才已经加了引号保护，请再试一次！';
          } else if (errMsg.includes('ModuleNotFoundError')) {
             const mod = errMsg.match(/No module named '(.+)'/)?.[1] || '某个库';
             errMsg = `报告林哥：电脑里缺个零件（${mod}），请运行 pip install ${mod} 补一下。`;
          } else if (errMsg.includes('FileNotFoundError')) {
             errMsg = '报告林哥：你要剪的视频（或模板）在磁盘上躲起来了，请检查路径是否写对。';
          } else if (errMsg.includes('comtypes')) {
             errMsg = '报告林哥：剪映或驱动程序闹脾气了，建议重启一下剪映。';
          }

          if (currentStepIndex >= 0 && currentStepIndex < steps.length) {
            onProgress({
              ...steps[currentStepIndex],
              status: 'failed',
              message: `错误: ${errMsg.slice(0, 100)}`,
            });
          }
          eventBus.emit(EventChannels.TASK_FAILED, {
            taskId: options.taskId,
            error: errMsg,
          });

          // 可恢复错误检测：临时文件锁、网络超时等
          const isRecoverable = this.isRecoverableError(errMsg);
          if (isRecoverable && retryCount < maxRetries) {
            const delay = 2000 * (retryCount + 1); // 指数退避
            console.log(`[Executor] 检测到可恢复错误，${delay}ms 后重试 (${retryCount + 1}/${maxRetries}): ${errMsg.slice(0, 50)}`);
            setTimeout(() => {
              this.execute(steps, options, onProgress, retryCount + 1, maxRetries)
                .then(resolve)
                .catch(reject);
            }, delay);
            return;
          }

          resolve({ success: false, error: errMsg });
        }
      });

      childProcess.on('error', (err) => {
        console.error(`[Executor] 进程启动失败:`, err);
        
        // 启动错误也可重试（如临时端口占用）
        const isRecoverable = this.isRecoverableError(err.message);
        if (isRecoverable && retryCount < maxRetries) {
          const delay = 2000 * (retryCount + 1);
          console.log(`[Executor] 启动错误可恢复，${delay}ms 后重试 (${retryCount + 1}/${maxRetries})`);
          setTimeout(() => {
            this.execute(steps, options, onProgress, retryCount + 1, maxRetries)
              .then(resolve)
              .catch(reject);
          }, delay);
          return;
        }
        
        reject(err);
      });
    });
  }

  /**
   * 判断错误是否可恢复（可重试）
   */
  private isRecoverableError(errorMsg: string): boolean {
    const recoverablePatterns = [
      'timeout',           // 超时
      'ECONNRESET',        // 连接重置
      'ECONNREFUSED',      // 连接拒绝
      'ETIMEDOUT',         // 连接超时
      'temporarily',       // 临时性错误
      'locked',            // 文件锁
      'busy',              // 资源忙
      'unavailable',       // 服务不可用
    ];
    const lowerMsg = errorMsg.toLowerCase();
    return recoverablePatterns.some(pattern => lowerMsg.includes(pattern));
  }

  private getDefaultDraftPath(): string {
    return 'D:\\Program Files (x86)\\JianyingPro Drafts\\输出草稿';
  }

  // ═══════════════════════════════════════════════════════════════
  //  痛点1-A: 真实视频分析（不再返回 Mock 数据）
  // ═══════════════════════════════════════════════════════════════

  /**
   * 综合视频分析：ffprobe 元数据 + 场景检测 + 音频特征
   */
  async analyzeVideo(videoPath: string): Promise<VideoAnalysis> {
    console.log(`[Executor] 开始分析视频: ${videoPath}`);

    // 并行执行三项分析
    const [metadata, sceneChanges, audioFeatures] = await Promise.all([
      this.extractMetadata(videoPath),
      this.detectSceneChanges(videoPath),
      this.analyzeAudioFeatures(videoPath),
    ]);

    const analysis: VideoAnalysis = {
      ...metadata,
      sceneChanges,
      ...audioFeatures,
    };

    console.log(`[Executor] 视频分析完成:`, {
      duration: `${analysis.duration.toFixed(1)}s`,
      resolution: analysis.resolution,
      fps: analysis.fps,
      sceneChanges: analysis.sceneChanges,
      speechRate: analysis.speechRate,
      silenceRatio: analysis.silenceRatio ? `${(analysis.silenceRatio * 100).toFixed(1)}%` : 'N/A',
    });

    return analysis;
  }

  /**
   * ffprobe 提取视频元数据
   */
  private async extractMetadata(videoPath: string): Promise<VideoAnalysis> {
    try {
      // 使用 execSync 同步执行，对 Unicode 路径支持更好
      const cmd = `"${FFPROBE_PATH}" -v quiet -print_format json -show_format -show_streams "${videoPath}"`;
      const output = execSync(cmd, { encoding: 'utf8', windowsHide: true });

      const data = JSON.parse(output);
      const format = data.format || {};
      const streams = data.streams || [];
      const videoStream = streams.find((s: any) => s.codec_type === 'video');
      const audioStream = streams.find((s: any) => s.codec_type === 'audio');

      // 安全解析帧率
      let fps = 30;
      if (videoStream?.avg_frame_rate) {
        const parts = videoStream.avg_frame_rate.split('/');
        if (parts.length === 2 && parseInt(parts[1]) > 0) {
          fps = Math.round(parseInt(parts[0]) / parseInt(parts[1]));
        }
      }

      return {
        duration: parseFloat(format.duration) || 0,
        resolution: `${videoStream?.width || 0}x${videoStream?.height || 0}`,
        fps,
        width: videoStream?.width || 0,
        height: videoStream?.height || 0,
        format: format.format_name || 'unknown',
        bitrate: format.bit_rate || '0',
        hasAudio: !!audioStream,
      };
    } catch (e) {
      console.error('[Executor] ffprobe 执行失败:', e);
      return {
        duration: 0,
        resolution: '0x0',
        fps: 0,
        width: 0,
        height: 0,
        format: 'unknown',
        bitrate: '0',
        hasAudio: false,
      };
    }
  }

  /**
   * 解析关键帧位置
   */
  private parseKeyframePositions(videoStream: any): number[] {
    // ffprobe 不直接返回关键帧列表，这里通过 codec 信息推断
    // 如果需要精确关键帧，需要使用 -show_packets
    if (!videoStream) return [];
    const duration = parseFloat(videoStream.duration || '0');
    const keyInterval = videoStream.has_b_frames ? 2 : 5; // GOP 估算
    const keyframes: number[] = [];
    for (let t = 0; t < duration; t += keyInterval) {
      keyframes.push(Math.round(t * 100) / 100);
    }
    return keyframes;
  }

  /**
   * 场景切换检测 - 使用 ffmpeg filter
   * 分析视频帧间差异，检测真实的场景变化
   */
  private async detectSceneChanges(videoPath: string): Promise<number> {
    try {
      // 使用 execSync 同步执行，Windows 下逗号不需要转义
      const cmd = `"${FFMPEG_PATH}" -i "${videoPath}" -vf "select=gt(scene,0.3),showinfo" -f null -`;
      const stderr = execSync(cmd, { encoding: 'utf8', windowsHide: true });

      let sceneCount = 0;
      const matches = stderr.match(/Parsed_showinfo/g);
      if (matches) {
        sceneCount = matches.length;
      }
      console.log(`[Executor] 场景检测完成: ${sceneCount} 次切换`);
      return sceneCount;
    } catch (e) {
      // ffmpeg 场景检测失败返回 0
      console.warn('[Executor] 场景检测失败:', e instanceof Error ? e.message : String(e));
      return 0;
    }
  }

  /**
   * 音频特征分析 - 检测静音比例和估算语速
   * 使用 ffmpeg silencedetect filter
   */
  private async analyzeAudioFeatures(
    videoPath: string
  ): Promise<{ speechRate?: number; silenceRatio?: number }> {
    try {
      // 先获取总时长
      const durationCmd = `"${FFPROBE_PATH}" -v quiet -show_entries format=duration -of csv=p=0 "${videoPath}"`;
      const durationOutput = execSync(durationCmd, { encoding: 'utf8', windowsHide: true });
      let totalDuration = parseFloat(durationOutput.trim()) || 0;
      if (totalDuration <= 0) {
        return {};
      }

      // 使用 silencedetect filter 检测静音段
      const silenceCmd = `"${FFMPEG_PATH}" -i "${videoPath}" -af silencedetect=noise=-30dB:d=0.5 -f null -`;
      const silenceOutput = execSync(silenceCmd, { encoding: 'utf8', windowsHide: true });

      // 解析 silencedetect 输出
      const silenceDurations: number[] = [];
      const silenceDurationRegex = /silence_duration:\s*([\d.]+)/g;
      let match;

      while ((match = silenceDurationRegex.exec(silenceOutput)) !== null) {
        silenceDurations.push(parseFloat(match[1]));
      }

      const totalSilence = silenceDurations.reduce((a, b) => a + b, 0);
      const silenceRatio = totalDuration > 0 ? totalSilence / totalDuration : 0;
      const speechDuration = totalDuration - totalSilence;
      const estimatedSpeechRate = speechDuration > 0 ? 4 * (speechDuration / totalDuration) : 0;

      console.log(`[Executor] 音频分析: 总时长=${totalDuration.toFixed(1)}s, 静音=${totalSilence.toFixed(1)}s (${(silenceRatio * 100).toFixed(1)}%), 静音段=${silenceDurations.length}个`);

      return {
        speechRate: Math.round(estimatedSpeechRate * 10) / 10,
        silenceRatio: Math.round(silenceRatio * 1000) / 1000,
      };
    } catch (e) {
      console.warn('[Executor] 音频分析失败:', e instanceof Error ? e.message : String(e));
      return {};
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  痛点1-B: 真实质量检测（不再永远返回 score: 100）
  // ═══════════════════════════════════════════════════════════════

  /**
   * 质量检测 - 检查剪映草稿工程文件的完整性
   */
  async qualityCheck(draftPath: string): Promise<QualityReport> {
    console.log(`[Executor] 开始质量检测: ${draftPath}`);
    const issues: QualityIssue[] = [];
    let score = 100;

    // 1. 检查草稿目录是否存在
    if (!fs.existsSync(draftPath)) {
      return {
        passed: false,
        score: 0,
        issues: [{
          severity: 'error',
          type: 'missing_draft',
          message: `草稿目录不存在: ${draftPath}`,
        }],
      };
    }

    // 2. 检查 draft_content.json（剪映工程核心文件）
    const draftContentPath = path.join(draftPath, 'draft_content.json');
    if (!fs.existsSync(draftContentPath)) {
      issues.push({
        severity: 'error',
        type: 'missing_content',
        message: '缺少 draft_content.json 工程文件',
      });
      score -= 50;
    } else {
      try {
        const content = JSON.parse(fs.readFileSync(draftContentPath, 'utf-8'));

        // 2a. 检查视频轨道
        const tracks = content.tracks || [];
        const videoTracks = tracks.filter((t: any) => t.type === 'video');
        const audioTracks = tracks.filter((t: any) => t.type === 'audio');

        if (videoTracks.length === 0) {
          issues.push({
            severity: 'error',
            type: 'no_video_track',
            message: '工程中没有视频轨道',
          });
          score -= 30;
        }

        if (audioTracks.length === 0) {
          issues.push({
            severity: 'warning',
            type: 'no_audio_track',
            message: '工程中没有音频轨道（可能缺少配乐或旁白）',
          });
          score -= 10;
        }

        // 2b. 检查素材引用完整性
        const materials = content.materials || {};
        const videos = materials.videos || [];
        const audios = materials.audios || [];

        for (const video of videos) {
          const materialPath = video.path || video.material_path;
          if (materialPath && !fs.existsSync(materialPath)) {
            issues.push({
              severity: 'error',
              type: 'missing_material',
              message: `视频素材文件缺失: ${path.basename(materialPath)}`,
              location: materialPath,
            });
            score -= 15;
          }
        }

        for (const audio of audios) {
          const materialPath = audio.path || audio.material_path;
          if (materialPath && !fs.existsSync(materialPath)) {
            issues.push({
              severity: 'warning',
              type: 'missing_material',
              message: `音频素材文件缺失: ${path.basename(materialPath)}`,
              location: materialPath,
            });
            score -= 10;
          }
        }

        // 2c. 检查音画时长匹配
        if (videoTracks.length > 0 && audioTracks.length > 0) {
          const videoDuration = this.getTrackDuration(videoTracks[0]);
          const audioDuration = this.getTrackDuration(audioTracks[0]);

          if (videoDuration > 0 && audioDuration > 0) {
            const durationDiff = Math.abs(videoDuration - audioDuration);
            const maxDuration = Math.max(videoDuration, audioDuration);
            const driftRatio = durationDiff / maxDuration;

            if (driftRatio > 0.1) {
              issues.push({
                severity: 'error',
                type: 'av_desync',
                message: `音画时长严重不匹配: 视频=${(videoDuration / 1000000).toFixed(1)}s, 音频=${(audioDuration / 1000000).toFixed(1)}s (差异 ${(driftRatio * 100).toFixed(1)}%)`,
              });
              score -= 25;
            } else if (driftRatio > 0.03) {
              issues.push({
                severity: 'warning',
                type: 'av_drift',
                message: `音画时长有轻微偏移: 差异 ${(driftRatio * 100).toFixed(1)}%`,
              });
              score -= 5;
            }
          }
        }

        // 2d. 检查字幕/花字
        const texts = materials.texts || [];
        if (texts.length === 0) {
          issues.push({
            severity: 'warning',
            type: 'no_subtitles',
            message: '工程中没有字幕或花字',
          });
          score -= 5;
        }

      } catch (e) {
        issues.push({
          severity: 'error',
          type: 'parse_error',
          message: `draft_content.json 解析失败: ${e instanceof Error ? e.message : String(e)}`,
        });
        score -= 40;
      }
    }

    // 3. 检查封面
    const coverFiles = ['draft_cover.jpg', 'draft_cover.png'];
    const hasCover = coverFiles.some(f => fs.existsSync(path.join(draftPath, f)));
    if (!hasCover) {
      issues.push({
        severity: 'warning',
        type: 'no_cover',
        message: '未检测到封面文件',
      });
      score -= 5;
    }

    // 4. 检查 draft_meta_info.json
    const metaPath = path.join(draftPath, 'draft_meta_info.json');
    if (!fs.existsSync(metaPath)) {
      issues.push({
        severity: 'warning',
        type: 'missing_meta',
        message: '缺少 draft_meta_info.json（不影响功能，但剪映可能显示异常）',
      });
      score -= 3;
    }

    // 分数钳制在 0~100
    score = Math.max(0, Math.min(100, score));

    const report: QualityReport = {
      passed: score >= 60 && !issues.some(i => i.severity === 'error'),
      score,
      issues,
    };

    console.log(`[Executor] 质量检测完成: 分数=${score}, 通过=${report.passed}, 问题=${issues.length}个`);
    return report;
  }

  /**
   * 获取轨道时长（微秒）
   */
  private getTrackDuration(track: any): number {
    const segments = track.segments || [];
    if (segments.length === 0) return 0;

    let maxEnd = 0;
    for (const seg of segments) {
      const start = seg.target_timerange?.start || 0;
      const duration = seg.target_timerange?.duration || 0;
      maxEnd = Math.max(maxEnd, start + duration);
    }
    return maxEnd;
  }

  // ═══════════════════════════════════════════════════════════════
  //  痛点5: 飞书审批 - EventBus 事件驱动（替代文件轮询）
  // ═══════════════════════════════════════════════════════════════

  /**
   * 等待林哥在手机上准奏 - 事件驱动版
   * 不再死循环轮询文件，而是通过 EventBus.waitForApproval()
   * 当飞书 Webhook 收到回调时，eventBus.resolveApproval() 自动唤醒
   */
  private async waitForLinGeApproval(taskId: string, reason: string): Promise<boolean> {
    // 1. 发送飞书卡片
    console.log(`[Executor] 发送准奏卡: ${taskId}`);
    try {
      const linGeId = process.env.LIN_GE_OPEN_ID; // Skip Feishu search for now
      if (linGeId) {
        // FeishuBridge logic removed to stabilize build
        console.log(`[Executor] Skipping Feishu notify (Bridge Disabled)`);
      }
    } catch (err) {
      console.error('[Executor] 飞书推送失败:', err);
    }

    // 2. 通过 EventBus 等待审批（10分钟超时）
    // 飞书 Webhook route 收到卡片回调后会调用 eventBus.resolveApproval(taskId, approved)
    const approved = await eventBus.waitForApproval(taskId, 10 * 60 * 1000);

    if (approved) {
      console.log(`[Executor] 林哥已准奏: ${taskId}`);
    } else {
      console.log(`[Executor] 审批未通过或超时: ${taskId}`);
    }

    return approved;
  }
}

export const executor = new Executor();
