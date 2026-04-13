/**
 * 用户反馈处理器
 * - 接收用户反馈（"第3条字幕颜色不对"）
 * - 解析反馈内容
 * - 更新知识库
 * - 下次自动修正
 */

import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { FeedbackHistoryItem, ParsedFeedback, ErrorType } from './types';
import { mistakeTracker } from './mistake_tracker';
import { ruleEngine } from './rule_engine';

const KNOWLEDGE_BASE_DIR = join(process.cwd(), 'src', 'lib', 'knowledge_base');
const FEEDBACK_HISTORY_FILE = join(KNOWLEDGE_BASE_DIR, 'feedback_history.json');

/** 反馈类型关键词 */
const FEEDBACK_TYPE_KEYWORDS: Record<string, string[]> = {
  correction: [
    '不对', '错误', '修改', '改变', '调整', '换', '改成',
    '不是', '需要改', '要改', '应该', '更好', '不对',
    'wrong', 'incorrect', 'change', 'fix', 'adjust',
  ],
  approval: [
    '好的', '可以', '行', '对', '满意', '没错',
    'ok', 'okay', 'yes', 'good', 'correct',
  ],
  rejection: [
    '不要', '不行', '不对', '拒绝', '取消',
    'no', 'not', 'don\'t', 'cancel',
  ],
  comment: [
    '感觉', '觉得', '建议', '希望', '最好',
    'think', 'feel', 'suggest', 'recommend',
  ],
};

/** 目标元素关键词 */
const TARGET_KEYWORDS: Record<string, string> = {
  '字幕': 'subtitle',
  '颜色': 'color',
  '字体': 'font',
  '大小': 'fontSize',
  '位置': 'position',
  '背景': 'background',
  '动画': 'animation',
  '转场': 'transition',
  '时长': 'duration',
  '封面': 'thumbnail',
  '标题': 'title',
  '音乐': 'audio',
  '音量': 'volume',
  '滤镜': 'filter',
  '节奏': 'rhythm',
  '速度': 'speed',
  '模板': 'template',
  '预设': 'preset',
};

/** 序号正则 */
const INDEX_PATTERN = /第([一二三四五六七八九十百千万\d]+)[条个段项个]/;

interface FeedbackDatabase {
  version: number;
  history: FeedbackHistoryItem[];
  lastUpdated: number;
}

export class FeedbackHandler {
  private db: FeedbackDatabase | null = null;

  /**
   * 加载反馈历史数据库
   */
  async loadDatabase(): Promise<FeedbackDatabase> {
    if (this.db) return this.db;

    try {
      if (existsSync(FEEDBACK_HISTORY_FILE)) {
        const data = await readFile(FEEDBACK_HISTORY_FILE, 'utf-8');
        this.db = JSON.parse(data);
        return this.db!;
      }
    } catch (e) {
      console.error('[FeedbackHandler] 加载数据库失败:', e);
    }

    this.db = {
      version: 1,
      history: [],
      lastUpdated: Date.now(),
    };
    return this.db;
  }

  /**
   * 保存反馈历史数据库
   */
  private async saveDatabase(): Promise<void> {
    if (!this.db) return;

    try {
      if (!existsSync(KNOWLEDGE_BASE_DIR)) {
        await mkdir(KNOWLEDGE_BASE_DIR, { recursive: true });
      }
      this.db!.lastUpdated = Date.now();
      await writeFile(FEEDBACK_HISTORY_FILE, JSON.stringify(this.db, null, 2), 'utf-8');
    } catch (e) {
      console.error('[FeedbackHandler] 保存数据库失败:', e);
    }
  }

  /**
   * 处理用户反馈
   */
  async processFeedback(params: {
    taskId: string;
    videoPath: string;
    content: string;
    currentState?: Record<string, unknown>;
  }): Promise<{
    parsed: ParsedFeedback;
    appliedRules: string[];
    suggestions: Array<{ rule: string; action: string }>;
  }> {
    const db = await this.loadDatabase();

    // 1. 解析反馈内容
    const parsed = this.parseFeedback(params.content, params.currentState);

    // 2. 查找可能适用的规则
    const matches = await ruleEngine.applyRules({
      description: params.content,
      currentState: params.currentState,
    });

    const appliedRules: string[] = [];
    const suggestions: Array<{ rule: string; action: string }> = [];

    // 3. 自动应用高置信度规则
    for (const match of matches) {
      if (match.confidence >= 0.7) {
        appliedRules.push(match.rule.id);
        suggestions.push({
          rule: match.rule.id,
          action: JSON.stringify(match.rule.action),
        });

        // 标记规则使用
        await ruleEngine.markRuleResult(match.rule.id, true);
      }
    }

    // 4. 记录反馈
    const historyItem: FeedbackHistoryItem = {
      id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      taskId: params.taskId,
      videoPath: params.videoPath,
      feedbackType: parsed.intent === 'change' ? 'correction'
        : parsed.intent === 'confirm' ? 'approval'
        : parsed.intent === 'reject' ? 'rejection'
        : 'comment',
      content: params.content,
      parsedResult: parsed,
      appliedRules,
      success: appliedRules.length > 0,
    };

    db.history.push(historyItem);

    // 保留最近 300 条记录
    if (db.history.length > 300) {
      db.history = db.history.slice(-300);
    }

    await this.saveDatabase();

    // 5. 如果是修正类反馈，记录错误
    if (parsed.intent === 'change' && parsed.target) {
      await mistakeTracker.recordMistake({
        taskId: params.taskId,
        videoPath: params.videoPath,
        description: params.content,
        beforeState: { [parsed.attribute || 'unknown']: parsed.currentValue },
        afterState: { [parsed.attribute || 'unknown']: parsed.suggestedValue },
        feedback: params.content,
      });
    }

    console.log(`[FeedbackHandler] 处理反馈: ${parsed.intent} - ${parsed.target} - ${parsed.attribute || 'N/A'}`);

    return { parsed, appliedRules, suggestions };
  }

  /**
   * 解析反馈内容
   */
  parseFeedback(content: string, currentState?: Record<string, unknown>): ParsedFeedback {
    const lowerContent = content.toLowerCase();

    // 1. 确定意图
    const intent = this.detectIntent(lowerContent);

    // 2. 提取目标
    const target = this.extractTarget(content);

    // 3. 提取属性
    const attribute = this.extractAttribute(content);

    // 4. 提取当前值和建议值
    let currentValue: unknown = undefined;
    let suggestedValue: unknown = undefined;

    if (currentState && attribute) {
      currentValue = currentState[attribute];
    }

    // 尝试从文本中提取建议值
    suggestedValue = this.extractSuggestedValue(content);

    // 5. 提取原因
    const reason = this.extractReason(content);

    return {
      intent,
      target,
      attribute,
      currentValue,
      suggestedValue,
      reason,
    };
  }

  /**
   * 检测反馈意图
   */
  private detectIntent(content: string): ParsedFeedback['intent'] {
    for (const [type, keywords] of Object.entries(FEEDBACK_TYPE_KEYWORDS)) {
      for (const keyword of keywords) {
        if (content.includes(keyword)) {
          if (type === 'correction') return 'change';
          if (type === 'approval') return 'confirm';
          if (type === 'rejection') return 'reject';
          return 'comment';
        }
      }
    }
    return 'comment';
  }

  /**
   * 提取目标（第3条字幕 -> subtitle）
   */
  private extractTarget(content: string): string {
    // 尝试匹配序号
    const indexMatch = content.match(INDEX_PATTERN);

    // 尝试匹配目标关键词
    for (const [keyword, mapped] of Object.entries(TARGET_KEYWORDS)) {
      if (content.includes(keyword)) {
        // 如果有序号，附加到目标上
        if (indexMatch) {
          return `item_${indexMatch[1]}_${mapped}`;
        }
        return mapped;
      }
    }

    // 默认返回未知
    return indexMatch ? `item_${indexMatch[1]}` : 'unknown';
  }

  /**
   * 提取属性（颜色不对 -> color）
   */
  private extractAttribute(content: string): string | undefined {
    for (const [keyword, mapped] of Object.entries(TARGET_KEYWORDS)) {
      if (content.includes(keyword)) {
        return mapped;
      }
    }
    return undefined;
  }

  /**
   * 提取建议值（改成蓝色 -> blue）
   */
  private extractSuggestedValue(content: string): unknown {
    // 颜色映射
    const colorMap: Record<string, string> = {
      '红色': 'red', '蓝色': 'blue', '绿色': 'green', '黄色': 'yellow',
      '白色': 'white', '黑色': 'black', '粉色': 'pink', '紫色': 'purple',
      '橙色': 'orange', '灰色': 'gray',
    };

    for (const [cn, en] of Object.entries(colorMap)) {
      if (content.includes(cn)) return en;
    }

    // 位置映射
    const positionMap: Record<string, string> = {
      '顶部': 'top', '上方': 'top', '上面': 'top',
      '中间': 'center', '中部': 'center', '居中': 'center',
      '底部': 'bottom', '下方': 'bottom', '下面': 'bottom',
    };

    for (const [cn, en] of Object.entries(positionMap)) {
      if (content.includes(cn)) return en;
    }

    // 字体大小
    const sizeMatch = content.match(/(\d+)[号个]字体|字体[大小](\d+)/);
    if (sizeMatch) {
      const size = parseInt(sizeMatch[1] || sizeMatch[2]);
      if (size > 0) return size;
    }

    // 布尔值
    if (content.includes('开') || content.includes('启用')) return true;
    if (content.includes('关') || content.includes('禁用')) return false;

    // 数值
    const numberMatch = content.match(/(\d+(?:\.\d+)?)/);
    if (numberMatch) {
      return parseFloat(numberMatch[1]);
    }

    return undefined;
  }

  /**
   * 提取原因
   */
  private extractReason(content: string): string | undefined {
    // 常见原因连接词
    const reasonPatterns = [
      /太([^\s，,。]+)了/,
      /有点([^\s，,。]+)/,
      /比较([^\s，,。]+)/,
      /感觉([^\s，,。]+)/,
      /因为([^\s，,。]+)/,
      /由于([^\s，,。]+)/,
    ];

    for (const pattern of reasonPatterns) {
      const match = content.match(pattern);
      if (match) {
        return match[0];
      }
    }

    return undefined;
  }

  /**
   * 获取反馈统计
   */
  async getStats(): Promise<{
    totalFeedback: number;
    corrections: number;
    approvals: number;
    rejections: number;
    comments: number;
    avgResolutionTime?: number;
  }> {
    const db = await this.loadDatabase();

    const stats = {
      totalFeedback: db.history.length,
      corrections: 0,
      approvals: 0,
      rejections: 0,
      comments: 0,
    };

    for (const item of db.history) {
      switch (item.feedbackType) {
        case 'correction': stats.corrections++; break;
        case 'approval': stats.approvals++; break;
        case 'rejection': stats.rejections++; break;
        case 'comment': stats.comments++; break;
      }
    }

    return stats;
  }

  /**
   * 获取最近反馈
   */
  async getRecentFeedback(limit = 20): Promise<FeedbackHistoryItem[]> {
    const db = await this.loadDatabase();
    return db.history.slice(-limit).reverse();
  }

  /**
   * 获取特定任务的反馈
   */
  async getFeedbackByTask(taskId: string): Promise<FeedbackHistoryItem[]> {
    const db = await this.loadDatabase();
    return db.history.filter(f => f.taskId === taskId);
  }

  /**
   * 清除旧反馈
   */
  async cleanupOldFeedback(daysOld = 60): Promise<number> {
    const db = await this.loadDatabase();
    const cutoff = Date.now() - daysOld * 24 * 60 * 60 * 1000;

    const originalCount = db.history.length;
    db.history = db.history.filter(f => f.timestamp > cutoff);

    const removed = originalCount - db.history.length;
    if (removed > 0) {
      await this.saveDatabase();
      console.log(`[FeedbackHandler] 清理了 ${removed} 条旧反馈`);
    }

    return removed;
  }

  /**
   * 生成修正建议（基于历史反馈）
   */
  async generateSuggestions(context: {
    taskId?: string;
    videoPath?: string;
    currentState?: Record<string, unknown>;
  }): Promise<Array<{
    target: string;
    attribute: string;
    suggestedValue: unknown;
    reason: string;
    confidence: number;
  }>> {
    const suggestions: Array<{
      target: string;
      attribute: string;
      suggestedValue: unknown;
      reason: string;
      confidence: number;
    }> = [];

    // 查找相似上下文的成功修正
    const db = await this.loadDatabase();

    for (const item of db.history.slice(-50).reverse()) {
      if (item.feedbackType !== 'correction' || !item.parsedResult) continue;

      const parsed = item.parsedResult;

      // 计算上下文相似度
      let similarity = 0;
      if (context.taskId === item.taskId) similarity += 0.5;
      if (context.videoPath === item.videoPath) similarity += 0.3;
      if (parsed.suggestedValue !== undefined) similarity += 0.2;

      if (similarity > 0.3 && parsed.suggestedValue !== undefined) {
        suggestions.push({
          target: parsed.target,
          attribute: parsed.attribute || 'unknown',
          suggestedValue: parsed.suggestedValue,
          reason: parsed.reason || '基于历史反馈',
          confidence: similarity,
        });
      }
    }

    // 去重，保留最高置信度
    const deduped = new Map<string, typeof suggestions[0]>();
    for (const s of suggestions) {
      const key = `${s.target}:${s.attribute}`;
      if (!deduped.has(key) || deduped.get(key)!.confidence < s.confidence) {
        deduped.set(key, s);
      }
    }

    return Array.from(deduped.values())
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 5);
  }
}

/** 导出单例 */
export const feedbackHandler = new FeedbackHandler();
