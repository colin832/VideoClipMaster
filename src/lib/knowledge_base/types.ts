/**
 * 知识库系统 - 类型定义
 */

/** 错误类型枚举 */
export type ErrorType =
  | 'subtitle'           // 字幕相关
  | 'timing'              // 时机/节奏相关
  | 'transition'          // 转场相关
  | 'style'               // 风格相关
  | 'quality'             // 质量相关
  | 'audio'               // 音频相关
  | 'template'           // 模板相关
  | 'processing'         // 处理相关
  | 'unknown';            // 未知

/** 错误严重程度 */
export type ErrorSeverity = 'low' | 'medium' | 'high' | 'critical';

/** 错误记录 */
export interface MistakeRecord {
  id: string;
  timestamp: number;
  taskId: string;
  videoPath: string;
  errorType: ErrorType;
  severity: ErrorSeverity;
  description: string;
  beforeState: Record<string, unknown>;  // 修正前的状态
  afterState: Record<string, unknown>;    // 修正后的状态
  feedback?: string;
  resolved: boolean;
  tags: string[];
}

/** 修正规则 */
export interface CorrectionRule {
  id: string;
  timestamp: number;
  triggerPattern: {
    errorType?: ErrorType;
    keywords?: string[];       // 触发关键词
    conditions?: Record<string, unknown>;  // 触发条件
  };
  action: {
    type: string;             // 动作类型
    params: Record<string, unknown>;  // 动作参数
  };
  successCount: number;       // 成功次数
  failureCount: number;       // 失败次数
  lastUsed?: number;
  enabled: boolean;
  source: 'auto' | 'manual';  // 规则来源
}

/** 模板配置 */
export interface TemplateConfig {
  id: string;
  name: string;
  description?: string;
  version: string;
  category: string;
  isDefault: boolean;
  isActive: boolean;
  config: {
    subtitle?: SubtitleConfig;
    transition?: TransitionConfig;
    style?: StyleConfig;
    thumbnail?: ThumbnailConfig;
  };
  createdAt: number;
  updatedAt: number;
}

/** 字幕配置 */
export interface SubtitleConfig {
  font: string;
  fontSize: number;
  color: string;
  position: 'top' | 'center' | 'bottom';
  backgroundColor?: string;
  animation: string;
}

/** 转场配置 */
export interface TransitionConfig {
  defaultType: string;
  duration: number;
  autoDetect: boolean;
}

/** 风格配置 */
export interface StyleConfig {
  filter: string;
  textStyle: {
    font: string;
    position: string;
    animation: string;
  };
  rhythm: {
    silenceHandling: string;
    pace: 'fast' | 'normal' | 'slow';
  };
}

/** 封面配置 */
export interface ThumbnailConfig {
  style: string;
  textPosition: string;
  textContent?: string;
}

/** 反馈历史记录 */
export interface FeedbackHistoryItem {
  id: string;
  timestamp: number;
  taskId: string;
  videoPath: string;
  feedbackType: 'correction' | 'approval' | 'rejection' | 'comment';
  content: string;
  parsedResult?: ParsedFeedback;
  appliedRules: string[];      // 应用的规则ID列表
  success: boolean;
}

/** 解析后的反馈内容 */
export interface ParsedFeedback {
  intent: 'change' | 'confirm' | 'reject' | 'comment';
  target: string;              // 目标元素 (如 "第3条字幕")
  attribute?: string;          // 属性 (如 "颜色")
  currentValue?: unknown;
  suggestedValue?: unknown;
  reason?: string;
}

/** 用户反馈统计 */
export interface FeedbackStats {
  totalFeedback: number;
  corrections: number;
  approvals: number;
  rejections: number;
  comments: number;
  topErrorTypes: Array<{ type: ErrorType; count: number }>;
  ruleHitRate: number;
}
