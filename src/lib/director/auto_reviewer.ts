/**
 * AI 自审引擎 (Auto Reviewer)
 * 对视频剪辑结果进行自动化质量审查
 *
 * 审查维度：
 * - 字幕完整性（无漏字、错字、时间轴对齐）
 * - 样式一致性（字体、颜色、位置符合模板）
 * - 贴纸覆盖率（语义匹配点是否都有贴纸）
 * - 音效完整性（该有音效的地方是否有）
 * - 时长合理性（是否符合预期）
 */

import { QualityIssue, QualityReport } from './types';

export interface ReviewTarget {
  /** 视频文件路径 */
  videoPath?: string;
  /** 剪映草稿目录路径 */
  draftPath: string;
  /** 字幕数据 */
  subtitles?: SubtitleSegment[];
  /** 贴纸数据 */
  stickers?: StickerSegment[];
  /** 音效数据 */
  audioEffects?: AudioEffectSegment[];
  /** 模板配置 */
  template?: TemplateConfig;
  /** 视频分析结果 */
  analysis?: VideoAnalysisResult;
  /** 预期时长（秒） */
  expectedDuration?: number;
}

export interface SubtitleSegment {
  id: string;
  text: string;
  startTime: number;  // 秒
  endTime: number;    // 秒
  speaker?: string;
}

export interface StickerSegment {
  id: string;
  stickerId: string;
  name: string;
  startTime: number;
  endTime: number;
  position?: { x: number; y: number };
}

export interface AudioEffectSegment {
  id: string;
  type: 'bgm' | 'sfx' | 'voice';
  name?: string;
  startTime: number;
  endTime: number;
  volume?: number;
}

export interface TemplateConfig {
  subtitleStyle?: {
    fontSize?: number;
    colorRgb?: [number, number, number];
    positionY?: number;
    strokeEnabled?: boolean;
    strokeColor?: [number, number, number];
  };
  titleStyle?: {
    fontSize?: number;
    colorRgb?: [number, number, number];
    positionY?: number;
  };
  editing?: {
    transitionType?: string;
    silenceThresholdDb?: number;
  };
}

export interface VideoAnalysisResult {
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  speechRate?: number;
  silenceRatio?: number;
  sceneChanges?: number;
}

export interface ReviewResult {
  /** 综合评分 0-100 */
  score: number;
  /** 是否通过 */
  passed: boolean;
  /** 各维度评分 */
  dimensionScores: {
    subtitle: number;   // 字幕完整性
    style: number;      // 样式一致性
    sticker: number;    // 贴纸覆盖率
    audio: number;      // 音效完整性
    duration: number;   // 时长合理性
  };
  /** 问题列表 */
  issues: QualityIssue[];
  /** 改进建议 */
  suggestions: ReviewSuggestion[];
  /** 审查元数据 */
  metadata: {
    reviewedAt: Date;
    targetDuration?: number;
    actualDuration?: number;
  };
}

export interface ReviewSuggestion {
  type: 'subtitle' | 'style' | 'sticker' | 'audio' | 'duration';
  priority: 'high' | 'medium' | 'low';
  message: string;
  location?: string;
  autoFixable?: boolean;
}

// ===== 字幕审查规则 =====

const SUBTITLE_MIN_DURATION = 0.5;    // 最小字幕持续时间（秒）
const SUBTITLE_MAX_DURATION = 10;    // 最大字幕持续时间（秒）
const SUBTITLE_GAP_MAX = 0.5;        // 字幕间最大间隔（秒）
const SUBTITLE_OVERLAP_PENALTY = 0.3; // 字幕重叠惩罚系数

/** 字幕关键词缺失检测 */
const IMPORTANT_KEYWORDS = [
  '第一', '第二', '第三', '首先', '其次', '然后', '最后',
  '重要', '关键', '核心', '注意', '重点', '强调',
  '为什么', '怎么', '如何', '什么', '是不是',
];

/** 审查字幕完整性 */
function reviewSubtitles(
  subtitles: SubtitleSegment[],
  template?: TemplateConfig,
  expectedDuration?: number
): { score: number; issues: QualityIssue[]; suggestions: ReviewSuggestion[] } {
  const issues: QualityIssue[] = [];
  const suggestions: ReviewSuggestion[] = [];
  let score = 100;

  if (!subtitles || subtitles.length === 0) {
    issues.push({
      severity: 'error',
      type: 'subtitle_missing',
      message: '完全没有字幕数据',
    });
    suggestions.push({
      type: 'subtitle',
      priority: 'high',
      message: '建议添加字幕以提升观看体验和 SEO 效果',
      autoFixable: false,
    });
    return { score: 0, issues, suggestions };
  }

  // 1. 检查字幕时长异常
  for (const sub of subtitles) {
    const duration = sub.endTime - sub.startTime;

    if (duration < SUBTITLE_MIN_DURATION) {
      issues.push({
        severity: 'warning',
        type: 'subtitle_too_short',
        message: `字幕时长过短 (${duration.toFixed(1)}s): "${sub.text.slice(0, 20)}"`,
        location: `t=${sub.startTime.toFixed(1)}s`,
      });
      score -= 5;
    }

    if (duration > SUBTITLE_MAX_DURATION) {
      issues.push({
        severity: 'warning',
        type: 'subtitle_too_long',
        message: `字幕时长过长 (${duration.toFixed(1)}s): "${sub.text.slice(0, 20)}"`,
        location: `t=${sub.startTime.toFixed(1)}s`,
      });
      score -= 3;
    }
  }

  // 2. 检查字幕间隔（时间轴对齐）
  for (let i = 1; i < subtitles.length; i++) {
    const prev = subtitles[i - 1];
    const curr = subtitles[i];
    const gap = curr.startTime - prev.endTime;

    if (gap < 0) {
      issues.push({
        severity: 'error',
        type: 'subtitle_overlap',
        message: `字幕时间重叠: "${prev.text.slice(0, 15)}" 和 "${curr.text.slice(0, 15)}"`,
        location: `t=${prev.startTime.toFixed(1)}s`,
      });
      score -= 10;
    } else if (gap > SUBTITLE_GAP_MAX) {
      issues.push({
        severity: 'warning',
        type: 'subtitle_gap',
        message: `字幕间隔过大 (${gap.toFixed(1)}s): "${prev.text.slice(0, 15)}" 结束后 ${gap.toFixed(1)}s 才有下一句`,
        location: `t=${prev.endTime.toFixed(1)}s`,
      });
      score -= 2;
    }
  }

  // 3. 检查字幕密度（时长合理性）
  if (expectedDuration && subtitles.length > 0) {
    const totalSubDuration = subtitles.reduce((sum, s) => sum + (s.endTime - s.startTime), 0);
    const coverage = totalSubDuration / expectedDuration;

    if (coverage < 0.3) {
      issues.push({
        severity: 'warning',
        type: 'subtitle_sparse',
        message: `字幕覆盖率过低 (${(coverage * 100).toFixed(0)}%)，可能漏掉了部分内容`,
      });
      score -= 10;
    } else if (coverage > 0.9) {
      issues.push({
        severity: 'warning',
        type: 'subtitle_dense',
        message: `字幕过于密集 (${Math.round(coverage * 100)}%)，可能影响观看`,
      });
      score -= 5;
    }
  }

  // 4. 检查重要关键词缺失（启发式）
  const allText = subtitles.map(s => s.text).join('');
  for (const keyword of IMPORTANT_KEYWORDS) {
    if (allText.includes(keyword)) {
      // 关键词存在，验证是否有对应字幕段覆盖
      const hasCoverage = subtitles.some(
        s => s.text.includes(keyword) && (s.endTime - s.startTime) >= 1
      );
      if (!hasCoverage) {
        suggestions.push({
          type: 'subtitle',
          priority: 'low',
          message: `关键词 "${keyword}" 可能被截断或遗漏`,
          autoFixable: false,
        });
      }
    }
  }

  // 5. 检查空字幕
  const emptyCount = subtitles.filter(s => !s.text || s.text.trim().length === 0).length;
  if (emptyCount > 0) {
    issues.push({
      severity: 'error',
      type: 'subtitle_empty',
      message: `发现 ${emptyCount} 条空字幕`,
    });
    score -= 15;
  }

  // 6. 检查字幕样式合规（如果提供了模板）
  if (template?.subtitleStyle) {
    // 样式检查占低权重，因为样式问题通常肉眼可见
    suggestions.push({
      type: 'style',
      priority: 'low',
      message: '建议人工核对字幕样式是否符合模板要求',
      autoFixable: false,
    });
  }

  score = Math.max(0, Math.min(100, score));
  return { score, issues, suggestions };
}

// ===== 样式审查规则 =====

/** 审查样式一致性 */
function reviewStyle(
  stickers: StickerSegment[],
  template?: TemplateConfig
): { score: number; issues: QualityIssue[]; suggestions: ReviewSuggestion[] } {
  const issues: QualityIssue[] = [];
  const suggestions: ReviewSuggestion[] = [];
  let score = 100;

  // 样式一致性主要依赖人工检查，这里做启发式检查

  // 1. 检查贴纸位置是否合理（简单边界检测）
  for (const sticker of stickers) {
    if (sticker.position) {
      const { x, y } = sticker.position;
      if (x < 0 || x > 1 || y < 0 || y > 1) {
        issues.push({
          severity: 'warning',
          type: 'sticker_position_invalid',
          message: `贴纸位置超出画面范围: ${sticker.name}`,
          location: `(${x.toFixed(2)}, ${y.toFixed(2)})`,
        });
        score -= 5;
      }
    }
  }

  // 2. 检查标题样式（如果有模板）
  if (template?.titleStyle) {
    suggestions.push({
      type: 'style',
      priority: 'medium',
      message: '建议人工核对标题字幕的字体、颜色、位置是否符合模板',
      autoFixable: false,
    });
  }

  // 3. 检查转场效果（如果有多个场景切换）
  if (template?.editing?.transitionType) {
    suggestions.push({
      type: 'style',
      priority: 'low',
      message: `模板指定转场效果为 "${template.editing.transitionType}"，请确认实际应用效果`,
      autoFixable: false,
    });
  }

  score = Math.max(0, Math.min(100, score));
  return { score, issues, suggestions };
}

// ===== 贴纸审查规则 =====

const STICKER_COVERAGE_MIN = 0.1; // 最低贴纸覆盖率（贴纸时长/视频时长）

/** 审查贴纸覆盖率 */
function reviewStickers(
  stickers: StickerSegment[],
  analysis?: VideoAnalysisResult
): { score: number; issues: QualityIssue[]; suggestions: ReviewSuggestion[] } {
  const issues: QualityIssue[] = [];
  const suggestions: ReviewSuggestion[] = [];
  let score = 100;

  if (!stickers || stickers.length === 0) {
    suggestions.push({
      type: 'sticker',
      priority: 'medium',
      message: '未检测到任何贴纸，建议在关键节点添加贴纸增强视觉效果',
      autoFixable: false,
    });
    return { score: 70, issues, suggestions }; // 0 贴纸给 70 分（可接受）
  }

  // 1. 检查贴纸时长
  const totalStickerDuration = stickers.reduce(
    (sum, s) => sum + (s.endTime - s.startTime),
    0
  );

  if (analysis?.duration) {
    const coverage = totalStickerDuration / analysis.duration;

    if (coverage < STICKER_COVERAGE_MIN) {
      issues.push({
        severity: 'warning',
        type: 'sticker_sparse',
        message: `贴纸覆盖率过低 (${(coverage * 100).toFixed(1)}%)，建议增加贴纸使用`,
      });
      score -= 10;
    }

    // 检查是否有长时间无贴纸的空白区
    const stickerTimeRanges = stickers
      .map(s => ({ start: s.startTime, end: s.endTime }))
      .sort((a, b) => a.start - b.start);

    let lastEnd = 0;
    for (const range of stickerTimeRanges) {
      const gap = range.start - lastEnd;
      if (gap > 30 && analysis.duration > 60) {
        // 超过 30 秒的空白区
        suggestions.push({
          type: 'sticker',
          priority: 'low',
          message: `在 ${lastEnd.toFixed(0)}s-${range.start.toFixed(0)}s 区间（${gap.toFixed(0)}s）无贴纸覆盖，建议补充`,
          location: `t=${lastEnd.toFixed(0)}s`,
        });
      }
      lastEnd = Math.max(lastEnd, range.end);
    }
  }

  // 2. 检查贴纸重叠
  for (let i = 1; i < stickers.length; i++) {
    const prev = stickers[i - 1];
    const curr = stickers[i];

    const overlap = Math.min(prev.endTime, curr.endTime) - Math.max(prev.startTime, curr.startTime);
    if (overlap > 0.5) {
      issues.push({
        severity: 'warning',
        type: 'sticker_overlap',
        message: `贴纸时间重叠: "${prev.name}" 和 "${curr.name}" 重叠 ${overlap.toFixed(1)}s`,
        location: `t=${Math.max(prev.startTime, curr.startTime).toFixed(1)}s`,
      });
      score -= 3;
    }
  }

  // 3. 检查贴纸持续时间是否合理
  for (const sticker of stickers) {
    const duration = sticker.endTime - sticker.startTime;
    if (duration > 10) {
      suggestions.push({
        type: 'sticker',
        priority: 'low',
        message: `贴纸 "${sticker.name}" 持续时间较长 (${duration.toFixed(1)}s)，建议检查是否需要缩短`,
        location: `t=${sticker.startTime.toFixed(1)}s`,
      });
    }
  }

  score = Math.max(0, Math.min(100, score));
  return { score, issues, suggestions };
}

// ===== 音效审查规则 =====

const AUDIO_MIN_VOLUME = 0.05;
const AUDIO_MAX_VOLUME = 1.0;
const BGM_VOLUME_DEFAULT = 0.15;

/** 审查音效完整性 */
function reviewAudio(
  audioEffects: AudioEffectSegment[],
  analysis?: VideoAnalysisResult
): { score: number; issues: QualityIssue[]; suggestions: ReviewSuggestion[] } {
  const issues: QualityIssue[] = [];
  const suggestions: ReviewSuggestion[] = [];
  let score = 100;

  // 1. 检查是否有背景音乐
  const bgmTracks = audioEffects.filter(a => a.type === 'bgm');

  if (bgmTracks.length === 0 && analysis?.hasAudio) {
    suggestions.push({
      type: 'audio',
      priority: 'medium',
      message: '未检测到背景音乐，建议添加 BGM 提升观看体验',
      autoFixable: false,
    });
    score -= 10;
  }

  // 2. 检查 BGM 音量
  for (const bgm of bgmTracks) {
    if (bgm.volume !== undefined) {
      if (bgm.volume < AUDIO_MIN_VOLUME) {
        issues.push({
          severity: 'warning',
          type: 'audio_volume_low',
          message: `背景音乐音量过低 (${(bgm.volume * 100).toFixed(0)}%)`,
          location: `t=${bgm.startTime.toFixed(1)}s`,
        });
        score -= 5;
      } else if (bgm.volume > AUDIO_MAX_VOLUME) {
        issues.push({
          severity: 'warning',
          type: 'audio_volume_high',
          message: `背景音乐音量过高 (${(bgm.volume * 100).toFixed(0)}%)，可能盖过人声`,
          location: `t=${bgm.startTime.toFixed(1)}s`,
        });
        score -= 5;
      }
    } else {
      // 默认音量检查
      suggestions.push({
        type: 'audio',
        priority: 'low',
        message: `BGM "${bgm.name || '未命名'}" 未设置音量，建议调整为 ${(BGM_VOLUME_DEFAULT * 100).toFixed(0)}% 左右`,
        location: `t=${bgm.startTime.toFixed(1)}s`,
      });
    }
  }

  // 3. 检查音效 (SFX)
  const sfxTracks = audioEffects.filter(a => a.type === 'sfx');
  if (sfxTracks.length === 0) {
    suggestions.push({
      type: 'audio',
      priority: 'low',
      message: '未检测到音效，建议在关键节点添加音效增强节奏感',
      autoFixable: false,
    });
  }

  // 4. 检查音频素材完整性
  for (const audio of audioEffects) {
    if (!audio.name || audio.name.trim().length === 0) {
      issues.push({
        severity: 'warning',
        type: 'audio_unnamed',
        message: `音频片段未命名`,
        location: `t=${audio.startTime.toFixed(1)}s`,
      });
      score -= 2;
    }
  }

  score = Math.max(0, Math.min(100, score));
  return { score, issues, suggestions };
}

// ===== 时长审查规则 =====

const DURATION_TOLERANCE_LOW = 0.7;  // 时长下限比例
const DURATION_TOLERANCE_HIGH = 1.3; // 时长上限比例

/** 审查时长合理性 */
function reviewDuration(
  expectedDuration: number | undefined,
  actualDuration: number | undefined
): { score: number; issues: QualityIssue[]; suggestions: ReviewSuggestion[] } {
  const issues: QualityIssue[] = [];
  const suggestions: ReviewSuggestion[] = [];
  let score = 100;

  if (expectedDuration === undefined || actualDuration === undefined) {
    suggestions.push({
      type: 'duration',
      priority: 'low',
      message: '无法进行时长对比（缺少预期或实际时长数据）',
    });
    return { score: 80, issues, suggestions };
  }

  const ratio = actualDuration / expectedDuration;

  if (ratio < DURATION_TOLERANCE_LOW) {
    issues.push({
      severity: 'warning',
      type: 'duration_too_short',
      message: `视频时长过短: 实际 ${actualDuration.toFixed(0)}s / 预期 ${expectedDuration.toFixed(0)}s (${(ratio * 100).toFixed(0)}%)`,
    });
    score -= 15;
  } else if (ratio > DURATION_TOLERANCE_HIGH) {
    issues.push({
      severity: 'warning',
      type: 'duration_too_long',
      message: `视频时长过长: 实际 ${actualDuration.toFixed(0)}s / 预期 ${expectedDuration.toFixed(0)}s (${(ratio * 100).toFixed(0)}%)`,
    });
    score -= 10;
  }

  // 时长过短或过长的建议
  if (score < 100) {
    if (ratio < DURATION_TOLERANCE_LOW) {
      suggestions.push({
        type: 'duration',
        priority: 'high',
        message: `建议补充内容或调整静音检测阈值，确保视频时长在 ${(expectedDuration * DURATION_TOLERANCE_LOW).toFixed(0)}s-${(expectedDuration * DURATION_TOLERANCE_HIGH).toFixed(0)}s 范围内`,
        autoFixable: true,
      });
    } else if (ratio > DURATION_TOLERANCE_HIGH) {
      suggestions.push({
        type: 'duration',
        priority: 'medium',
        message: `建议精剪内容或放宽静音检测阈值，确保视频时长在合理范围内`,
        autoFixable: true,
      });
    }
  }

  score = Math.max(0, Math.min(100, score));
  return { score, issues, suggestions };
}

// ===== 主审查函数 =====

/**
 * 执行完整自审
 */
export function autoReview(target: ReviewTarget): ReviewResult {
  const {
    draftPath,
    subtitles = [],
    stickers = [],
    audioEffects = [],
    template,
    analysis,
    expectedDuration,
  } = target;

  const actualDuration = analysis?.duration;

  // 执行各维度审查
  const subtitleResult = reviewSubtitles(subtitles, template, expectedDuration);
  const styleResult = reviewStyle(stickers, template);
  const stickerResult = reviewStickers(stickers, analysis);
  const audioResult = reviewAudio(audioEffects, analysis);
  const durationResult = reviewDuration(expectedDuration, actualDuration);

  // 合并问题和建议
  const allIssues = [
    ...subtitleResult.issues,
    ...styleResult.issues,
    ...stickerResult.issues,
    ...audioResult.issues,
    ...durationResult.issues,
  ];

  const allSuggestions = [
    ...subtitleResult.suggestions,
    ...styleResult.suggestions,
    ...stickerResult.suggestions,
    ...audioResult.suggestions,
    ...durationResult.suggestions,
  ];

  // 计算综合评分（加权平均）
  const dimensionScores = {
    subtitle: subtitleResult.score,
    style: styleResult.score,
    sticker: stickerResult.score,
    audio: audioResult.score,
    duration: durationResult.score,
  };

  const weights = {
    subtitle: 0.30,  // 字幕权重最高
    style: 0.15,
    sticker: 0.20,
    audio: 0.15,
    duration: 0.20,
  };

  const weightedScore =
    dimensionScores.subtitle * weights.subtitle +
    dimensionScores.style * weights.style +
    dimensionScores.sticker * weights.sticker +
    dimensionScores.audio * weights.audio +
    dimensionScores.duration * weights.duration;

  const finalScore = Math.round(weightedScore);

  // 判断是否通过（60分为及格线，且不能有 error 级别问题）
  const hasErrors = allIssues.some(i => i.severity === 'error');
  const passed = finalScore >= 60 && !hasErrors;

  return {
    score: finalScore,
    passed,
    dimensionScores,
    issues: allIssues,
    suggestions: allSuggestions,
    metadata: {
      reviewedAt: new Date(),
      targetDuration: expectedDuration,
      actualDuration: actualDuration,
    },
  };
}

/**
 * 生成 QualityReport 格式（兼容现有系统）
 */
export function toQualityReport(result: ReviewResult): QualityReport {
  return {
    passed: result.passed,
    score: result.score,
    issues: result.issues,
  };
}
