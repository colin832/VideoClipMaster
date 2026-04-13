/**
 * 任务队列管理器 - Phase 4
 *
 * 设计目标：
 * - 多视频差异化覆盖：每个任务可有独立参数配置
 * - 并行/串行混合调度
 * - 优先级管理（priority queue）
 * - 状态跟踪（pending/running/completed/failed/paused）
 * - 暂停/恢复/取消
 * - 进度持久化（进程重启可恢复）
 */

import { ProcessStep, TaskPlan, TaskResult, VideoAnalysis } from './types';
import { eventBus, EventChannels } from '../event-bus';
import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

// ═══════════════════════════════════════════════════════════════
//  类型定义
// ═══════════════════════════════════════════════════════════════

export type QueueStatus = 'idle' | 'running' | 'paused' | 'draining';
export type TaskType = 'single' | 'batch';
export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface QueueConfig {
  /** 最大并发任务数 */
  maxConcurrency: number;
  /** 队列类型 */
  queueType: 'fifo' | 'priority';
  /** 自动启动 */
  autoStart: boolean;
  /** 持久化路径 */
  persistencePath?: string;
}

export interface QueuedTask {
  id: string;
  type: TaskType;
  videoPath: string;
  instruction: string;
  priority: TaskPriority;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'paused' | 'cancelled';
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  progress: number;           // 0-100
  currentStep?: number;
  totalSteps: number;
  taskPlan?: TaskPlan;
  result?: TaskResult;
  error?: string;
  /** 差异化配置：每个任务可有独立的预设/风格/参数 */
  config: TaskOverrideConfig;
  retryCount: number;
  maxRetries: number;
}

export interface TaskOverrideConfig {
  preset?: string;
  topic?: string;
  hostName?: string;
  materialsFolder?: string;
  asrMethod?: 'auto' | 'whisper' | 'gemini';
  keywordMethod?: 'ai' | 'local';
  /** 覆盖学习风格（不继承全局风格） */
  styleOverride?: boolean;
  /** 每视频独立输出名 */
  outputName?: string;
  /** 自定义视频分析（为空则自动分析） */
  analysis?: VideoAnalysis;
  /** 质量检测开关 */
  qualityCheck?: boolean;
  /** 审批开关 */
  requireApproval?: boolean;
  /** 通知飞书 */
  notifyFeishu?: boolean;
}

export interface QueueStats {
  total: number;
  pending: number;
  running: number;
  completed: number;
  failed: number;
  paused: number;
  cancelled: number;
  successRate: number;
  avgDuration: number;
}

// ═══════════════════════════════════════════════════════════════
//  优先级队列实现
// ═══════════════════════════════════════════════════════════════

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};

function compareTaskPriority(a: QueuedTask, b: QueuedTask): number {
  // 1. 先按优先级
  const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (pDiff !== 0) return pDiff;
  // 2. 同优先级按创建时间 FIFO
  return a.createdAt.getTime() - b.createdAt.getTime();
}

// ═══════════════════════════════════════════════════════════════
//  任务队列管理器
// ═══════════════════════════════════════════════════════════════

export class TaskQueue {
  private queue: QueuedTask[] = [];
  private runningTasks: Map<string, QueuedTask> = new Map();
  private config: QueueConfig;
  private status: QueueStatus = 'idle';
  private persistencePath: string;

  /** 外部执行器回调 */
  private executeTask: (task: QueuedTask) => Promise<TaskResult>;

  constructor(
    config: Partial<QueueConfig> = {},
    executeTask: (task: QueuedTask) => Promise<TaskResult>
  ) {
    this.config = {
      maxConcurrency: config.maxConcurrency ?? 2,
      queueType: config.queueType ?? 'priority',
      autoStart: config.autoStart ?? true,
      persistencePath: config.persistencePath,
    };

    const persistDir = join(process.cwd(), '.ai_comm', 'queue');
    this.persistencePath = this.config.persistencePath ?? join(persistDir, 'queue_state.json');

    this.executeTask = executeTask;

    // 启动时恢复持久化状态
    this.loadPersistedState();
  }

  // ═══════════════════════════════════════════════════════════════
  //  公开 API - 任务入队
  // ═══════════════════════════════════════════════════════════════

  /**
   * 添加单个任务到队列
   */
  enqueue(
    videoPath: string,
    instruction: string,
    config: Partial<TaskOverrideConfig> = {},
    priority: TaskPriority = 'normal'
  ): string {
    const task: QueuedTask = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: 'single',
      videoPath,
      instruction,
      priority,
      status: 'pending',
      createdAt: new Date(),
      progress: 0,
      totalSteps: 9,
      config: { ...config },
      retryCount: 0,
      maxRetries: 2,
    };

    this.queue.push(task);
    this.sortQueue();

    eventBus.emit(EventChannels.TASK_CREATED, {
      taskId: task.id,
      videoPath,
      queuePosition: this.getQueuePosition(task.id),
    });

    console.log(`[TaskQueue] 入队: ${task.id} (${videoPath}), 优先级=${priority}, 队列长度=${this.queue.length}`);

    if (this.config.autoStart && this.status === 'idle') {
      this.start();
    }

    this.persistState();
    return task.id;
  }

  /**
   * 批量添加多个视频（差异化参数）
   * videos: Array<{ videoPath, instruction?, config? }>
   */
  enqueueBatch(
    videos: Array<{
      videoPath: string;
      instruction?: string;
      config?: Partial<TaskOverrideConfig>;
      priority?: TaskPriority;
    }>
  ): string[] {
    const taskIds: string[] = [];
    for (const v of videos) {
      const id = this.enqueue(
        v.videoPath,
        v.instruction ?? '快速剪辑',
        v.config ?? {},
        v.priority ?? 'normal'
      );
      taskIds.push(id);
    }

    console.log(`[TaskQueue] 批量入队: ${taskIds.length} 个任务`);
    eventBus.emit(EventChannels.AGENT_STATUS, {
      type: 'batch_enqueued',
      count: taskIds.length,
    });

    return taskIds;
  }

  // ═══════════════════════════════════════════════════════════════
  //  公开 API - 队列控制
  // ═══════════════════════════════════════════════════════════════

  /** 启动队列处理 */
  start(): void {
    if (this.status === 'running') {
      console.log('[TaskQueue] 队列已在运行');
      return;
    }
    this.status = 'running';
    console.log(`[TaskQueue] 启动队列, 并发上限=${this.config.maxConcurrency}`);
    eventBus.emit(EventChannels.AGENT_STATUS, { type: 'queue_started' });
    this.processNext();
  }

  /** 暂停队列（正在运行的任务不受影响） */
  pause(): void {
    this.status = 'paused';
    console.log('[TaskQueue] 队列已暂停');
    eventBus.emit(EventChannels.AGENT_STATUS, { type: 'queue_paused' });
    this.persistState();
  }

  /** 恢复队列 */
  resume(): void {
    this.status = 'running';
    console.log('[TaskQueue] 队列已恢复');
    eventBus.emit(EventChannels.AGENT_STATUS, { type: 'queue_resumed' });
    this.processNext();
  }

  /** 停止队列（等待运行中任务完成） */
  stop(): void {
    this.status = 'draining';
    console.log('[TaskQueue] 队列正在停止...');
    eventBus.emit(EventChannels.AGENT_STATUS, { type: 'queue_stopping' });
  }

  /**
   * 取消任务（pending 任务立即移除，running 任务标记取消）
   */
  cancel(taskId: string): boolean {
    const task = this.queue.find(t => t.id === taskId) || this.runningTasks.get(taskId);
    if (!task) return false;

    if (task.status === 'pending') {
      this.queue = this.queue.filter(t => t.id !== taskId);
      console.log(`[TaskQueue] 取消 pending 任务: ${taskId}`);
    } else if (task.status === 'running') {
      task.status = 'cancelled';
      console.log(`[TaskQueue] 标记 running 任务为取消: ${taskId}`);
    }

    eventBus.emit(EventChannels.TASK_FAILED, { taskId, error: 'cancelled' });
    this.persistState();
    return true;
  }

  /** 暂停指定任务 */
  pauseTask(taskId: string): boolean {
    const task = this.queue.find(t => t.id === taskId);
    if (!task || task.status !== 'pending') return false;
    task.status = 'paused';
    this.persistState();
    return true;
  }

  /** 恢复指定任务 */
  resumeTask(taskId: string): boolean {
    const task = this.queue.find(t => t.id === taskId);
    if (!task || task.status !== 'paused') return false;
    task.status = 'pending';
    this.sortQueue();
    if (this.config.autoStart) this.processNext();
    this.persistState();
    return true;
  }

  /** 清空已完成/失败任务 */
  cleanup(): number {
    const before = this.queue.length;
    this.queue = this.queue.filter(t =>
      t.status === 'pending' || t.status === 'running' || t.status === 'paused'
    );
    const removed = before - this.queue.length;
    console.log(`[TaskQueue] 清理完成: 移除 ${removed} 个任务`);
    this.persistState();
    return removed;
  }

  /** 重试失败任务 */
  retryFailed(taskId: string): boolean {
    const task = this.queue.find(t => t.id === taskId);
    if (!task || task.status !== 'failed') return false;
    if (task.retryCount >= task.maxRetries) {
      console.log(`[TaskQueue] 任务 ${taskId} 已达最大重试次数`);
      return false;
    }
    task.status = 'pending';
    task.retryCount++;
    task.error = undefined;
    task.progress = 0;
    this.sortQueue();
    if (this.config.autoStart) this.processNext();
    this.persistState();
    return true;
  }

  // ═══════════════════════════════════════════════════════════════
  //  公开 API - 查询
  // ═══════════════════════════════════════════════════════════════

  getTask(taskId: string): QueuedTask | undefined {
    return this.queue.find(t => t.id === taskId) || this.runningTasks.get(taskId);
  }

  getAllTasks(): QueuedTask[] {
    return [...this.queue, ...this.runningTasks.values()];
  }

  getQueuePosition(taskId: string): number {
    const idx = this.queue.findIndex(t => t.id === taskId);
    return idx >= 0 ? idx + 1 : -1;
  }

  getStats(): QueueStats {
    const all = this.getAllTasks();
    const completed = all.filter(t => t.status === 'completed');
    const failed = all.filter(t => t.status === 'failed' || t.status === 'cancelled');

    const durations = completed
      .filter(t => t.startedAt && t.completedAt)
      .map(t => (t.completedAt!.getTime() - t.startedAt!.getTime()) / 1000);

    const avgDuration = durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0;

    return {
      total: all.length,
      pending: all.filter(t => t.status === 'pending').length,
      running: all.filter(t => t.status === 'running').length,
      completed: completed.length,
      failed: failed.length,
      paused: all.filter(t => t.status === 'paused').length,
      cancelled: all.filter(t => t.status === 'cancelled').length,
      successRate: all.length > 0 ? (completed.length / all.length) * 100 : 0,
      avgDuration,
    };
  }

  getStatus(): QueueStatus {
    return this.status;
  }

  // ═══════════════════════════════════════════════════════════════
  //  内部调度逻辑
  // ═══════════════════════════════════════════════════════════════

  private sortQueue(): void {
    if (this.config.queueType === 'priority') {
      this.queue.sort(compareTaskPriority);
    }
    // fifo 保持插入顺序，无需排序
  }

  private processNext(): void {
    if (this.status !== 'running') return;

    // 检查并发限制
    if (this.runningTasks.size >= this.config.maxConcurrency) return;

    // 取出下一个可执行任务
    const nextTask = this.queue.find(t => t.status === 'pending');
    if (!nextTask) {
      // 队列为空，检查是否需要停止
      if (this.runningTasks.size === 0 && this.status === 'running') {
        this.status = 'idle';
        console.log('[TaskQueue] 队列处理完毕');
        eventBus.emit(EventChannels.AGENT_STATUS, { type: 'queue_idle' });
      }
      return;
    }

    this.runTask(nextTask);
  }

  private async runTask(task: QueuedTask): Promise<void> {
    task.status = 'running';
    task.startedAt = new Date();
    this.runningTasks.set(task.id, task);

    // 从等待队列移除
    this.queue = this.queue.filter(t => t.id !== task.id);

    console.log(`[TaskQueue] 开始执行任务: ${task.id} (${task.videoPath})`);
    eventBus.emit(EventChannels.TASK_CREATED, { taskId: task.id, type: 'running' });

    try {
      const result = await this.executeTask(task);

      task.result = result;
      task.completedAt = new Date();

      if (result.success) {
        task.status = 'completed';
        task.progress = 100;
        console.log(`[TaskQueue] 任务完成: ${task.id}`);
        eventBus.emit(EventChannels.TASK_COMPLETED, { taskId: task.id, result });
      } else {
        // 可重试错误
        if (this.isRetryableError(result.error) && task.retryCount < task.maxRetries) {
          console.log(`[TaskQueue] 任务失败但可重试: ${task.id}, 错误: ${result.error}`);
          task.status = 'pending';
          task.retryCount++;
          task.progress = 0;
          this.queue.push(task);
          this.sortQueue();
        } else {
          task.status = 'failed';
          task.error = result.error;
          console.log(`[TaskQueue] 任务失败: ${task.id}, 错误: ${result.error}`);
          eventBus.emit(EventChannels.TASK_FAILED, { taskId: task.id, error: result.error });
        }
      }
    } catch (err) {
      task.status = 'failed';
      task.error = err instanceof Error ? err.message : String(err);
      task.completedAt = new Date();
      console.error(`[TaskQueue] 任务异常: ${task.id}`, err);
      eventBus.emit(EventChannels.TASK_FAILED, { taskId: task.id, error: task.error });
    } finally {
      this.runningTasks.delete(task.id);
      this.persistState();

      // 继续处理下一个任务
      this.processNext();
    }
  }

  private isRetryableError(error?: string): boolean {
    if (!error) return false;
    const patterns = ['timeout', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'locked', 'busy'];
    const lower = error.toLowerCase();
    return patterns.some(p => lower.includes(p));
  }

  // ═══════════════════════════════════════════════════════════════
  //  进度更新（供外部 Executor 回调）
  // ═══════════════════════════════════════════════════════════════

  updateProgress(taskId: string, step: number, total: number, message?: string): void {
    const task = this.runningTasks.get(taskId);
    if (!task) return;
    task.currentStep = step;
    task.totalSteps = total;
    task.progress = total > 0 ? Math.round((step / total) * 100) : 0;

    eventBus.emit(EventChannels.TASK_STEP_UPDATE, {
      taskId,
      step,
      total,
      message,
      progress: task.progress,
    });
  }

  // ═══════════════════════════════════════════════════════════════
  //  持久化
  // ═══════════════════════════════════════════════════════════════

  private async persistState(): Promise<void> {
    try {
      const dir = join(process.cwd(), '.ai_comm', 'queue');
      if (!existsSync(dir)) {
        await mkdir(dir, { recursive: true });
      }

      const state = {
        version: 1,
        status: this.status,
        tasks: this.getAllTasks(),
        config: this.config,
        savedAt: Date.now(),
      };

      await writeFile(this.persistencePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[TaskQueue] 持久化失败:', err);
    }
  }

  private async loadPersistedState(): Promise<void> {
    try {
      if (!existsSync(this.persistencePath)) return;

      const data = await readFile(this.persistencePath, 'utf-8');
      const state = JSON.parse(data);

      // 恢复队列状态
      if (state.status === 'running') {
        this.status = 'paused'; // 重启后默认暂停，让用户决定何时恢复
      } else {
        this.status = state.status;
      }

      // 恢复任务（跳过 cancelled，重置 running/pending/paused 为 pending）
      const now = Date.now();
      for (const task of state.tasks || []) {
        if (task.status === 'cancelled') continue;
        if (task.status === 'running') {
          // 重启进程时 running 任务状态未知，标记为 pending
          task.status = 'pending';
          task.progress = 0;
        }
        // 将任务重新加入队列
        this.queue.push(task as QueuedTask);
      }

      this.sortQueue();
      console.log(`[TaskQueue] 恢复状态: ${this.queue.length} 个任务, 状态=${this.status}`);
    } catch (err) {
      console.error('[TaskQueue] 恢复持久化状态失败:', err);
    }
  }

  /** 导出队列为 JSON（供调试试用） */
  exportQueue(): string {
    return JSON.stringify({
      status: this.status,
      stats: this.getStats(),
      tasks: this.getAllTasks(),
    }, null, 2);
  }
}
