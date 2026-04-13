/**
 * 智能导演系统 - 类型定义
 */

/** 任务状态 */
export type TaskStatus = 'pending' | 'planning' | 'running' | 'completed' | 'failed';

/** 处理步骤 */
export interface ProcessStep {
  id: number;
  name: string;
  status: TaskStatus;
  message?: string;
  duration?: number;
}

/** 用户指令 */
export interface UserInstruction {
  videoPath: string;
  instruction: string;
  template?: string;
  sample?: string;
  spec?: string;
  options?: {
    learnStyle?: boolean;
    notifyFeishu?: boolean;
  };
}

/** 任务规划 */
export interface TaskPlan {
  id: string;
  videoPath: string;
  instruction: string;
  steps: ProcessStep[];
  status: TaskStatus;
  createdAt: Date;
  completedAt?: Date;
  result?: TaskResult;
  error?: string;
}

/** 任务结果 */
export interface TaskResult {
  success: boolean;
  draftPath?: string;
  outputName?: string;
  styleLearned?: boolean;
  analysis?: VideoAnalysis;
  qualityReport?: QualityReport;
  error?: string;
  result?: any;
}

/** 视频分析结果 */
export interface VideoAnalysis {
  duration: number;
  resolution: string;
  fps: number;
  width: number;
  height: number;
  format: string;
  bitrate: string;
  hasAudio: boolean;
  speechRate?: number;
  silenceRatio?: number;
  sceneChanges?: number;
  keyframes?: number[];
}

/** 质量检测报告 */
export interface QualityReport {
  passed: boolean;
  score: number;
  issues: QualityIssue[];
}

export interface QualityIssue {
  severity: 'warning' | 'error';
  type: string;
  message: string;
  location?: string;
}

/** 剪辑风格 */
export interface ClipStyle {
  transitions: string[];
  textStyle: {
    font: string;
    position: string;
    animation: string;
  };
  filter: string;
  rhythm: {
    silenceHandling: string;
    pace: 'fast' | 'normal' | 'slow';
  };
  thumbnail: {
    style: string;
    textPosition: string;
  };
}

/** 用户画像 */
export interface UserProfile {
  userId: string;
  style: ClipStyle;
  preferences: {
    defaultPreset: string;
    outputPath: string;
  };
  history: TaskHistoryItem[];
  feedbackCount: number;
}

export interface TaskHistoryItem {
  taskId: string;
  videoPath: string;
  preset: string;
  timestamp: Date;
  rating?: 'like' | 'dislike';
  styleId?: string;
}

/** 大脑配置 */
export interface BrainConfig {
  analyzeVideo: boolean;
  learnStyle: boolean;
  useQualityCheck: boolean;
  autoSelectPreset: boolean;
}

/** 工具类型 */
export type ToolType = 'pipeline' | 'analysis' | 'quality' | 'style';

export interface Tool {
  type: ToolType;
  name: string;
  execute: (params: unknown) => Promise<unknown>;
}