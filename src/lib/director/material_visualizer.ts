/**
 * 贴纸/音效匹配可视化器 (Material Visualizer)
 * 展示匹配结果、语义理由、匹配度分数和时机位置
 */

import {
  StickerMeta,
  StickerRecommendation,
  StickerRecommendResult,
  StickerCategory,
} from './sticker_recommender';

// Re-export for external use
export type { StickerRecommendation } from './sticker_recommender';

/** 音效匹配结果 */
export interface SoundEffectMatch {
  id: string;
  name: string;
  category: 'bgm' | 'sfx' | 'voiceover' | 'transition';
  filePath?: string;
  duration: number;
  matchScore: number;
  reason: string;
  timestamp?: number;
}

/** 素材匹配结果 */
export interface MaterialMatchResult {
  stickers: StickerRecommendation[];
  soundEffects: SoundEffectMatch[];
  totalScore: number;
}

/** 匹配度等级 */
export type MatchLevel = 'perfect' | 'high' | 'medium' | 'low';

/** 贴纸类别中文映射 */
export const STICKER_CATEGORY_LABELS: Record<StickerCategory, string> = {
  emotion: '情感表达',
  callout: '标注强调',
  transition: '转场过渡',
  decorative: '装饰性',
  text: '文字标签',
  meme: '梗/弹幕',
};

/** 音效类别中文映射 */
export const SOUND_CATEGORY_LABELS: Record<SoundEffectMatch['category'], string> = {
  bgm: '背景音乐',
  sfx: '音效',
  voiceover: '旁白',
  transition: '转场音效',
};

/**
 * 根据匹配分数获取等级
 */
export function getMatchLevel(score: number): MatchLevel {
  if (score >= 0.9) return 'perfect';
  if (score >= 0.7) return 'high';
  if (score >= 0.4) return 'medium';
  return 'low';
}

/**
 * 获取匹配等级颜色
 */
export function getMatchLevelColor(level: MatchLevel): string {
  switch (level) {
    case 'perfect':
      return 'text-emerald-400';
    case 'high':
      return 'text-cyan-400';
    case 'medium':
      return 'text-amber-400';
    case 'low':
      return 'text-zinc-500';
  }
}

/**
 * 获取匹配等级背景色
 */
export function getMatchLevelBgColor(level: MatchLevel): string {
  switch (level) {
    case 'perfect':
      return 'bg-emerald-500/10 border-emerald-500/30';
    case 'high':
      return 'bg-cyan-500/10 border-cyan-500/30';
    case 'medium':
      return 'bg-amber-500/10 border-amber-500/30';
    case 'low':
      return 'bg-zinc-500/10 border-zinc-500/30';
  }
}

/**
 * 格式化匹配分数为百分比
 */
export function formatMatchScore(score: number): string {
  return `${(score * 100).toFixed(0)}%`;
}

/**
 * 格式化时间戳为 mm:ss
 */
export function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * 格式化时长
 */
export function formatDuration(seconds: number): string {
  if (seconds < 1) {
    return `${(seconds * 1000).toFixed(0)}ms`;
  }
  return `${seconds.toFixed(1)}s`;
}

/**
 * 将贴纸推荐格式化为树形结构
 */
export function formatStickerAsTree(rec: StickerRecommendation): string {
  const lines: string[] = [];
  const indent = '  ';
  const level = getMatchLevel(rec.score);
  const levelLabel = {
    perfect: '⭐ 完美匹配',
    high: '✓ 高度匹配',
    medium: '○ 中度匹配',
    low: '△ 低度匹配',
  }[level];

  lines.push(`🎨 ${rec.sticker.name} (${rec.sticker.id})`);
  lines.push(`${indent}├─ 类别: ${STICKER_CATEGORY_LABELS[rec.sticker.category]}`);
  lines.push(`${indent}├─ 匹配度: ${formatMatchScore(rec.score)} ${levelLabel}`);
  lines.push(`${indent}├─ 推荐理由: ${rec.reason}`);
  lines.push(`${indent}├─ 语义标签: ${rec.sticker.tags.join(', ')}`);
  lines.push(`${indent}└─ 时机位置: ${rec.timestamp !== undefined ? formatTimestamp(rec.timestamp) : '未指定'}`);

  if (rec.duration !== undefined) {
    lines.push(`    建议时长: ${formatDuration(rec.duration)}`);
  }

  if (rec.sticker.intensity) {
    lines.push(`    视觉强度: ${rec.sticker.intensity}`);
  }

  return lines.join('\n');
}

/**
 * 将音效匹配格式化为树形结构
 */
export function formatSoundEffectAsTree(match: SoundEffectMatch): string {
  const lines: string[] = [];
  const indent = '  ';
  const level = getMatchLevel(match.matchScore);

  lines.push(`🔊 ${match.name}`);
  lines.push(`${indent}├─ 类别: ${SOUND_CATEGORY_LABELS[match.category]}`);
  lines.push(`${indent}├─ 匹配度: ${formatMatchScore(match.matchScore)}`);
  lines.push(`${indent}├─ 推荐理由: ${match.reason}`);
  lines.push(`${indent}├─ 时长: ${formatDuration(match.duration)}`);

  if (match.timestamp !== undefined) {
    lines.push(`${indent}└─ 出现时间: ${formatTimestamp(match.timestamp)}`);
  } else {
    lines.push(`${indent}└─ 出现时间: 未指定`);
  }

  return lines.join('\n');
}

/**
 * 生成贴纸推荐摘要
 */
export function generateStickerSummary(result: StickerRecommendResult): string {
  const lines: string[] = [];

  lines.push('🎨 贴纸推荐报告');
  lines.push('─'.repeat(40));
  lines.push(`推荐总数: ${result.totalCount}`);

  const categoryParts: string[] = [];
  for (const [cat, count] of Object.entries(result.byCategory)) {
    if (count && count > 0) {
      categoryParts.push(`${STICKER_CATEGORY_LABELS[cat as StickerCategory]}: ${count}`);
    }
  }
  if (categoryParts.length > 0) {
    lines.push(`分类统计: ${categoryParts.join(', ')}`);
  }

  return lines.join('\n');
}

/**
 * 生成完整素材匹配报告
 */
export function generateMaterialMatchReport(result: MaterialMatchResult): string {
  const lines: string[] = [];

  lines.push('📦 素材匹配报告');
  lines.push('═'.repeat(40));

  // 贴纸部分
  if (result.stickers.length > 0) {
    lines.push('\n🎨 贴纸推荐:');
    lines.push('─'.repeat(40));
    result.stickers.forEach((rec, idx) => {
      lines.push(`\n${idx + 1}. ${formatStickerAsTree(rec)}`);
    });
  }

  // 音效部分
  if (result.soundEffects.length > 0) {
    lines.push('\n🔊 音效推荐:');
    lines.push('─'.repeat(40));
    result.soundEffects.forEach((sfx, idx) => {
      lines.push(`\n${idx + 1}. ${formatSoundEffectAsTree(sfx)}`);
    });
  }

  // 综合评分
  lines.push('\n' + '═'.repeat(40));
  lines.push(`📊 综合匹配度: ${formatMatchScore(result.totalScore)}`);

  return lines.join('\n');
}

/**
 * 创建模拟音效匹配
 */
export function createMockSoundEffectMatches(text: string): SoundEffectMatch[] {
  const matches: SoundEffectMatch[] = [];

  // 基于关键词检测音效
  if (text.includes('高潮') || text.includes('燃') || text.includes('激动')) {
    matches.push({
      id: 'sfx_epic_01',
      name: '史诗背景音乐',
      category: 'bgm',
      duration: 30,
      matchScore: 0.85,
      reason: '检测到情感高潮关键词，匹配史诗BGM',
      timestamp: 0,
    });
  }

  if (text.includes('搞笑') || text.includes('笑')) {
    matches.push({
      id: 'sfx_laugh_01',
      name: '笑声音效',
      category: 'sfx',
      duration: 2,
      matchScore: 0.9,
      reason: '检测到幽默内容，匹配笑声音效',
      timestamp: 5,
    });
  }

  if (text.includes('转场') || text.includes('过渡') || text.includes('接下来')) {
    matches.push({
      id: 'sfx_transition_01',
      name: '转场音效',
      category: 'transition',
      duration: 1,
      matchScore: 0.75,
      reason: '检测到转场提示，匹配过渡音效',
      timestamp: 10,
    });
  }

  return matches;
}

/**
 * 计算综合匹配分数
 */
export function calculateTotalScore(
  stickerResult: StickerRecommendResult,
  soundMatches: SoundEffectMatch[]
): number {
  if (stickerResult.totalCount === 0 && soundMatches.length === 0) {
    return 0;
  }

  let totalScore = 0;
  let totalWeight = 0;

  // 贴纸权重
  stickerResult.recommendations.forEach(rec => {
    totalScore += rec.score * 0.6;
    totalWeight += 0.6;
  });

  // 音效权重
  soundMatches.forEach(sfx => {
    totalScore += sfx.matchScore * 0.4;
    totalWeight += 0.4;
  });

  return totalWeight > 0 ? totalScore / totalWeight : 0;
}
