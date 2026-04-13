/**
 * 智能导演 SSE 流式 API - v2.0
 * 
 * 痛点4 修复：
 *   - 前端通过 SSE 实时接收 brain.ts 的任务流状态
 *   - 不再使用轮询 GET /api/director?taskId=xxx
 *   - 完美对接 Zustand store 的 processSSEEvent()
 */

import { DirectorBrain } from '@/lib/director/brain';
import { Executor } from '@/lib/director/executor';
import { TaskPlanner } from '@/lib/director/planner';
import { StyleLearner } from '@/lib/style-learner';
import { eventBus, EventChannels } from '@/lib/event-bus';
import { ProcessStep } from '@/lib/director/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** inputState 接口（前端传来的数据） */
interface InputState {
  video: string;
  template: string;
  sample: string;
  spec: string;
}

/**
 * GET /api/director/stream
 * 用于运行状态检查
 */
export async function GET() {
  return Response.json({ status: 'alive', method: 'GET allowed', message: 'Please use POST to start a stream' });
}

/**
 * POST /api/director/stream
 * SSE 流式处理用户指令
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // 解析 inputState（新格式）或旧格式 videoPath
    let videoPath: string;
    let instruction: string;
    let inputState: InputState | undefined;

    if (body.inputState) {
      // 新版格式：inputState (video, template, sample, spec) + instruction
      inputState = body.inputState as InputState;
      videoPath = inputState.video;
      instruction = body.instruction || '';

      // 如果没有传入 instruction，从模板/样片/规范生成
      if (!instruction && inputState.template) {
        instruction = `使用 ${inputState.template} 模板`;
        if (inputState.sample) instruction += `，参考样片：${inputState.sample}`;
        if (inputState.spec) instruction += `，按照规范：${inputState.spec}`;
      }
    } else {
      // 旧版格式：videoPath + instruction
      videoPath = body.videoPath;
      instruction = body.instruction || '';
    }

    if (!videoPath) {
      return Response.json({ error: '缺少视频路径' }, { status: 400 });
    }
    if (!instruction) {
      return Response.json({ error: '缺少指令' }, { status: 400 });
    }

    // 创建 SSE 流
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
          const { steps, preset, options } = await planner.plan(instruction, videoPath);
          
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
            const analysis = await executor.analyzeVideo(videoPath);
            
            send({
              type: 'analysis',
              message: `时长=${analysis.duration.toFixed(1)}s, 分辨率=${analysis.resolution}, 场景切换=${analysis.sceneChanges || 0}次`,
              analysis,
            });

            send({ type: 'step_update', step: { id: 1, status: 'completed', name: '视频分析' } });

            // 4. 风格学习
            if (options.learnStyle) {
              try {
                const styleLearner = new StyleLearner();
                const style = await styleLearner.learnFromVideo(videoPath, analysis);
                const pace = style?.rhythm?.pace || '未知';
                const transitions = style?.transitions?.join('+') || '无';
                send({ type: 'analysis', message: `风格推断完成: 节奏=${pace}, 转场=${transitions}` });
              } catch (err) {
                console.error('[Stream] Style learning failed, proceeding anyway:', err);
                send({ type: 'analysis', message: '⚠️ 风格学习跳过，使用默认预设' });
              }
            }
          }

          // 5. 执行流水线
          send({ type: 'progress', message: '🚀 V6.1 引擎点火，开启全自动智剪...', step: 1 });
          
          const executor = new Executor();
          const progressCallback = (step: ProcessStep) => {
            send({ type: 'step_update', step });
          };

          // 监听模板分析数据
          const unsubTemplate = eventBus.on('template_analysis' as any, (data) => {
            send({ type: 'template_analysis', data });
          });
          // 监听视频语义拆解数据
          const unsubDisassembly = eventBus.on('video_disassembly' as any, (data) => {
            send({ type: 'video_disassembly', data });
          });
          // 监听导演决策数据
          const unsubStrategy = eventBus.on('director_strategy' as any, (data) => {
            send({ type: 'director_strategy', data });
          });

          const taskTopic = extractTopic(instruction) || '未命名任务';
          const projectTime = new Date().toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(/[\/: ]/g, '');
          const projectOutputName = `[途星]_${taskTopic}_${projectTime}`;

          const result = await executor.execute(uiSteps, {
            videoPath,
            preset,
            outputName: projectOutputName,
            topic: taskTopic,
            hostName: '',
            materialsFolder: '',
            asrMethod: 'auto',
            keywordMethod: 'ai',
            instruction,
            taskId,
            template: inputState?.template,
            sample: inputState?.sample,
            spec: inputState?.spec,
            draftsRoot: body.draftsRoot,
            requireApproval: false // 智剪版：强制关闭审批拦截
          }, progressCallback);

          // 取消 EventBus 订阅
          unsubTemplate();
          unsubDisassembly();
          unsubStrategy();

          // 6. 质量检测
          if (options.qualityCheck && result.success && result.draftPath) {
            send({ type: 'progress', message: '正在进行质量检测...', step: uiSteps.length });
            const report = await executor.qualityCheck(result.draftPath);
            send({ type: 'quality', report });
          }

          // 7. 发送最终结果（包含 Python pipeline 的真实数据）
          if (result.success) {
            send({
              type: 'completed',
              draftPath: result.draftPath,
              outputName: result.outputName,
              qualityScore: result.qualityReport?.score,
              styleLearned: options.learnStyle,
              result: result.result, // Python FINAL_RESULT_JSON 的完整数据
            });
          } else {
            send({ type: 'error', error: result.error || '流水线执行失败' });
          }

        } catch (err: any) {
          console.error('[Director Stream] Error:', err);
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
  } catch (error: any) {
    console.error('[Director Stream] Init Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

/** 从指令中提取主题 */
function extractTopic(instruction: string): string {
  if (!instruction) return '口播任务';
  const topicKeywords = ['关于', '主题', '话题', '内容', '剪一个', '做个', '剪辑'];
  for (const keyword of topicKeywords) {
    const index = instruction.indexOf(keyword);
    if (index >= 0) {
      const afterKeyword = instruction.substring(index + keyword.length).trim();
      // 截取到标点或特定虚词
      const endChars = ['，', '。', '！', '？', '的', '是', ' ', '\n'];
      let endIndex = afterKeyword.length;
      for (const char of endChars) {
        const charIndex = afterKeyword.indexOf(char);
        if (charIndex >= 0 && charIndex < endIndex) {
          endIndex = charIndex;
        }
      }
      const finalTopic = afterKeyword.substring(0, endIndex).trim();
      if (finalTopic) return finalTopic.replace(/[\\/:*?"<>|]/g, '_');
    }
  }
  // 保底：取指令的前 10 个字符
  return instruction.slice(0, 10).replace(/[\\/:*?"<>|]/g, '_') || '自动剪微';
}
