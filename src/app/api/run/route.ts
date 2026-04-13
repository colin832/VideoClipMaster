/**
 * 视频处理 API - SSE 流式推送进度
 * 
 * v2.0 迁移适配：
 * - 支持新的 Director 系统（brain.ts + executor.ts）
 * - 保持向后兼容旧的 Python 管道模式
 * - 通过 useDirector 参数选择执行引擎
 */
import { spawn } from 'child_process';
import { Readable } from 'stream';
import { TaskPlanner } from '@/lib/director/planner';
import { Executor, ExecutorOptions } from '@/lib/director/executor';
import { StyleLearner } from '@/lib/style-learner';
import { eventBus, EventChannels } from '@/lib/event-bus';
import { ProcessStep } from '@/lib/director/types';

const PYTHON_SCRIPT = 'f:\\CLAUDE CODE\\VideoClipMaster\\pipeline\\core\\generative_builder.py';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      action, // 新增：支持直接操作如 open_in_jianying
      videoPath,
      preset = 'YLmuban',
      template, // 模板路径（自定义模板）
      outputName,
      topic = '口播',
      hostName = '',
      hostTitle = '',
      materialsFolder = '',
      asrMethod: asrMethodInput = 'auto',
      keywordMethod: keywordMethodInput = 'ai',
      instruction,
      useDirector = false, // 新增：是否使用新的 Director 系统
    } = body;

    // 处理特殊 action
    if (action === 'open_in_jianying' && body.draftPath) {
      return openInJianYing(body.draftPath);
    }

    if (!videoPath) {
      return Response.json({ success: false, error: '缺少视频路径' }, { status: 400 });
    }

    // 类型验证
    const asrMethod = ['auto', 'whisper', 'gemini'].includes(asrMethodInput) ? asrMethodInput : 'auto';
    const keywordMethod = ['ai', 'local'].includes(keywordMethodInput) ? keywordMethodInput : 'ai';

    // 根据 useDirector 参数选择执行引擎
    if (useDirector || instruction) {
      // 使用新的 Director 系统
      return runDirectorPipeline({
        videoPath,
        instruction: instruction || `使用预设 ${preset} 处理视频`,
        preset,
        outputName,
        topic,
        hostName,
        hostTitle,
        materialsFolder,
        asrMethod,
        keywordMethod,
      });
    } else {
      // 使用旧的 Python 管道（向后兼容）
      return runLegacyPipeline({
        videoPath,
        preset,
        template,
        outputName,
        topic,
        hostName,
        hostTitle,
        materialsFolder,
        asrMethod,
        keywordMethod,
      });
    }
  } catch (error: any) {
    console.error('[Pipeline] Error:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}

/**
 * 运行新的 Director 系统管道
 */
async function runDirectorPipeline(params: {
  videoPath: string;
  instruction: string;
  preset: string;
  outputName?: string;
  topic: string;
  hostName: string;
  hostTitle: string;
  materialsFolder: string;
  asrMethod: 'auto' | 'whisper' | 'gemini';
  keywordMethod: 'ai' | 'local';
}) {
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      let closed = false;

      const send = (data: object) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch (e) {
          console.error('[SSE] 写入失败:', e);
          closed = true;
        }
      };

      try {
        const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        
        // 1. 通知前端：任务已创建
        send({ type: 'task_created', taskId });

        // 2. 规划任务
        send({ type: 'planning', message: '姐姐小安正在分析指令，规划任务流程...' });
        
        const planner = new TaskPlanner();
        const { steps, preset: selectedPreset, options } = await planner.plan(
          params.instruction,
          params.videoPath
        );

        // 映射为前端步骤格式
        const uiSteps: ProcessStep[] = steps.map((s, i) => ({
          ...s,
          id: i + 1,
        }));

        send({ type: 'steps', steps: uiSteps });

        // 3. 视频分析
        if (options.analyzeVideo) {
          send({ type: 'step_update', step: { id: 1, status: 'running', name: '视频分析' } });
          
          const executor = new Executor();
          const analysis = await executor.analyzeVideo(params.videoPath);
          
          send({
            type: 'analysis',
            message: `时长=${analysis.duration.toFixed(1)}s, 分辨率=${analysis.resolution}, 场景切换=${analysis.sceneChanges || 0}次`,
            analysis,
          });

          send({ type: 'step_update', step: { id: 1, status: 'completed', name: '视频分析' } });

          // 4. 风格学习
          if (options.learnStyle) {
            const styleLearner = new StyleLearner();
            const style = await styleLearner.learnFromVideo(params.videoPath, analysis);
            send({ type: 'analysis', message: `风格推断完成：节奏=${style.rhythm.pace}, 转场=${style.transitions.join('+')}` });
          }
        }

        // 5. 执行流水线
        send({ type: 'progress', message: '妹妹小夏启动执行引擎...', step: 1 });

        const executor = new Executor();
        const progressCallback = (step: ProcessStep) => {
          send({ type: 'step_update', step });
        };

        // 监听 EventBus 事件
        const unsubAuth = eventBus.on(EventChannels.APPROVAL_PENDING, () => {
          send({ type: 'waiting_auth' });
        });
        const unsubResolved = eventBus.on(EventChannels.APPROVAL_RESOLVED, (data) => {
          send({
            type: 'progress',
            message: data.approved ? '林哥已准奏，全线启动！' : '林哥已驳回',
            step: 1,
          });
        });

        const executorOptions: ExecutorOptions = {
          videoPath: params.videoPath,
          preset: selectedPreset,
          outputName: params.outputName || `output_${taskId}`,
          topic: params.topic,
          hostName: params.hostName,
          materialsFolder: params.materialsFolder,
          asrMethod: params.asrMethod,
          keywordMethod: params.keywordMethod,
          instruction: params.instruction,
          taskId,
        };

        const result = await executor.execute(uiSteps, executorOptions, progressCallback);

        // 取消 EventBus 订阅
        unsubAuth();
        unsubResolved();

        // 6. 质量检测
        if (options.qualityCheck && result.success && result.draftPath) {
          send({ type: 'progress', message: '正在进行质量检测...', step: uiSteps.length });
          const report = await executor.qualityCheck(result.draftPath);
          send({ type: 'quality', report });
        }

        // 7. 发送最终结果
        if (result.success) {
          send({
            type: 'completed',
            draftPath: result.draftPath,
            outputName: result.outputName,
            qualityScore: result.qualityReport?.score,
            styleLearned: options.learnStyle,
          });
        } else {
          send({ type: 'error', error: result.error || '流水线执行失败' });
        }

      } catch (err: any) {
        console.error('[Director] Error:', err);
        send({ type: 'error', error: err.message || '未知错误' });
      } finally {
        // 发送结束标记
        if (!closed) {
          try {
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          } catch (_) {}
        }
        try {
          controller.close();
        } catch (_) {}
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

/**
 * 运行旧的 Python 管道（向后兼容）
 */
async function runLegacyPipeline(params: {
  videoPath: string;
  preset: string;
  template?: string;
  outputName?: string;
  topic: string;
  hostName: string;
  hostTitle: string;
  materialsFolder: string;
  asrMethod: 'auto' | 'whisper' | 'gemini';
  keywordMethod: 'ai' | 'local';
}) {
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const sendEvent = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      // 发送进度更新
      const updateProgress = (step: number, total: number, message: string) => {
        sendEvent({
          type: 'progress',
          step,
          total,
          message,
        });
      };

      // 如果路径包含非ASCII字符，先复制到临时位置
      let videoPathToUse = params.videoPath;
      const hasNonAscii = /[^\x00-\x7F]/.test(params.videoPath);
      if (hasNonAscii) {
        const { spawn } = require('child_process');
        const { existsSync, copyFileSync } = require('fs');
        const pathModule = require('path');
        const os = require('os');
        const tempVideoPath = pathModule.join(os.tmpdir(), `video_${Date.now()}.mp4`);
        try {
          const pathBuf = Buffer.from(params.videoPath, 'utf8');
          console.log('[Pipeline] Path bytes:', pathBuf.toString('hex'));
          console.log('[Pipeline] Path exists (raw):', existsSync(params.videoPath));
          if (existsSync(params.videoPath)) {
            copyFileSync(params.videoPath, tempVideoPath);
            videoPathToUse = tempVideoPath;
            console.log('[Pipeline] Copied video to temp path:', tempVideoPath);
          } else {
            console.error('[Pipeline] Source video not found (raw path)');
          }
        } catch (e) {
          console.error('[Pipeline] Failed to copy video:', e);
        }
      }

      // 步骤映射
      const steps = [
        '模板解析', '语音转写', '静音剪除', '关键词提取',
        '素材识别', '创建工程', '应用样式', '生成封面', '保存草稿'
      ];

      // 解析输出行来更新进度
      let currentStep = 0;
      const parseOutput = (line: string) => {
        // 检测步骤进度 "[Debug] → 步骤 1: 模板解析"
        const stepMatch = line.match(/步骤\s*(\d+):\s*(.+)/);
        if (stepMatch) {
          currentStep = parseInt(stepMatch[1], 10);
          const stepName = stepMatch[2].trim();
          const message = `执行中：${stepName}`;
          updateProgress(currentStep, 9, message);
          return;
        }

        // 检测完成消息
        if (line.includes('✅ 成功') || line.includes('成功!')) {
          sendEvent({
            type: 'complete',
            step: 9,
            total: 9,
            message: '处理完成',
          });
          return;
        }

        // 检测错误
        if (line.includes('❌') || line.includes('error') || line.includes('Error')) {
          sendEvent({
            type: 'error',
            error: line,
            step: currentStep,
          });
        }
      };

      // 构建命令
      const args = [
        PYTHON_SCRIPT,
        '--video', videoPathToUse,
        '--preset', params.preset,
        '--topic', params.topic,
        '--asr-method', params.asrMethod,
        '--keyword-method', params.keywordMethod,
      ];

      // 仅在有 template 值时传递
      if (params.template) {
        args.push('--template', params.template);
      }

      if (params.outputName) {
        args.push('--output', params.outputName);
      }
      if (params.hostName) {
        args.push('--host', params.hostName);
      }
      if (params.hostTitle) {
        args.push('--host-title', params.hostTitle);
      }
      if (params.materialsFolder) {
        args.push('--materials', params.materialsFolder);
      }

      console.log('[Legacy Pipeline] Running:', 'python', args.join(' '));

      // 启动 Python 进程 - 通过环境变量传递中文路径
      const ffmpegBin = 'C:/ffmpeg-5.1.2-essentials_build/bin';
      const pythonExe = 'C:/Program Files/python/python.exe';
      const pythonHome = 'C:/Program Files/python';
      const powershellExe = 'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
      const systemRoot = process.env.SystemRoot || 'C:\\Windows';
      const system32 = `${systemRoot}\\System32`;

      // 将视频路径放入环境变量，绕过命令行编码问题
      const env = {
        ...process.env,
        VIDEO_PATH: params.videoPath,
        PATH: `C:/Program Files/python;D:/Program Files (x86)/Microsoft Visual Studio/2019 Community/VC/Tools/MSVC/14.29.30133/bin/Hostx64/x64;C:/Program Files/python/DLLs;${ffmpegBin};${system32}`,
        PYTHONHOME: pythonHome,
        FFPROBE_PATH: `${ffmpegBin}/ffprobe.exe`,
        FFMPEG_PATH: `${ffmpegBin}/ffmpeg.exe`,
        PYTHONIOENCODING: 'utf-8',
        PYTHONLEGACYWINDOWSSTDIO: 'utf-8',
        SystemRoot: systemRoot,
      };

      // 构建PowerShell命令，从环境变量读取路径
      const projectRoot = 'f:\\CLAUDE CODE\\VideoClipMaster\\pipeline\\core';
      const psCommand = `Set-Location '${projectRoot}'; & '${pythonExe}' generative_builder.py`;

      const pythonProcess = spawn(powershellExe, [
        '-NoProfile',
        '-NonInteractive',
        '-Command', psCommand
      ], {
        shell: false,
        env,
      });

      // 处理 stdout
      pythonProcess.stdout.on('data', (data) => {
        const output = data.toString();
        console.log('[Legacy Pipeline stdout]', output);
        output.split('\n').forEach(parseOutput);
      });

      // 处理 stderr
      pythonProcess.stderr.on('data', (data) => {
        const output = data.toString();
        console.error('[Legacy Pipeline stderr]', output);
        output.split('\n').forEach(parseOutput);
      });

      // 处理进程结束
      pythonProcess.on('close', (code) => {
        console.log('[Legacy Pipeline] Process exited with code:', code);
        if (code === 0) {
          sendEvent({
            type: 'complete',
            step: 9,
            total: 9,
            message: '处理完成',
            outputName: params.outputName || 'output',
          });
        } else {
          sendEvent({
            type: 'error',
            error: `进程异常退出，退出码：${code}`,
            step: currentStep,
          });
        }
        controller.close();
      });

      pythonProcess.on('error', (err) => {
        console.error('[Legacy Pipeline] Process error:', err);
        sendEvent({
          type: 'error',
          error: err.message,
          step: currentStep,
        });
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}

/**
 * 在剪映中打开草稿
 */
async function openInJianYing(draftPath: string) {
  try {
    const { exec } = require('child_process');
    // 优先从环境变量读取，其次使用探测到的路径
    const JIANYING_PROGRAM = process.env.JIANYING_EXE_PATH || 
                           'C:\\Users\\56701\\AppData\\Local\\JianyingPro\\Apps\\JianyingPro.exe';

    console.log('[JianYing] Attempting to open draft:', draftPath);
    console.log('[JianYing] Using executable:', JIANYING_PROGRAM);

    // 使用剪映的命令行接口打开草稿
    exec(`"${JIANYING_PROGRAM}" --draft "${draftPath}"`, (err: any) => {
      if (err) {
        console.error('[JianYing] 打开失败 (exec error):', err);
      } else {
        console.log('[JianYing] 成功发送启动指令:', draftPath);
      }
    });

    return Response.json({ success: true, message: '已在剪映中打开' });
  } catch (error: any) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}