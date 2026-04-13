/**
 * 批量处理器 - Phase 4
 *
 * 功能：
 * - 封装 TaskQueue，提供面向导演系统的批量执行能力
 * - 支持差异化配置：每个视频可有独立的 preset/风格/参数
 * - 与 DirectorBrain 深度集成，共享分析结果避免重复分析
 * - 提供 SSE 实时推送队列状态
 * - 支持分片策略（控制并发，防止资源争抢）
 */

import { TaskQueue, QueuedTask, QueueConfig, TaskOverrideConfig, QueueStats } from './task_queue';
import { DirectorBrain } from './brain';
import { eventBus, EventChannels } from '../event-bus';
import { ProcessStep, VideoAnalysis } from './types';

// ═══════════════════════════════════════════════════════════════
//  类型定义
// ═══════════════════════════════════════════════════════════════

export interface BatchJob {
  id: string;
  name: string;
  description?: string;
  videos: BatchVideo[];
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  status: 'draft' | 'queued' | 'running' | 'completed' | 'failed' | 'partial';
  stats: BatchStats;
  /** 共享配置（可被单个视频 config 覆盖） */
  sharedConfig: TaskOverrideConfig;
}

export interface BatchVideo {
  videoPath: string;
  /** 视频instruction（支持模板变量） */
  instruction?: string;
  /** 差异化配置（覆盖共享配置） */
  config?: Partial<TaskOverrideConfig>;
  /** 预分析结果（跨任务共享，避免重复分析） */
  preAnalysis?: VideoAnalysis;
  /** 优先级 */
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  /** 输出文件名模板 */
  outputNameTemplate?: string;
}

export interface BatchStats {
  total: number;
  pending: number;
  running: number;
  completed: number;
  failed: number;
  successRate: number;
  totalDuration: number;
}

export interface BatchProgress {
  jobId: string;
  overall: number;        // 0-100 整体进度
  completed: number;
  failed: number;
  running: number;
  pending: number;
  currentTaskId?: string;
  currentVideoPath?: string;
}

/** 差异化配置模板 */
export interface DiffConfigTemplate {
  /** 预设模板 */
  presets?: string[];
  /** 话题列表 */
  topics?: string[];
  /** 是否继承全局风格 */
  inheritStyle?: boolean;
  /** 每视频独立输出名 */
  outputPattern?: string;
}

// ═══════════════════════════════════════════════════════════════
//  批量处理器
// ═══════════════════════════════════════════════════════════════

export class BatchProcessor {
  private brain: DirectorBrain;
  private queue: TaskQueue;
  private jobs: Map<string, BatchJob> = new Map();
  /** 视频路径 → 分析结果缓存（避免重复分析同一视频） */
  private analysisCache: Map<string, VideoAnalysis> = new Map();

  constructor(brain: DirectorBrain) {
    this.brain = brain;

    // 创建任务队列，注入执行器
    const queueConfig: Partial<QueueConfig> = {
      maxConcurrency: 2,
      queueType: 'priority',
      autoStart: false,
    };

    this.queue = new TaskQueue(queueConfig, this.executeTask.bind(this));

    // 监听任务步骤更新，转发为批量进度
    this.setupEventForwarding();
  }

  // ═══════════════════════════════════════════════════════════════
  //  核心 API
  // ═══════════════════════════════════════════════════════════════

  /**
   * 创建批量任务
   */
  createBatchJob(
    name: string,
    videos: BatchVideo[],
    sharedConfig: TaskOverrideConfig = {},
    options: {
      description?: string;
      differential?: DiffConfigTemplate;
    } = {}
  ): string {
    const jobId = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    // 如果有差异化配置模板，应用到每个视频
    let processedVideos = videos;
    if (options.differential) {
      processedVideos = this.applyDifferentialConfig(videos, options.differential);
    }

    const job: BatchJob = {
      id: jobId,
      name,
      description: options.description,
      videos: processedVideos,
      createdAt: new Date(),
      status: 'draft',
      sharedConfig,
      stats: {
        total: processedVideos.length,
        pending: processedVideos.length,
        running: 0,
        completed: 0,
        failed: 0,
        successRate: 0,
        totalDuration: 0,
      },
    };

    this.jobs.set(jobId, job);
    console.log(`[BatchProcessor] 创建批量任务: ${jobId}, 视频数=${processedVideos.length}`);

    return jobId;
  }

  /**
   * 启动批量任务（入队并启动队列）
   */
  async startBatch(jobId: string): Promise<boolean> {
    const job = this.jobs.get(jobId);
    if (!job) {
      console.error(`[BatchProcessor] 批量任务不存在: ${jobId}`);
      return false;
    }

    if (job.status === 'running') {
      console.log(`[BatchProcessor] 批量任务已在运行: ${jobId}`);
      return false;
    }

    job.status = 'queued';
    job.startedAt = new Date();
    eventBus.emit(EventChannels.AGENT_STATUS, { type: 'batch_started', jobId });

    // 批量入队
    for (const video of job.videos) {
      // 生成输出名
      const outputName = this.resolveOutputName(
        video.outputNameTemplate ?? job.sharedConfig.outputName,
        video.videoPath,
        job.videos.indexOf(video)
      );

      // 合并配置：sharedConfig + video.config（后者优先级更高）
      const mergedConfig: TaskOverrideConfig = {
        ...job.sharedConfig,
        ...video.config,
        outputName,
        // 继承预分析结果
        analysis: video.preAnalysis ?? this.analysisCache.get(video.videoPath),
      };

      const taskId = this.queue.enqueue(
        video.videoPath,
        video.instruction ?? '快速剪辑',
        mergedConfig,
        video.priority ?? 'normal'
      );

      console.log(`[BatchProcessor] 入队: ${video.videoPath} → ${taskId}`);
    }

    // 启动队列处理
    this.queue.start();
    job.status = 'running';

    return true;
  }

  /**
   * 暂停批量任务
   */
  pauseBatch(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job || job.status !== 'running') return false;
    this.queue.pause();
    job.status = 'queued'; // 暂停不是停止，保留运行状态
    return true;
  }

  /**
   * 恢复批量任务
   */
  resumeBatch(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job) return false;
    this.queue.resume();
    job.status = 'running';
    return true;
  }

  /**
   * 取消批量任务
   */
  cancelBatch(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job) return false;

    // 取消所有 pending 任务
    for (const video of job.videos) {
      // 通过队列取消（需要找到对应的taskId）
      const task = this.findTaskByVideo(jobId, video.videoPath);
      if (task) {
        this.queue.cancel(task.id);
      }
    }

    job.status = 'failed';
    eventBus.emit(EventChannels.AGENT_STATUS, { type: 'batch_cancelled', jobId });
    return true;
  }

  /**
   * 获取批量任务详情
   */
  getBatchJob(jobId: string): BatchJob | undefined {
    return this.jobs.get(jobId);
  }

  /**
   * 获取所有批量任务
   */
  getAllBatchJobs(): BatchJob[] {
    return Array.from(this.jobs.values());
  }

  /**
   * 获取批量任务整体进度
   */
  getBatchProgress(jobId: string): BatchProgress | undefined {
    const job = this.jobs.get(jobId);
    if (!job) return undefined;

    const allTasks = this.queue.getAllTasks();
    const jobTaskPrefix = `q_${Date.now()}`; // 简化匹配

    // 匹配属于该 job 的任务（通过 outputName 或其他标记）
    // 注意：这里用 videoPath 匹配
    const jobVideos = new Set(job.videos.map(v => v.videoPath));

    let completed = 0, failed = 0, running = 0, pending = 0;
    let currentTaskId: string | undefined;
    let currentVideoPath: string | undefined;

    for (const task of allTasks) {
      if (!jobVideos.has(task.videoPath)) continue;

      switch (task.status) {
        case 'completed': completed++; break;
        case 'failed': failed++; break;
        case 'running': running++; currentTaskId = task.id; currentVideoPath = task.videoPath; break;
        case 'pending': pending++; break;
      }
    }

    const total = job.videos.length;
    const overall = total > 0 ? Math.round(((completed + failed) / total) * 100) : 0;

    return {
      jobId,
      overall,
      completed,
      failed,
      running,
      pending,
      currentTaskId,
      currentVideoPath,
    };
  }

  /**
   * 获取队列统计
   */
  getQueueStats(): QueueStats {
    return this.queue.getStats();
  }

  /**
   * 预分析视频（批量处理前缓存分析结果）
   * 避免同一视频被重复分析
   */
  async preAnalyzeVideos(videoPaths: string[]): Promise<Map<string, VideoAnalysis>> {
    const results = new Map<string, VideoAnalysis>();

    for (const videoPath of videoPaths) {
      if (this.analysisCache.has(videoPath)) {
        results.set(videoPath, this.analysisCache.get(videoPath)!);
        console.log(`[BatchProcessor] 复用预分析结果: ${videoPath}`);
        continue;
      }

      try {
        console.log(`[BatchProcessor] 预分析: ${videoPath}`);
        // 使用 Executor 的 analyzeVideo 能力
        const { executor } = await import('./executor');
        const analysis = await executor.analyzeVideo(videoPath);
        this.analysisCache.set(videoPath, analysis);
        results.set(videoPath, analysis);
      } catch (err) {
        console.error(`[BatchProcessor] 预分析失败: ${videoPath}`, err);
      }
    }

    return results;
  }

  // ═══════════════════════════════════════════════════════════════
  //  内部执行器（TaskQueue 回调）
  // ═══════════════════════════════════════════════════════════════

  /**
   * 执行单个任务（由 TaskQueue 调用）
   * 这是 TaskQueue 和 DirectorBrain 之间的桥梁
   */
  private async executeTask(task: QueuedTask): Promise<{
    success: boolean;
    draftPath?: string;
    outputName?: string;
    analysis?: VideoAnalysis;
    error?: string;
  }> {
    const { config } = task;

    // 1. 如果没有预分析结果，进行视频分析
    let analysis = config.analysis;
    if (!analysis) {
      try {
        const { executor } = await import('./executor');
        analysis = await executor.analyzeVideo(task.videoPath);
        this.analysisCache.set(task.videoPath, analysis);
      } catch (err) {
        console.error(`[BatchProcessor] 视频分析失败: ${task.videoPath}`);
      }
    }

    // 2. 使用 DirectorBrain 处理指令
    const instruction = {
      videoPath: task.videoPath,
      instruction: task.instruction,
      options: {
        learnStyle: config.styleOverride ? false : true,
        notifyFeishu: config.notifyFeishu,
      },
    };

    // 3. 触发 DirectorBrain 执行
    const taskPlan = await this.brain.processInstruction(instruction);

    if (taskPlan.status === 'completed' && taskPlan.result) {
      return {
        success: true,
        draftPath: taskPlan.result.draftPath,
        outputName: config.outputName ?? task.config?.outputName,
        analysis,
      };
    } else {
      return {
        success: false,
        error: taskPlan.error ?? '执行失败',
        analysis,
      };
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  工具方法
  // ═══════════════════════════════════════════════════════════════

  /**
   * 应用差异化配置模板
   */
  private applyDifferentialConfig(
    videos: BatchVideo[],
    template: DiffConfigTemplate
  ): BatchVideo[] {
    if (!template.presets && !template.topics) {
      return videos;
    }

    return videos.map((video, index) => {
      const config: Partial<TaskOverrideConfig> = { ...video.config };

      if (template.presets && template.presets.length > 0) {
        config.preset = template.presets[index % template.presets.length];
      }

      if (template.topics && template.topics.length > 0) {
        config.topic = template.topics[index % template.topics.length];
      }

      return { ...video, config };
    });
  }

  /**
   * 解析输出文件名模板
   * 支持 {index}, {filename}, {date}
   */
  private resolveOutputName(
    pattern: string | undefined,
    videoPath: string,
    index: number
  ): string {
    if (!pattern) return `output_${Date.now()}`;

    const filename = videoPath.split(/[/\\]/).pop()?.replace(/\.[^.]+$/, '') ?? 'video';
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    return pattern
      .replace(/\{index\}/g, String(index + 1).padStart(3, '0'))
      .replace(/\{filename\}/g, filename)
      .replace(/\{date\}/g, date);
  }

  /**
   * 查找指定视频对应的队列任务
   */
  private findTaskByVideo(jobId: string, videoPath: string): QueuedTask | undefined {
    const job = this.jobs.get(jobId);
    if (!job) return undefined;

    return this.queue.getAllTasks().find(t => t.videoPath === videoPath);
  }

  /**
   * 设置事件转发（TaskQueue → BatchProcessor）
   */
  private setupEventForwarding(): void {
    eventBus.on(EventChannels.TASK_STEP_UPDATE, (data: { taskId: string; step?: number; total?: number; message?: string }) => {
      // 转发队列步骤更新为批量进度
      const task = this.queue.getTask(data.taskId);
      if (task) {
        eventBus.emit(EventChannels.AGENT_STATUS, {
          type: 'batch_progress',
          jobId: this.findJobByTaskId(data.taskId),
          taskId: data.taskId,
          videoPath: task.videoPath,
          step: data.step,
          total: data.total,
          message: data.message,
        });
      }
    });

    eventBus.on(EventChannels.TASK_COMPLETED, (data: { taskId: string; result?: any }) => {
      this.updateBatchJobStats();
    });

    eventBus.on(EventChannels.TASK_FAILED, (data: { taskId: string; error?: string }) => {
      this.updateBatchJobStats();
    });
  }

  private findJobByTaskId(taskId: string): string | undefined {
    for (const [jobId, job] of this.jobs) {
      const task = this.queue.getAllTasks().find(t => t.id === taskId && t.videoPath);
      if (task) {
        const hasVideo = job.videos.some(v => v.videoPath === task.videoPath);
        if (hasVideo) return jobId;
      }
    }
    return undefined;
  }

  private updateBatchJobStats(): void {
    for (const job of this.jobs.values()) {
      const progress = this.getBatchProgress(job.id);
      if (progress) {
        job.stats.completed = progress.completed;
        job.stats.failed = progress.failed;
        job.stats.running = progress.running;
        job.stats.pending = progress.pending;

        if (progress.completed + progress.failed >= job.videos.length) {
          job.completedAt = new Date();
          job.status = progress.failed > 0 && progress.completed < job.videos.length
            ? 'partial'
            : progress.failed === 0 ? 'completed' : 'failed';

          eventBus.emit(EventChannels.AGENT_STATUS, {
            type: 'batch_completed',
            jobId: job.id,
            status: job.status,
            stats: job.stats,
          });
        }
      }
    }
  }

  /**
   * 清理分析缓存
   */
  clearAnalysisCache(): void {
    this.analysisCache.clear();
    console.log('[BatchProcessor] 分析缓存已清空');
  }

  /** 导出队列状态（供调试/SSE） */
  exportQueueState(): string {
    return this.queue.exportQueue();
  }
}
