/**
 * 知识库系统 - 统一导出
 * 自进化学习系统的核心入口
 */

export * from './types';
export { MistakeTracker, mistakeTracker } from './mistake_tracker';
export { RuleEngine, ruleEngine } from './rule_engine';
export { FeedbackHandler, feedbackHandler } from './feedback_handler';
export { TemplateManager, templateManager } from './template_manager';

/**
 * 知识库系统 - 自进化主控制器
 */
import { mistakeTracker, MistakeTracker } from './mistake_tracker';
import { ruleEngine, RuleEngine } from './rule_engine';
import { feedbackHandler, FeedbackHandler } from './feedback_handler';
import { templateManager, TemplateManager } from './template_manager';
import { ErrorType } from './types';

export class KnowledgeBase {
  readonly mistakes: MistakeTracker;
  readonly rules: RuleEngine;
  readonly feedback: FeedbackHandler;
  readonly templates: TemplateManager;

  constructor() {
    this.mistakes = mistakeTracker;
    this.rules = ruleEngine;
    this.feedback = feedbackHandler;
    this.templates = templateManager;
  }

  /**
   * 初始化知识库
   */
  async initialize(): Promise<void> {
    console.log('[KnowledgeBase] 初始化知识库...');

    // 触发各模块加载数据库
    await Promise.all([
      this.mistakes.loadDatabase(),
      this.rules.loadDatabase(),
      this.feedback.loadDatabase(),
      this.templates.loadDatabase(),
    ]);

    // 从错误中学习规则
    const newRules = await this.rules.learnFromMistakes();
    if (newRules.length > 0) {
      console.log(`[KnowledgeBase] 通过学习生成了 ${newRules.length} 条新规则`);
    }

    console.log('[KnowledgeBase] 初始化完成');
  }

  /**
   * 处理用户反馈并自动学习
   */
  async processUserFeedback(params: {
    taskId: string;
    videoPath: string;
    content: string;
    currentState?: Record<string, unknown>;
  }): Promise<{
    success: boolean;
    appliedRules: string[];
    suggestions: Array<{ target: string; attribute: string; suggestedValue: unknown }>;
    activeTemplate: string | null;
  }> {
    // 1. 处理反馈
    const result = await this.feedback.processFeedback(params);

    // 2. 如果有修正意图，触发规则学习
    if (result.parsed.intent === 'change') {
      await this.rules.learnFromMistakes();
    }

    // 3. 获取当前激活模板
    const activeTemplate = await this.templates.getActiveTemplate();

    return {
      success: result.appliedRules.length > 0 || result.parsed.intent !== 'change',
      appliedRules: result.appliedRules,
      suggestions: result.suggestions.map(s => ({
        target: s.rule,
        attribute: '',
        suggestedValue: s.action,
      })),
      activeTemplate: activeTemplate?.name || null,
    };
  }

  /**
   * 获取系统状态摘要
   */
  async getStatus(): Promise<{
    mistakes: {
      total: number;
      unresolved: number;
      topErrorTypes: Array<{ type: ErrorType; count: number }>;
    };
    rules: {
      total: number;
      enabled: number;
      avgSuccessRate: number;
    };
    feedback: {
      total: number;
      corrections: number;
    };
    templates: {
      total: number;
      active: string | null;
    };
  }> {
    const [mistakesStats, rulesStats, feedbackStats, templatesStats] = await Promise.all([
      this.mistakes.getStats(),
      this.rules.getStats(),
      this.feedback.getStats(),
      this.templates.getStats(),
    ]);

    return {
      mistakes: {
        total: mistakesStats.total,
        unresolved: mistakesStats.unresolved,
        topErrorTypes: Object.entries(mistakesStats.byType)
          .map(([type, count]) => ({ type: type as ErrorType, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5),
      },
      rules: {
        total: rulesStats.total,
        enabled: rulesStats.enabled,
        avgSuccessRate: rulesStats.avgSuccessRate,
      },
      feedback: {
        total: feedbackStats.totalFeedback,
        corrections: feedbackStats.corrections,
      },
      templates: {
        total: templatesStats.total,
        active: templatesStats.activeTemplate,
      },
    };
  }

  /**
   * 执行自我优化
   */
  async optimize(): Promise<{
    removedRules: number;
    cleanedMistakes: number;
    cleanedFeedback: number;
  }> {
    console.log('[KnowledgeBase] 开始自我优化...');

    const [removedRules, cleanedMistakes, cleanedFeedback] = await Promise.all([
      this.rules.optimizeRules(),
      this.mistakes.cleanupResolved(),
      this.feedback.cleanupOldFeedback(),
    ]);

    console.log(`[KnowledgeBase] 优化完成: 移除${removedRules}条规则, 清理${cleanedMistakes}条错误, 清理${cleanedFeedback}条反馈`);

    return { removedRules, cleanedMistakes, cleanedFeedback };
  }
}

/** 导出单例 */
export const knowledgeBase = new KnowledgeBase();
