/**
 * 智能导演系统 - 入口文件
 */

// Types
export type {
  ProcessStep,
  TaskPlan,
  TaskResult,
  VideoAnalysis,
  BrainConfig,
  UserInstruction,
} from './types';

// Brain core
export { DirectorBrain, directorBrain } from './brain';
export { TaskPlanner } from './planner';
export { Executor } from './executor';
export { aiClient } from './ai_client';

// Master brain (new)
export { MasterBrain, masterBrain } from './master_brain';
export { OneClickExecutor } from './one_click_executor';
export { AgentSelector, AgentType, agentSelector } from './agent_selector';

// Auto reviewer (new)
export { autoReview, toQualityReport, type ReviewResult, type ReviewTarget, type SubtitleSegment } from './auto_reviewer';
export { generateReviewReport, toMarkdownReport, toJsonReport, toCompactReport, type ReviewReport, type CompactReport } from './review_report';

// Subtitle classifier
export { classifySubtitles, classifyByHeuristic, type SubtitleType, type SubtitleClassification, type SubtitleClassifyResult } from './subtitle_classifier';

// Sticker recommender
export { recommendStickers, recommendStickersForTimeline, loadCustomStickers, type StickerRecommendation, type StickerCategory } from './sticker_recommender';

// Task queue & batch processor
export { TaskQueue, type QueueConfig, type QueuedTask, type TaskOverrideConfig, type QueueStats } from './task_queue';
export { BatchProcessor, type BatchJob, type BatchVideo, type BatchProgress } from './batch_processor';
