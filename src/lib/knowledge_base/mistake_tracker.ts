/**
 * 犯错记录器 - 记录错误类型、错误详情、修正前后对比
 * 支持自动归类错误
 */

import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { MistakeRecord, ErrorType, ErrorSeverity } from './types';

const KNOWLEDGE_BASE_DIR = join(process.cwd(), 'src', 'lib', 'knowledge_base');
const MISTAKES_FILE = join(KNOWLEDGE_BASE_DIR, 'mistakes.json');

/** 最大记录数 */
const MAX_RECORDS = 500;

/** 错误关键词映射表 */
const ERROR_KEYWORD_MAP: Record<ErrorType, string[]> = {
  subtitle: [
    '字幕', 'subtitle', '文字', '颜色', '字体', '大小', '位置',
    '第1条', '第2条', '第3条', '第4条', '第5条', '花字',
  ],
  timing: [
    '时机', 'timing', '节奏', '太快', '太慢', '停顿', '剪切点',
    'cut', 'split', 'splitpoint',
  ],
  transition: [
    '转场', 'transition', 'fade', 'dissolve', 'cut', 'wipe',
    '过渡', '切换', '效果',
  ],
  style: [
    '风格', 'style', '滤镜', 'filter', '调色', '颜色', '亮度',
    '饱和度', '对比度',
  ],
  quality: [
    '质量', 'quality', '模糊', '清晰度', '分辨率', '画质',
    'bitrate', '720p', '1080p', '4k',
  ],
  audio: [
    '音频', 'audio', '声音', '静音', '噪音', '杂音', '配乐',
    '背景音乐', 'BGM', '音量',
  ],
  template: [
    '模板', 'template', '预设', 'preset', '样式',
  ],
  processing: [
    '处理', 'processing', '崩溃', '错误', '失败', '卡顿',
    '超时', '内存不足',
  ],
  unknown: [],
};

/** 严重程度默认值映射 */
const DEFAULT_SEVERITY: Record<ErrorType, ErrorSeverity> = {
  subtitle: 'medium',
  timing: 'high',
  transition: 'medium',
  style: 'medium',
  quality: 'high',
  audio: 'high',
  template: 'low',
  processing: 'critical',
  unknown: 'medium',
};

interface MistakesDatabase {
  version: number;
  records: MistakeRecord[];
  lastUpdated: number;
}

export class MistakeTracker {
  private db: MistakesDatabase | null = null;
  private saveDebounceTimer: NodeJS.Timeout | null = null;

  /**
   * 加载错误记录数据库
   */
  async loadDatabase(): Promise<MistakesDatabase> {
    if (this.db) return this.db;

    try {
      if (existsSync(MISTAKES_FILE)) {
        const data = await readFile(MISTAKES_FILE, 'utf-8');
        this.db = JSON.parse(data);
        return this.db!;
      }
    } catch (e) {
      console.error('[MistakeTracker] 加载数据库失败:', e);
    }

    this.db = {
      version: 1,
      records: [],
      lastUpdated: Date.now(),
    };
    return this.db;
  }

  /**
   * 保存错误记录数据库
   */
  private async saveDatabase(): Promise<void> {
    if (!this.db) return;

    // 防抖：500ms 内不重复保存
    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
    }

    this.saveDebounceTimer = setTimeout(async () => {
      try {
        if (!existsSync(KNOWLEDGE_BASE_DIR)) {
          await mkdir(KNOWLEDGE_BASE_DIR, { recursive: true });
        }
        this.db!.lastUpdated = Date.now();
        await writeFile(MISTAKES_FILE, JSON.stringify(this.db, null, 2), 'utf-8');
        console.log(`[MistakeTracker] 已保存 ${this.db!.records.length} 条错误记录`);
      } catch (e) {
        console.error('[MistakeTracker] 保存数据库失败:', e);
      }
    }, 500);
  }

  /**
   * 记录一个错误
   */
  async recordMistake(params: {
    taskId: string;
    videoPath: string;
    errorType?: ErrorType;
    severity?: ErrorSeverity;
    description: string;
    beforeState: Record<string, unknown>;
    afterState: Record<string, unknown>;
    feedback?: string;
    tags?: string[];
  }): Promise<MistakeRecord> {
    const db = await this.loadDatabase();

    // 自动归类错误
    const errorType = params.errorType || this.classifyError(params.description);
    const severity = params.severity || DEFAULT_SEVERITY[errorType];

    const record: MistakeRecord = {
      id: `mistake_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      taskId: params.taskId,
      videoPath: params.videoPath,
      errorType,
      severity,
      description: params.description,
      beforeState: params.beforeState,
      afterState: params.afterState,
      feedback: params.feedback,
      resolved: false,
      tags: params.tags || [],
    };

    db.records.push(record);

    // 限制最大记录数
    if (db.records.length > MAX_RECORDS) {
      db.records = db.records.slice(-MAX_RECORDS);
    }

    await this.saveDatabase();
    console.log(`[MistakeTracker] 记录错误: ${errorType} - ${params.description.slice(0, 50)}`);

    return record;
  }

  /**
   * 自动归类错误类型
   */
  classifyError(description: string): ErrorType {
    const lowerDesc = description.toLowerCase();

    for (const [errorType, keywords] of Object.entries(ERROR_KEYWORD_MAP)) {
      if (errorType === 'unknown') continue;
      for (const keyword of keywords) {
        if (lowerDesc.includes(keyword.toLowerCase())) {
          return errorType as ErrorType;
        }
      }
    }

    return 'unknown';
  }

  /**
   * 标记错误为已解决
   */
  async resolveMistake(mistakeId: string, feedback?: string): Promise<boolean> {
    const db = await this.loadDatabase();
    const record = db.records.find(r => r.id === mistakeId);

    if (!record) {
      console.warn(`[MistakeTracker] 未找到错误记录: ${mistakeId}`);
      return false;
    }

    record.resolved = true;
    if (feedback) {
      record.feedback = feedback;
    }

    await this.saveDatabase();
    return true;
  }

  /**
   * 获取错误统计
   */
  async getStats(): Promise<{
    total: number;
    unresolved: number;
    byType: Record<ErrorType, number>;
    bySeverity: Record<ErrorSeverity, number>;
  }> {
    const db = await this.loadDatabase();

    const stats = {
      total: db.records.length,
      unresolved: db.records.filter(r => !r.resolved).length,
      byType: {} as Record<ErrorType, number>,
      bySeverity: {} as Record<ErrorSeverity, number>,
    };

    for (const record of db.records) {
      stats.byType[record.errorType] = (stats.byType[record.errorType] || 0) + 1;
      stats.bySeverity[record.severity] = (stats.bySeverity[record.severity] || 0) + 1;
    }

    return stats;
  }

  /**
   * 获取最近的错误记录
   */
  async getRecentMistakes(limit = 10): Promise<MistakeRecord[]> {
    const db = await this.loadDatabase();
    return db.records.slice(-limit).reverse();
  }

  /**
   * 获取特定类型的错误记录
   */
  async getMistakesByType(errorType: ErrorType, limit = 50): Promise<MistakeRecord[]> {
    const db = await this.loadDatabase();
    return db.records
      .filter(r => r.errorType === errorType)
      .slice(-limit)
      .reverse();
  }

  /**
   * 获取特定任务的错误记录
   */
  async getMistakesByTask(taskId: string): Promise<MistakeRecord[]> {
    const db = await this.loadDatabase();
    return db.records.filter(r => r.taskId === taskId);
  }

  /**
   * 获取未解决的错误
   */
  async getUnresolvedMistakes(): Promise<MistakeRecord[]> {
    const db = await this.loadDatabase();
    return db.records.filter(r => !r.resolved);
  }

  /**
   * 清除已解决的旧记录
   */
  async cleanupResolved(daysOld = 30): Promise<number> {
    const db = await this.loadDatabase();
    const cutoff = Date.now() - daysOld * 24 * 60 * 60 * 1000;

    const originalCount = db.records.length;
    db.records = db.records.filter(
      r => !r.resolved || r.timestamp > cutoff
    );

    const removed = originalCount - db.records.length;
    if (removed > 0) {
      await this.saveDatabase();
      console.log(`[MistakeTracker] 清理了 ${removed} 条已解决的旧记录`);
    }

    return removed;
  }

  /**
   * 导出错误模式（供规则引擎使用）
   */
  async exportPatterns(): Promise<Array<{
    errorType: ErrorType;
    commonPattern: string;
    frequency: number;
    recentExamples: string[];
  }>> {
    const db = await this.loadDatabase();

    const patterns: Record<string, {
      errorType: ErrorType;
      pattern: string;
      count: number;
      examples: string[];
    }> = {};

    for (const record of db.records) {
      // 提取简短描述作为模式
      const shortDesc = record.description.slice(0, 50);

      const key = `${record.errorType}:${shortDesc}`;
      if (!patterns[key]) {
        patterns[key] = {
          errorType: record.errorType,
          pattern: shortDesc,
          count: 0,
          examples: [],
        };
      }
      patterns[key].count++;
      if (patterns[key].examples.length < 3) {
        patterns[key].examples.push(record.description);
      }
    }

    return Object.values(patterns)
      .sort((a, b) => b.count - a.count)
      .slice(0, 20)
      .map(p => ({
        errorType: p.errorType,
        commonPattern: p.pattern,
        frequency: p.count,
        recentExamples: p.examples,
      }));
  }
}

/** 导出单例 */
export const mistakeTracker = new MistakeTracker();
