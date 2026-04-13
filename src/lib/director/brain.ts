/**
 * 智能导演系统 - 大脑核心 v2.0
 * 
 * 重构要点：
 *   - 集成真实视频分析 (analyzeVideo)
 *   - 集成真实质量检测 (qualityCheck)
 *   - 集成风格学习器 (StyleLearner)
 *   - 通过 EventBus 广播任务状态
 */

import { UserInstruction, TaskPlan, TaskResult, ProcessStep, BrainConfig } from './types';
import { TaskPlanner } from './planner';
import { Executor, ExecutorOptions } from './executor';
import { StyleLearner } from '../style-learner';
import { eventBus, EventChannels } from '../event-bus';

/** 任务存储 */
const taskStore = new Map<string, TaskPlan>();

/** 生成唯一任务ID */
function generateTaskId(): string {
  return `task_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * 大脑核心类 v2.0
 */
export class DirectorBrain {
  private planner: TaskPlanner;
  private executor: Executor;
  private styleLearner: StyleLearner;

  constructor(config?: BrainConfig) {
    this.planner = new TaskPlanner(config);
    this.executor = new Executor();
    this.styleLearner = new StyleLearner();
  }

  /**
   * 处理用户指令 - 集成完整 Agent 调度
   */
  async processInstruction(instruction: UserInstruction): Promise<TaskPlan> {
    const taskId = generateTaskId();

    const taskPlan: TaskPlan = {
      id: taskId,
      videoPath: instruction.videoPath,
      instruction: instruction.instruction,
      steps: [],
      status: 'planning',
      createdAt: new Date(),
    };

    taskStore.set(taskId, taskPlan);
    eventBus.emit(EventChannels.TASK_CREATED, { taskId, instruction });

    try {
      // 1. 规划任务
      const { steps, preset, options } = await this.planner.plan(
        instruction.instruction,
        instruction.videoPath
      );

      taskPlan.steps = steps;
      taskPlan.status = 'running';
      taskStore.set(taskId, taskPlan);

      // 2. 视频分析（如果启用）
      let analysis;
      if (options.analyzeVideo) {
        const analyzeStep = steps.find(s => s.name === '视频分析');
        if (analyzeStep) {
          analyzeStep.status = 'running';
          analyzeStep.message = '正在分析视频...';
          eventBus.emit(EventChannels.TASK_STEP_UPDATE, analyzeStep);
        }

        analysis = await this.executor.analyzeVideo(instruction.videoPath);

        if (analyzeStep) {
          analyzeStep.status = 'completed';
          analyzeStep.message = `时长=${analysis.duration.toFixed(1)}s, 场景切换=${analysis.sceneChanges || 0}次`;
          eventBus.emit(EventChannels.TASK_STEP_UPDATE, analyzeStep);
        }

        // 根据分析结果调整计划
        taskPlan.steps = this.planner.adjustPlanBasedOnAnalysis(steps, analysis);
      }

      // 3. 风格学习（如果启用）
      if (options.learnStyle && analysis) {
        const learnedStyle = await this.styleLearner.learnFromVideo(
          instruction.videoPath,
          analysis
        );
        eventBus.emit(EventChannels.STYLE_LEARNED, { style: learnedStyle });
      }

      // 4. 执行流水线
      const executorOptions: ExecutorOptions = {
        videoPath: instruction.videoPath,
        preset: preset,
        outputName: `output_${taskId}`,
        topic: this.extractTopic(instruction.instruction),
        hostName: '',
        materialsFolder: '',
        asrMethod: 'auto',
        keywordMethod: 'ai',
        instruction: instruction.instruction,
        taskId,
        requireApproval: instruction.options?.notifyFeishu,
        template: instruction.template,
        sample: instruction.sample,
        spec: instruction.spec,
      };

      const progressCallback = (step: ProcessStep) => {
        const stepIndex = taskPlan.steps.findIndex(s => s.id === step.id);
        if (stepIndex >= 0) {
          taskPlan.steps[stepIndex] = step;
          taskStore.set(taskId, taskPlan);
          eventBus.emit(EventChannels.TASK_STEP_UPDATE, step);
        }
      };

      const result = await this.executor.execute(
        taskPlan.steps,
        executorOptions,
        progressCallback
      );

      // 5. 质量检测（如果启用且执行成功）
      if (options.qualityCheck && result.success && result.draftPath) {
        const qualityStep = steps.find(s => s.name === '质量检测');
        if (qualityStep) {
          qualityStep.status = 'running';
          qualityStep.message = '正在检测草稿质量...';
          eventBus.emit(EventChannels.TASK_STEP_UPDATE, qualityStep);
        }

        const qualityReport = await this.executor.qualityCheck(result.draftPath);
        result.qualityReport = qualityReport;

        if (qualityStep) {
          qualityStep.status = 'completed';
          qualityStep.message = `质量分数: ${qualityReport.score}, ${qualityReport.passed ? '通过' : '未通过'}`;
          eventBus.emit(EventChannels.TASK_STEP_UPDATE, qualityStep);
        }
      }

      // 6. 更新任务结果
      taskPlan.result = result;
      taskPlan.completedAt = new Date();
      taskPlan.status = result.success ? 'completed' : 'failed';
      taskPlan.error = result.success ? undefined : result.error;

      if (result.success) {
        result.analysis = analysis;
        result.styleLearned = options.learnStyle;
        eventBus.emit(EventChannels.TASK_COMPLETED, {
          taskId,
          result,
        });
      } else {
        eventBus.emit(EventChannels.TASK_FAILED, {
          taskId,
          error: result.error,
        });
      }

      taskStore.set(taskId, taskPlan);
      return taskPlan;
    } catch (error) {
      taskPlan.status = 'failed';
      taskPlan.error = error instanceof Error ? error.message : String(error);
      taskStore.set(taskId, taskPlan);
      eventBus.emit(EventChannels.TASK_FAILED, { taskId, error: taskPlan.error });
      return taskPlan;
    }
  }

  /**
   * 从指令中提取主题
   */
  private extractTopic(instruction: string): string {
    const topicKeywords = ['关于', '主题', '话题', '内容'];
    for (const keyword of topicKeywords) {
      const index = instruction.indexOf(keyword);
      if (index >= 0) {
        const afterKeyword = instruction.substring(index + keyword.length).trim();
        const endChars = ['，', '。', '！', '？', '的', '是'];
        let endIndex = afterKeyword.length;
        for (const char of endChars) {
          const charIndex = afterKeyword.indexOf(char);
          if (charIndex > 0 && charIndex < endIndex) {
            endIndex = charIndex;
          }
        }
        return afterKeyword.substring(0, endIndex) || '口播';
      }
    }
    return '口播';
  }

  /**
   * 处理用户反馈
   */
  async processFeedback(taskId: string, rating: 'like' | 'dislike'): Promise<void> {
    const task = taskStore.get(taskId);
    if (!task) return;

    await this.styleLearner.processFeedback(taskId, task.videoPath, rating);
    eventBus.emit(EventChannels.STYLE_FEEDBACK, { taskId, rating });
  }

  /**
   * 获取任务状态
   */
  getTask(taskId: string): TaskPlan | undefined {
    return taskStore.get(taskId);
  }

  /**
   * 获取所有任务列表
   */
  getAllTasks(): TaskPlan[] {
    return Array.from(taskStore.values());
  }

  /**
   * 清除已完成任务
   */
  cleanup(): number {
    let removed = 0;
    const entries = Array.from(taskStore.entries());
    for (const [taskId, task] of entries) {
      if (task.status === 'completed' || task.status === 'failed') {
        taskStore.delete(taskId);
        removed++;
      }
    }
    return removed;
  }
}

/** 导出单例 */
export const directorBrain = new DirectorBrain();
