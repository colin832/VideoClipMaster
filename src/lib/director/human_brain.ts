/**
 * human_brain.ts - 人工审批模式的大脑包装器 v1.0
 *
 * 工作模式：
 * 1. 分析视频 + 生成建议
 * 2. 暂停，等待林哥审批（通过飞书/Oasis推送卡片）
 * 3. 林哥同意/修改/拒绝
 * 4. 根据决策执行或取消
 */

import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { EventEmitter } from 'events';
import { eventBus, EventChannels } from '../event-bus';

const FFPROBE_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffprobe.exe';
const FFMPEG_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe';

export interface VideoAnalysis {
  duration: number;
  resolution: string;
  fps: number;
  width: number;
  height: number;
  format: string;
  bitrate: string;
  hasAudio: boolean;
  sceneChanges?: number;
  speechRate?: number;
  silenceRatio?: number;
}

export interface TaskSuggestion {
  taskId: string;
  videoPath: string;
  analysis: VideoAnalysis;
  suggestedPreset: string;
  suggestedSteps: string[];
  estimatedDuration: string;
  riskLevel: 'low' | 'medium' | 'high';
  notes: string;
}

export interface TaskDecision {
  taskId: string;
  decision: 'approve' | 'reject' | 'modify';
  modifiedParams?: Partial<TaskSuggestion>;
  reason?: string;
  decidedAt: string;
  decidedBy: string;
}

export class HumanBrain extends EventEmitter {
  private approvalCache: Map<string, TaskDecision> = new Map();
  private pendingTasks: Map<string, TaskSuggestion> = new Map();

  constructor() {
    super();
    this.setupEventListeners();
  }

  private setupEventListeners() {
    // 监听飞书审批回调
    eventBus.on(EventChannels.APPROVAL_RESOLVED, (data: any) => {
      if (data.taskId && this.pendingTasks.has(data.taskId)) {
        const decision: TaskDecision = {
          taskId: data.taskId,
          decision: data.approved ? 'approve' : 'reject',
          reason: data.reason || '',
          decidedAt: new Date().toISOString(),
          decidedBy: 'lin_ge',
        };
        this.handleDecision(decision);
      }
    });
  }

  /**
   * 分析视频并生成建议（人工审批模式）
   */
  async analyzeAndSuggest(
    videoPath: string,
    instruction: string
  ): Promise<TaskSuggestion> {
    const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    console.log(`[HumanBrain] 开始分析: ${videoPath}`);

    // 1. 视频分析
    const analysis = await this.analyzeVideo(videoPath);

    // 2. 根据指令生成建议
    const suggestion = this.generateSuggestion(taskId, videoPath, instruction, analysis);

    // 3. 保存到待审批队列
    this.pendingTasks.set(taskId, suggestion);

    // 4. 发送审批请求到飞书
    await this.requestApproval(suggestion);

    // 5. 发送待审批状态事件
    this.emit('waiting_approval', suggestion);

    console.log(`[HumanBrain] 等待审批: ${taskId}`);

    return suggestion;
  }

  /**
   * 视频分析
   */
  private async analyzeVideo(videoPath: string): Promise<VideoAnalysis> {
    return new Promise((resolve) => {
      const cmd = [
        '-v', 'quiet',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        videoPath,
      ];

      const proc = spawn(FFPROBE_PATH, cmd);
      let output = '';
      let errOutput = '';

      proc.stdout.on('data', (data) => (output += data));
      proc.stderr.on('data', (data) => (errOutput += data));

      proc.on('close', (code) => {
        if (code === 0 && output.trim()) {
          try {
            const data = JSON.parse(output);
            const format = data.format || {};
            const streams = data.streams || [];
            const videoStream = streams.find((s: any) => s.codec_type === 'video');
            const audioStream = streams.find((s: any) => s.codec_type === 'audio');

            let fps = 30;
            if (videoStream?.avg_frame_rate) {
              const parts = videoStream.avg_frame_rate.split('/');
              if (parts.length === 2 && parseInt(parts[1]) > 0) {
                fps = Math.round(parseInt(parts[0]) / parseInt(parts[1]));
              }
            }

            resolve({
              duration: parseFloat(format.duration) || 0,
              resolution: `${videoStream?.width || 0}x${videoStream?.height || 0}`,
              fps,
              width: videoStream?.width || 0,
              height: videoStream?.height || 0,
              format: format.format_name || 'unknown',
              bitrate: format.bit_rate || '0',
              hasAudio: !!audioStream,
              sceneChanges: 0,
              speechRate: 3.5,
              silenceRatio: 0.15,
            });
            return;
          } catch (e) {
            console.error('[HumanBrain] ffprobe解析失败:', e);
          }
        }

        resolve({
          duration: 0,
          resolution: '0x0',
          fps: 0,
          width: 0,
          height: 0,
          format: 'unknown',
          bitrate: '0',
          hasAudio: false,
        });
      });

      proc.on('error', () => {
        resolve({
          duration: 0,
          resolution: '0x0',
          fps: 0,
          width: 0,
          height: 0,
          format: 'unknown',
          bitrate: '0',
          hasAudio: false,
        });
      });
    });
  }

  /**
   * 根据指令生成建议
   */
  private generateSuggestion(
    taskId: string,
    videoPath: string,
    instruction: string,
    analysis: VideoAnalysis
  ): TaskSuggestion {
    // 预设选择逻辑
    let preset = 'YLmuban';
    let riskLevel: 'low' | 'medium' | 'high' = 'low';
    let notes = '';

    const instLower = instruction.toLowerCase();

    if (instLower.includes('搞笑') || instLower.includes('幽默')) {
      preset = 'comedy';
      notes = '检测到搞笑风格，自动选择喜剧预设';
    } else if (instLower.includes('知识') || instLower.includes('教程')) {
      preset = 'education';
      notes = '检测到知识类内容，使用教育预设';
    } else if (instLower.includes('商务') || instLower.includes('专业')) {
      preset = 'business';
      notes = '检测到商务场景，使用专业预设';
    }

    // 时长风险评估
    if (analysis.duration > 300) {
      riskLevel = 'high';
      notes += ' 警告：视频较长(>5分钟)，处理时间较长';
    } else if (analysis.duration > 120) {
      riskLevel = 'medium';
    }

    // 预估时间
    const estimatedMinutes = Math.ceil(analysis.duration / 60) + 2;

    return {
      taskId,
      videoPath,
      analysis,
      suggestedPreset: preset,
      suggestedSteps: [
        '模板解析',
        '语音转写',
        '静音剪除',
        '关键词提取',
        '素材识别',
        '创建工程',
        '应用样式',
        '生成封面',
        '保存草稿',
      ],
      estimatedDuration: `约${estimatedMinutes}分钟`,
      riskLevel,
      notes,
    };
  }

  /**
   * 请求审批（通过 EventBus 发送审批卡片）
   */
  private async requestApproval(suggestion: TaskSuggestion): Promise<void> {
    const taskId = suggestion.taskId;

    // 通过 EventBus 发送审批请求
    // 前端或飞书监听器会收到这个事件并展示审批卡片
    eventBus.emit(EventChannels.APPROVAL_PENDING, {
      taskId,
      type: 'video_task',
      suggestion,
      message: `林哥，收到新剪辑任务，请审批：\n\n📹 ${suggestion.videoPath}\n⏱ ${suggestion.estimatedDuration}\n🎯 预设: ${suggestion.suggestedPreset}\n⚠️ 风险等级: ${suggestion.riskLevel}`,
    });
  }

  /**
   * 处理审批决策
   */
  private handleDecision(decision: TaskDecision): void {
    const suggestion = this.pendingTasks.get(decision.taskId);
    if (!suggestion) {
      console.warn(`[HumanBrain] 未找到待审批任务: ${decision.taskId}`);
      return;
    }

    this.approvalCache.set(decision.taskId, decision);
    this.pendingTasks.delete(decision.taskId);

    if (decision.decision === 'approve') {
      console.log(`[HumanBrain] 任务已批准: ${decision.taskId}`);
      this.emit('approved', { suggestion, decision });
    } else if (decision.decision === 'reject') {
      console.log(`[HumanBrain] 任务已拒绝: ${decision.taskId}`);
      this.emit('rejected', { suggestion, decision });
    } else if (decision.decision === 'modify') {
      console.log(`[HumanBrain] 任务需修改: ${decision.taskId}`);
      this.emit('modified', { suggestion, decision });
    }
  }

  /**
   * 获取决策结果
   */
  getDecision(taskId: string): TaskDecision | undefined {
    return this.approvalCache.get(taskId);
  }

  /**
   * 检查是否已做出决策
   */
  hasDecision(taskId: string): boolean {
    return this.approvalCache.has(taskId);
  }

  /**
   * 等待决策（异步等待）
   */
  async waitForDecision(taskId: string, timeoutMs: number = 10 * 60 * 1000): Promise<TaskDecision | null> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.removeAllListeners(`decision_${taskId}`);
        resolve(null);
      }, timeoutMs);

      this.on(`decision_${taskId}`, (decision: TaskDecision) => {
        clearTimeout(timeout);
        resolve(decision);
      });

      // 同时监听一次性事件
      this.once('approved', (data: any) => {
        if (data.suggestion.taskId === taskId) {
          clearTimeout(timeout);
          resolve(this.approvalCache.get(taskId) || null);
        }
      });

      this.once('rejected', (data: any) => {
        if (data.suggestion.taskId === taskId) {
          clearTimeout(timeout);
          resolve(this.approvalCache.get(taskId) || null);
        }
      });
    });
  }

  /**
   * 获取所有待审批任务
   */
  getPendingTasks(): TaskSuggestion[] {
    return Array.from(this.pendingTasks.values());
  }
}

export const humanBrain = new HumanBrain();
