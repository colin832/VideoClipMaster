/**
 * 规则引擎 - 从错误中学习，生成修正规则，下次执行时应用
 */

import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { CorrectionRule, ErrorType, MistakeRecord } from './types';
import { mistakeTracker } from './mistake_tracker';

const KNOWLEDGE_BASE_DIR = join(process.cwd(), 'src', 'lib', 'knowledge_base');
const RULES_FILE = join(KNOWLEDGE_BASE_DIR, 'rules.json');

/** 最小支持度（错误出现次数） */
const MIN_SUPPORT = 2;

/** 最小置信度（成功率） */
const MIN_CONFIDENCE = 0.6;

interface RulesDatabase {
  version: number;
  rules: CorrectionRule[];
  lastUpdated: number;
}

export class RuleEngine {
  private db: RulesDatabase | null = null;

  /**
   * 加载规则数据库
   */
  async loadDatabase(): Promise<RulesDatabase> {
    if (this.db) return this.db;

    try {
      if (existsSync(RULES_FILE)) {
        const data = await readFile(RULES_FILE, 'utf-8');
        this.db = JSON.parse(data);
        return this.db!;
      }
    } catch (e) {
      console.error('[RuleEngine] 加载数据库失败:', e);
    }

    this.db = {
      version: 1,
      rules: [],
      lastUpdated: Date.now(),
    };
    return this.db;
  }

  /**
   * 保存规则数据库
   */
  private async saveDatabase(): Promise<void> {
    if (!this.db) return;

    try {
      if (!existsSync(KNOWLEDGE_BASE_DIR)) {
        await mkdir(KNOWLEDGE_BASE_DIR, { recursive: true });
      }
      this.db!.lastUpdated = Date.now();
      await writeFile(RULES_FILE, JSON.stringify(this.db, null, 2), 'utf-8');
      console.log(`[RuleEngine] 已保存 ${this.db!.rules.length} 条规则`);
    } catch (e) {
      console.error('[RuleEngine] 保存数据库失败:', e);
    }
  }

  /**
   * 从错误记录中学习，生成新规则
   */
  async learnFromMistakes(): Promise<CorrectionRule[]> {
    const mistakes = await mistakeTracker.getRecentMistakes(100);
    const newRules: CorrectionRule[] = [];

    // 按错误类型分组
    const mistakesByType = this.groupByErrorType(mistakes);

    for (const [errorType, typeMistakes] of Object.entries(mistakesByType)) {
      if (typeMistakes.length < MIN_SUPPORT) continue;

      // 分析修正模式
      const patterns = this.analyzeCorrectionPatterns(typeMistakes);

      for (const pattern of patterns) {
        // 检查是否已存在相似规则
        const existingRule = this.findSimilarRule(errorType as ErrorType, pattern);

        if (existingRule) {
          // 更新已有规则的成功率
          this.updateRuleStats(existingRule, pattern.success);
        } else if (pattern.confidence >= MIN_CONFIDENCE) {
          // 创建新规则
          const newRule = this.createRule(errorType as ErrorType, pattern);
          newRules.push(newRule);
          (await this.loadDatabase()).rules.push(newRule);
        }
      }
    }

    if (newRules.length > 0) {
      await this.saveDatabase();
      console.log(`[RuleEngine] 从 ${mistakes.length} 条错误中学习了 ${newRules.length} 条新规则`);
    }

    return newRules;
  }

  /**
   * 按错误类型分组
   */
  private groupByErrorType(mistakes: MistakeRecord[]): Record<string, MistakeRecord[]> {
    const grouped: Record<string, MistakeRecord[]> = {};
    for (const mistake of mistakes) {
      if (!grouped[mistake.errorType]) {
        grouped[mistake.errorType] = [];
      }
      grouped[mistake.errorType].push(mistake);
    }
    return grouped;
  }

  /**
   * 分析修正模式
   */
  private analyzeCorrectionPatterns(mistakes: MistakeRecord[]): Array<{
    keywords: string[];
    action: { type: string; params: Record<string, unknown> };
    success: boolean;
    confidence: number;
  }> {
    const patterns: Map<string, {
      keywords: string[];
      actions: Map<string, number>;
      successCount: number;
      totalCount: number;
    }> = new Map();

    for (const mistake of mistakes) {
      // 提取关键词
      const keywords = this.extractKeywords(mistake.description);

      // 提取动作
      const action = this.extractAction(mistake.beforeState, mistake.afterState);
      const actionKey = JSON.stringify(action);

      const key = keywords.sort().join(',');
      if (!patterns.has(key)) {
        patterns.set(key, {
          keywords,
          actions: new Map(),
          successCount: 0,
          totalCount: 0,
        });
      }

      const pattern = patterns.get(key)!;
      pattern.actions.set(actionKey, (pattern.actions.get(actionKey) || 0) + 1);
      pattern.totalCount++;

      if (mistake.resolved) {
        pattern.successCount++;
      }
    }

    return Array.from(patterns.values()).map(p => {
      // 找出最常见的动作
      const topAction = Array.from(p.actions.entries())
        .sort((a, b) => b[1] - a[1])[0];

      return {
        keywords: p.keywords,
        action: JSON.parse(topAction[0]),
        success: p.successCount / p.totalCount >= MIN_CONFIDENCE,
        confidence: p.totalCount >= MIN_SUPPORT
          ? p.successCount / p.totalCount
          : 0,
      };
    });
  }

  /**
   * 提取关键词
   */
  private extractKeywords(description: string): string[] {
    // 移除标点符号，分割成单词
    const words = description
      .replace(/[，。！？、：；""''【】（）]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 2)
      .slice(0, 5);

    return Array.from(new Set(words));
  }

  /**
   * 提取动作
   */
  private extractAction(
    beforeState: Record<string, unknown>,
    afterState: Record<string, unknown>
  ): { type: string; params: Record<string, unknown> } {
    const changedKeys: string[] = [];

    for (const key of Object.keys(afterState)) {
      if (JSON.stringify(beforeState[key]) !== JSON.stringify(afterState[key])) {
        changedKeys.push(key);
      }
    }

    const params: Record<string, unknown> = {};
    for (const key of changedKeys) {
      params[key] = afterState[key];
    }

    return {
      type: changedKeys.length === 1 ? `set_${changedKeys[0]}` : 'update_multiple',
      params,
    };
  }

  /**
   * 查找相似规则
   */
  private findSimilarRule(
    errorType: ErrorType,
    pattern: { keywords: string[] }
  ): CorrectionRule | null {
    const db = this.db;
    if (!db) return null;

    for (const rule of db.rules) {
      if (rule.triggerPattern.errorType !== errorType) continue;

      const ruleKeywords = rule.triggerPattern.keywords || [];
      const overlap = pattern.keywords.filter(k =>
        ruleKeywords.some(rk => rk.includes(k) || k.includes(rk))
      );

      // 关键词重叠超过 50% 认为相似
      if (overlap.length >= Math.min(pattern.keywords.length, ruleKeywords.length) * 0.5) {
        return rule;
      }
    }

    return null;
  }

  /**
   * 更新规则统计
   */
  private updateRuleStats(rule: CorrectionRule, success: boolean): void {
    if (success) {
      rule.successCount++;
    } else {
      rule.failureCount++;
    }
    rule.lastUsed = Date.now();
  }

  /**
   * 创建新规则
   */
  private createRule(
    errorType: ErrorType,
    pattern: { keywords: string[]; action: { type: string; params: Record<string, unknown> } }
  ): CorrectionRule {
    return {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      triggerPattern: {
        errorType,
        keywords: pattern.keywords,
      },
      action: pattern.action,
      successCount: 0,
      failureCount: 0,
      enabled: true,
      source: 'auto',
    };
  }

  /**
   * 手动添加规则
   */
  async addManualRule(rule: Omit<CorrectionRule, 'id' | 'timestamp' | 'successCount' | 'failureCount' | 'source'>): Promise<CorrectionRule> {
    const db = await this.loadDatabase();

    const newRule: CorrectionRule = {
      ...rule,
      id: `rule_manual_${Date.now()}`,
      timestamp: Date.now(),
      successCount: 0,
      failureCount: 0,
      source: 'manual',
    };

    db.rules.push(newRule);
    await this.saveDatabase();

    console.log(`[RuleEngine] 添加手动规则: ${newRule.id}`);
    return newRule;
  }

  /**
   * 应用规则（检查是否有匹配的规则）
   */
  async applyRules(context: {
    errorType?: ErrorType;
    description?: string;
    currentState?: Record<string, unknown>;
  }): Promise<Array<{ rule: CorrectionRule; confidence: number }>> {
    const db = await this.loadDatabase();
    const matches: Array<{ rule: CorrectionRule; confidence: number }> = [];

    for (const rule of db.rules) {
      if (!rule.enabled) continue;

      const confidence = this.calculateMatchConfidence(rule, context);
      if (confidence > 0.3) {
        matches.push({ rule, confidence });
      }
    }

    // 按置信度排序
    matches.sort((a, b) => b.confidence - a.confidence);

    return matches.slice(0, 5);
  }

  /**
   * 计算规则匹配置信度
   */
  private calculateMatchConfidence(
    rule: CorrectionRule,
    context: { errorType?: ErrorType; description?: string; currentState?: Record<string, unknown> }
  ): number {
    let score = 0;
    let maxScore = 0;

    // 错误类型匹配 (40%)
    if (rule.triggerPattern.errorType && context.errorType) {
      maxScore += 40;
      if (rule.triggerPattern.errorType === context.errorType) {
        score += 40;
      }
    }

    // 关键词匹配 (40%)
    const ruleKeywords = rule.triggerPattern.keywords || [];
    if (ruleKeywords.length > 0 && context.description) {
      maxScore += 40;
      const descLower = context.description.toLowerCase();
      const matchedKeywords = ruleKeywords.filter(k =>
        descLower.includes(k.toLowerCase())
      );
      score += (matchedKeywords.length / ruleKeywords.length) * 40;
    }

    // 历史成功率 (20%)
    maxScore += 20;
    const total = rule.successCount + rule.failureCount;
    if (total > 0) {
      score += (rule.successCount / total) * 20;
    }

    return maxScore > 0 ? score / maxScore : 0;
  }

  /**
   * 标记规则执行结果
   */
  async markRuleResult(ruleId: string, success: boolean): Promise<void> {
    const db = await this.loadDatabase();
    const rule = db.rules.find(r => r.id === ruleId);

    if (rule) {
      if (success) {
        rule.successCount++;
      } else {
        rule.failureCount++;
      }
      rule.lastUsed = Date.now();
      await this.saveDatabase();
    }
  }

  /**
   * 启用/禁用规则
   */
  async setRuleEnabled(ruleId: string, enabled: boolean): Promise<boolean> {
    const db = await this.loadDatabase();
    const rule = db.rules.find(r => r.id === ruleId);

    if (rule) {
      rule.enabled = enabled;
      await this.saveDatabase();
      return true;
    }
    return false;
  }

  /**
   * 删除规则
   */
  async deleteRule(ruleId: string): Promise<boolean> {
    const db = await this.loadDatabase();
    const index = db.rules.findIndex(r => r.id === ruleId);

    if (index >= 0) {
      db.rules.splice(index, 1);
      await this.saveDatabase();
      return true;
    }
    return false;
  }

  /**
   * 获取所有规则
   */
  async getAllRules(): Promise<CorrectionRule[]> {
    const db = await this.loadDatabase();
    return db.rules;
  }

  /**
   * 获取启用的规则
   */
  async getEnabledRules(): Promise<CorrectionRule[]> {
    const db = await this.loadDatabase();
    return db.rules.filter(r => r.enabled);
  }

  /**
   * 获取规则统计
   */
  async getStats(): Promise<{
    total: number;
    enabled: number;
    byType: Record<ErrorType, number>;
    avgSuccessRate: number;
  }> {
    const db = await this.loadDatabase();

    const stats = {
      total: db.rules.length,
      enabled: db.rules.filter(r => r.enabled).length,
      byType: {} as Record<ErrorType, number>,
      avgSuccessRate: 0,
    };

    let totalSuccess = 0;
    let totalUsage = 0;

    for (const rule of db.rules) {
      const type = rule.triggerPattern.errorType || 'unknown';
      stats.byType[type] = (stats.byType[type] || 0) + 1;

      totalSuccess += rule.successCount;
      totalUsage += rule.successCount + rule.failureCount;
    }

    if (totalUsage > 0) {
      stats.avgSuccessRate = totalSuccess / totalUsage;
    }

    return stats;
  }

  /**
   * 优化规则（移除低质量规则）
   */
  async optimizeRules(): Promise<number> {
    const db = await this.loadDatabase();
    const originalCount = db.rules.length;

    // 移除成功率低于 30% 且使用次数 >= 3 的规则
    db.rules = db.rules.filter(rule => {
      const total = rule.successCount + rule.failureCount;
      if (total >= 3) {
        const successRate = rule.successCount / total;
        if (successRate < 0.3) {
          console.log(`[RuleEngine] 移除低质量规则: ${rule.id} (成功率 ${(successRate * 100).toFixed(1)}%)`);
          return false;
        }
      }
      return true;
    });

    const removed = originalCount - db.rules.length;
    if (removed > 0) {
      await this.saveDatabase();
    }

    return removed;
  }
}

/** 导出单例 */
export const ruleEngine = new RuleEngine();
