/**
 * 一键执行器 (One-Click Executor)
 *
 * 端到端的完整剪辑流程:
 * - 输入: 项目文件夹
 * - 输出: 完整剪映草稿
 * - 包含完整生命周期管理
 *
 * 生命周期阶段:
 * 1. SCAN -> 扫描项目资源
 * 2. ANALYZE -> 分析视频内容
 * 3. PLAN -> 生成剪辑计划
 * 4. EXECUTE -> 执行剪辑
 * 5. QUALITY_CHECK -> 质量检测
 * 6. COMPLETE -> 完成
 */

import { eventBus, EventChannels } from '../event-bus';
import { MasterBrain, ProjectScanResult, MasterBrainResult } from './master_brain';
import { agentSelector, AgentType, TaskComplexity } from './agent_selector';
import { aiClient } from './ai_client';

// ─── 类型定义 ────────────────────────────────────────────────────────────────

export enum ExecutorLifecycle {
  IDLE = 'idle',
  SCAN = 'scan',
  ANALYZE = 'analyze',
  PLAN = 'plan',
  EXECUTE = 'execute',
  QUALITY_CHECK = 'quality_check',
  COMPLETE = 'complete',
  FAILED = 'failed',
}

export interface OneClickExecutorConfig {
  /** 输出草稿路径 */
  outputPath?: string;
  /** 是否自动质量检测 */
  autoQualityCheck?: boolean;
  /** 是否通知飞书 */
  notifyFeishu?: boolean;
  /** 失败重试次数 */
  maxRetries?: number;
  /** 超时时间(ms) */
  timeout?: number;
}

export interface OneClickExecutorProgress {
  lifecycle: ExecutorLifecycle;
  progress: number;         // 0-100
  currentStep: string;
  message: string;
  details?: {
    scanned?: ProjectScanResult;
    complexity?: TaskComplexity;
    analysis?: any;
    qualityReport?: any;
    errorMessage?: string;
  };
}

export type ProgressCallback = (progress: OneClickExecutorProgress) => void;

export interface OneClickExecutorResult {
  success: boolean;
  lifecycle: ExecutorLifecycle;
  draftPath?: string;
  outputName?: string;
  progress: OneClickExecutorProgress;
  error?: string;
}

// ─── 一键执行器类 ─────────────────────────────────────────────────────────────

export class OneClickExecutor {
  private config: Required<OneClickExecutorConfig>;
  private masterBrain: MasterBrain;
  private currentLifecycle: ExecutorLifecycle = ExecutorLifecycle.IDLE;
  private progressCallback?: ProgressCallback;
  private abortController?: AbortController;
  private retryCount = 0;

  constructor(config: OneClickExecutorConfig = {}) {
    this.config = {
      outputPath: config.outputPath ?? 'D:\\Program Files (x86)\\JianyingPro Drafts\\输出草稿',
      autoQualityCheck: config.autoQualityCheck ?? true,
      notifyFeishu: config.notifyFeishu ?? false,
      maxRetries: config.maxRetries ?? 2,
      timeout: config.timeout ?? 600000, // 10分钟默认超时
    };
    this.masterBrain = new MasterBrain(config as any);
  }

  /**
   * 一键执行 - 主入口
   *
   * @param projectFolder 项目文件夹路径
   * @param instruction 用户指令（如"制作一个知识分享视频"）
   * @param onProgress 进度回调
   */
  async execute(
    projectFolder: string,
    instruction: string,
    onProgress?: ProgressCallback
  ): Promise<OneClickExecutorResult> {
    this.progressCallback = onProgress;
    this.retryCount = 0;
    this.abortController = new AbortController();

    // 设置超时
    const timeoutId = setTimeout(() => {
      this.abortController?.abort();
    }, this.config.timeout);

    try {
      return await this.executeWithRetry(projectFolder, instruction);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 带重试的执行逻辑
   */
  private async executeWithRetry(
    projectFolder: string,
    instruction: string
  ): Promise<OneClickExecutorResult> {
    while (this.retryCount <= this.config.maxRetries) {
      try {
        // 执行完整生命周期
        const result = await this.executeLifecycle(projectFolder, instruction);

        if (result.success) {
          return result;
        }

        // 如果失败且还有重试次数
        if (this.retryCount < this.config.maxRetries) {
          this.retryCount++;
          const delay = 2000 * this.retryCount;
          console.log(`[OneClickExecutor] 执行失败，${delay}ms 后重试 (${this.retryCount}/${this.config.maxRetries})`);

          this.reportProgress({
            lifecycle: ExecutorLifecycle.IDLE,
            progress: 0,
            currentStep: '重试中...',
            message: `第 ${this.retryCount} 次重试`,
          });

          await this.sleep(delay);
        } else {
          return result;
        }
      } catch (error) {
        if (this.retryCount < this.config.maxRetries) {
          this.retryCount++;
          continue;
        }

        this.currentLifecycle = ExecutorLifecycle.FAILED;
        return {
          success: false,
          lifecycle: ExecutorLifecycle.FAILED,
          progress: this.createProgress('未知错误', 0, { errorMessage: String(error) }),
          error: String(error),
        };
      }
    }

    return {
      success: false,
      lifecycle: ExecutorLifecycle.FAILED,
      progress: this.createProgress('达到最大重试次数', 0),
      error: '达到最大重试次数',
    };
  }

  /**
   * 执行完整生命周期
   */
  private async executeLifecycle(
    projectFolder: string,
    instruction: string
  ): Promise<OneClickExecutorResult> {
    let scanResult: ProjectScanResult | undefined;
    let complexity: TaskComplexity | undefined;
    let masterResult: MasterBrainResult | undefined;

    // ─── 阶段 1: 扫描 ───────────────────────────────────────────────────────
    this.currentLifecycle = ExecutorLifecycle.SCAN;
    this.reportProgress({
      lifecycle: ExecutorLifecycle.SCAN,
      progress: 10,
      currentStep: '扫描项目资源',
      message: `正在扫描: ${projectFolder}`,
    });

    try {
      scanResult = this.masterBrain.scanProject(projectFolder);

      this.reportProgress({
        lifecycle: ExecutorLifecycle.SCAN,
        progress: 20,
        currentStep: '扫描完成',
        message: `发现 ${scanResult.videoFiles.length} 个视频, ${scanResult.templateFiles.length} 个模板`,
        details: { scanned: scanResult },
      });
    } catch (error) {
      return this.failWithError('扫描失败', error);
    }

    // ─── 阶段 2: 分析 ───────────────────────────────────────────────────────
    this.currentLifecycle = ExecutorLifecycle.ANALYZE;
    this.reportProgress({
      lifecycle: ExecutorLifecycle.ANALYZE,
      progress: 25,
      currentStep: '分析视频内容',
      message: scanResult.videoFiles.length > 0
        ? `正在分析: ${scanResult.videoFiles[0]}`
        : '无视频文件，跳过分析',
    });

    try {
      // 复杂度分析（包含视频分析）
      complexity = agentSelector.analyzeTask({
        instruction,
        projectFolder,
        videoPath: scanResult.videoFiles[0],
      });

      this.reportProgress({
        lifecycle: ExecutorLifecycle.ANALYZE,
        progress: 35,
        currentStep: '分析完成',
        message: `复杂度: ${complexity.score}, 推荐 Agent: ${complexity.recommendedAgent}`,
        details: { complexity },
      });
    } catch (error) {
      return this.failWithError('分析失败', error);
    }

    // ─── 阶段 3: 规划 ───────────────────────────────────────────────────────
    this.currentLifecycle = ExecutorLifecycle.PLAN;
    this.reportProgress({
      lifecycle: ExecutorLifecycle.PLAN,
      progress: 40,
      currentStep: '生成剪辑计划',
      message: `使用 ${complexity.recommendedAgent} Agent 生成计划`,
    });

    try {
      // 生成剪辑计划（通过 AI）
      const planPrompt = this.buildPlanningPrompt(scanResult, instruction);
      const plan = await aiClient.generateText(
        '你是一个专业的视频剪辑规划助手。',
        planPrompt
      );

      this.reportProgress({
        lifecycle: ExecutorLifecycle.PLAN,
        progress: 50,
        currentStep: '计划生成完成',
        message: '剪辑计划已生成',
      });
    } catch (error) {
      console.warn('[OneClickExecutor] 计划生成失败，使用默认计划:', error);
      // 不阻塞，继续执行
    }

    // ─── 阶段 4: 执行 ───────────────────────────────────────────────────────
    this.currentLifecycle = ExecutorLifecycle.EXECUTE;
    this.reportProgress({
      lifecycle: ExecutorLifecycle.EXECUTE,
      progress: 55,
      currentStep: '执行剪辑',
      message: '启动剪映流水线...',
    });

    try {
      masterResult = await this.masterBrain.processInstruction(
        `${projectFolder} ${instruction}`
      );

      if (!masterResult.success) {
        throw new Error(masterResult.error || '执行失败');
      }

      this.reportProgress({
        lifecycle: ExecutorLifecycle.EXECUTE,
        progress: 75,
        currentStep: '剪辑执行完成',
        message: masterResult.draftPath
          ? `草稿已生成: ${masterResult.draftPath}`
          : '等待草稿生成...',
        details: {
          analysis: masterResult.analysis,
        },
      });
    } catch (error) {
      return this.failWithError('剪辑执行失败', error);
    }

    // ─── 阶段 5: 质量检测 ───────────────────────────────────────────────────
    if (this.config.autoQualityCheck && masterResult.draftPath) {
      this.currentLifecycle = ExecutorLifecycle.QUALITY_CHECK;
      this.reportProgress({
        lifecycle: ExecutorLifecycle.QUALITY_CHECK,
        progress: 80,
        currentStep: '质量检测',
        message: '正在检测草稿质量...',
      });

      try {
        const { executor } = await import('./executor');
        const qualityReport = await executor.qualityCheck(masterResult.draftPath);

        this.reportProgress({
          lifecycle: ExecutorLifecycle.QUALITY_CHECK,
          progress: 90,
          currentStep: '质量检测完成',
          message: `质量分数: ${qualityReport.score}, ${qualityReport.passed ? '通过' : '未通过'}`,
          details: { qualityReport },
        });

        // 如果质量检测未通过，给出警告但不阻塞
        if (!qualityReport.passed) {
          console.warn('[OneClickExecutor] 质量检测未通过:', qualityReport.issues);
        }
      } catch (error) {
        console.warn('[OneClickExecutor] 质量检测失败:', error);
        // 不阻塞，继续完成
      }
    }

    // ─── 阶段 6: 完成 ───────────────────────────────────────────────────────
    this.currentLifecycle = ExecutorLifecycle.COMPLETE;
    this.reportProgress({
      lifecycle: ExecutorLifecycle.COMPLETE,
      progress: 100,
      currentStep: '处理完成',
      message: masterResult.draftPath
        ? `✅ 剪映草稿已生成: ${masterResult.draftPath}`
        : '✅ 处理完成',
    });

    eventBus.emit(EventChannels.TASK_COMPLETED, {
      taskId: masterResult.taskId,
      result: masterResult,
    });

    return {
      success: true,
      lifecycle: ExecutorLifecycle.COMPLETE,
      draftPath: masterResult.draftPath,
      outputName: `output_${masterResult.taskId}`,
      progress: this.createProgress('完成', 100),
    };
  }

  /**
   * 中止执行
   */
  abort(): void {
    this.abortController?.abort();
    this.currentLifecycle = ExecutorLifecycle.FAILED;
    console.log('[OneClickExecutor] 执行已中止');
  }

  /**
   * 获取当前生命周期状态
   */
  getLifecycle(): ExecutorLifecycle {
    return this.currentLifecycle;
  }

  // ─── 私有辅助方法 ─────────────────────────────────────────────────────────

  /**
   * 报告进度
   */
  private reportProgress(progress: OneClickExecutorProgress): void {
    console.log(`[OneClickExecutor] [${progress.lifecycle}] ${progress.progress}% - ${progress.message}`);

    if (this.progressCallback) {
      this.progressCallback(progress);
    }

    eventBus.emit(EventChannels.TASK_STEP_UPDATE, {
      name: progress.currentStep,
      status: progress.lifecycle === ExecutorLifecycle.FAILED ? 'failed' : 'running',
      message: progress.message,
    });
  }

  /**
   * 创建进度对象
   */
  private createProgress(
    currentStep: string,
    progress: number,
    details?: OneClickExecutorProgress['details']
  ): OneClickExecutorProgress {
    return {
      lifecycle: this.currentLifecycle,
      progress,
      currentStep,
      message: currentStep,
      details,
    };
  }

  /**
   * 创建失败结果
   */
  private failWithError(
    message: string,
    error: unknown
  ): OneClickExecutorResult {
    this.currentLifecycle = ExecutorLifecycle.FAILED;

    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[OneClickExecutor] ${message}:`, error);

    eventBus.emit(EventChannels.TASK_FAILED, {
      taskId: undefined,
      error: errorMsg,
    });

    return {
      success: false,
      lifecycle: ExecutorLifecycle.FAILED,
      progress: this.createProgress(message, 0, { errorMessage: errorMsg }),
      error: errorMsg,
    };
  }

  /**
   * 构建剪辑规划提示词
   */
  private buildPlanningPrompt(
    scanResult: ProjectScanResult,
    instruction: string
  ): string {
    const videoInfo = scanResult.videoFiles.length > 0
      ? `主视频: ${scanResult.videoFiles[0]}`
      : '无主视频';

    const templateInfo = scanResult.templateFiles.length > 0
      ? `模板: ${scanResult.templateFiles.join(', ')}`
      : '无指定模板';

    const materialInfo = scanResult.materialFolders.length > 0
      ? `素材目录: ${scanResult.materialFolders.join(', ')}`
      : '无素材目录';

    const specInfo = scanResult.specFiles.length > 0
      ? `规范文件: ${scanResult.specFiles.join(', ')}`
      : '无规范文件';

    return `
用户需求: ${instruction}

项目资源:
- ${videoInfo}
- ${templateInfo}
- ${materialInfo}
- ${specInfo}
- 总大小: ${(scanResult.totalSize / 1024 / 1024).toFixed(2)} MB

请生成详细的剪辑规划，包括:
1. 推荐使用的模板（如果有）
2. 剪辑节奏建议
3. 字幕处理方式
4. 配乐/音效建议
5. 重点片段标记
`.trim();
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/** 导出单例 */
export const oneClickExecutor = new OneClickExecutor();
