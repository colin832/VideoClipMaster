/**
 * 智能导演 API - 自然语言任务处理
 */
import { DirectorBrain, UserInstruction } from '@/lib/director';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 大脑实例 */
const brain = new DirectorBrain();

/** inputState 接口（前端传来的数据） */
interface InputState {
  video: string;
  template: string;
  sample: string;
  spec: string;
}

/**
 * POST /api/director
 * 处理自然语言指令（兼容旧版调用 + 支持 feedback 动作）
 * 支持两种格式：
 * 1. 新版：inputState (video, template, sample, spec) + instruction
 * 2. 旧版：videoPath + instruction (向后兼容)
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // 支持 feedback 动作
    if (body.action === 'feedback') {
      const { taskId, rating } = body;
      if (!taskId || !rating) {
        return Response.json(
          { success: false, error: '缺少 taskId 或 rating' },
          { status: 400 }
        );
      }
      await brain.processFeedback(taskId, rating);
      return Response.json({ success: true, message: '反馈已记录' });
    }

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
      return Response.json(
        { success: false, error: '缺少视频路径' },
        { status: 400 }
      );
    }

    if (!instruction) {
      return Response.json(
        { success: false, error: '缺少指令' },
        { status: 400 }
      );
    }

    const options = body.options || {};

    // 调用大脑处理指令（异步启动，返回 taskId）
    const taskPlan = await brain.processInstruction({
      videoPath,
      instruction,
      options,
    });

    return Response.json({
      success: taskPlan.status !== 'failed',
      taskId: taskPlan.id,
      status: taskPlan.status,
      steps: taskPlan.steps,
      result: taskPlan.result,
      error: taskPlan.error,
      inputState, // 返回原始 inputState 用于调试
    });
  } catch (error: any) {
    console.error('[Director] Error:', error);
    return Response.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

/**
 * GET /api/director
 * 获取任务状态或任务列表
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const taskId = searchParams.get('taskId');

  if (taskId) {
    // 获取单个任务
    const task = brain.getTask(taskId);
    if (!task) {
      return Response.json(
        { success: false, error: '任务不存在' },
        { status: 404 }
      );
    }
    return Response.json({ success: true, task });
  }

  // 获取所有任务
  const tasks = brain.getAllTasks();
  return Response.json({
    success: true,
    tasks: tasks.map(t => ({
      id: t.id,
      status: t.status,
      createdAt: t.createdAt,
      completedAt: t.completedAt,
    })),
  });
}