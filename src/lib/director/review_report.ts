/**
 * 自审报告生成器 (Review Report Generator)
 * 将自审结果转换为结构化报告
 */

import { ReviewResult, ReviewSuggestion } from './auto_reviewer';

export interface ReviewReport {
  /** 报告 ID */
  id: string;
  /** 生成时间 */
  generatedAt: Date;
  /** 审查目标 */
  target: {
    draftPath: string;
    videoPath?: string;
    expectedDuration?: number;
    actualDuration?: number;
  };
  /** 综合评分 */
  overallScore: number;
  /** 是否通过 */
  passed: boolean;
  /** 各维度评分 */
  dimensions: {
    subtitle: DimensionScore;
    style: DimensionScore;
    sticker: DimensionScore;
    audio: DimensionScore;
    duration: DimensionScore;
  };
  /** 问题汇总 */
  issues: IssueSummary[];
  /** 改进建议 */
  suggestions: SuggestionSummary[];
  /** 总结 */
  summary: string;
}

export interface DimensionScore {
  score: number;
  label: string;
  status: 'excellent' | 'good' | 'warning' | 'critical';
  description: string;
}

export interface IssueSummary {
  severity: 'warning' | 'error';
  type: string;
  message: string;
  location?: string;
  dimension: 'subtitle' | 'style' | 'sticker' | 'audio' | 'duration';
  count: number;
}

export interface SuggestionSummary {
  type: 'subtitle' | 'style' | 'sticker' | 'audio' | 'duration';
  priority: 'high' | 'medium' | 'low';
  message: string;
  autoFixable: boolean;
  count: number;
}

// ===== 辅助函数 =====

function getScoreStatus(score: number): 'excellent' | 'good' | 'warning' | 'critical' {
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 60) return 'warning';
  return 'critical';
}

function getDimensionLabel(type: string): string {
  const labels: Record<string, string> = {
    subtitle: '字幕完整性',
    style: '样式一致性',
    sticker: '贴纸覆盖率',
    audio: '音效完整性',
    duration: '时长合理性',
  };
  return labels[type] || type;
}

function getDimensionDescription(type: string, score: number): string {
  const descriptions: Record<string, Record<string, string>> = {
    subtitle: {
      excellent: '字幕完整、时间轴对齐、无错漏',
      good: '字幕基本完整，有少量小问题',
      warning: '字幕存在问题，建议检查',
      critical: '字幕严重缺失或错误',
    },
    style: {
      excellent: '样式完全符合模板要求',
      good: '样式基本符合，有轻微偏差',
      warning: '样式存在明显偏差',
      critical: '样式严重不符合模板',
    },
    sticker: {
      excellent: '贴纸覆盖充分、位置合理',
      good: '贴纸覆盖较好，有少量空白',
      warning: '贴纸覆盖不足或分布不均',
      critical: '贴纸严重缺失',
    },
    audio: {
      excellent: '音效完整、音量合理',
      good: '音效基本完整',
      warning: '音效存在问题，建议调整',
      critical: '音效严重缺失或音量异常',
    },
    duration: {
      excellent: '时长完全符合预期',
      good: '时长基本符合',
      warning: '时长有一定偏差',
      critical: '时长严重偏离预期',
    },
  };

  const dimDescriptions = descriptions[type];
  if (!dimDescriptions) return '未知维度';

  if (score >= 90) return dimDescriptions.excellent;
  if (score >= 75) return dimDescriptions.good;
  if (score >= 60) return dimDescriptions.warning;
  return dimDescriptions.critical;
}

// ===== 报告生成器 =====

/**
 * 生成结构化报告
 */
export function generateReviewReport(result: ReviewResult, options?: {
  draftPath?: string;
  videoPath?: string;
  expectedDuration?: number;
}): ReviewReport {
  const { metadata, dimensionScores, issues, suggestions } = result;

  // 生成报告 ID
  const reportId = `review_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // 构建维度评分
  const dimensions = {
    subtitle: {
      score: dimensionScores.subtitle,
      label: getDimensionLabel('subtitle'),
      status: getScoreStatus(dimensionScores.subtitle),
      description: getDimensionDescription('subtitle', dimensionScores.subtitle),
    },
    style: {
      score: dimensionScores.style,
      label: getDimensionLabel('style'),
      status: getScoreStatus(dimensionScores.style),
      description: getDimensionDescription('style', dimensionScores.style),
    },
    sticker: {
      score: dimensionScores.sticker,
      label: getDimensionLabel('sticker'),
      status: getScoreStatus(dimensionScores.sticker),
      description: getDimensionDescription('sticker', dimensionScores.sticker),
    },
    audio: {
      score: dimensionScores.audio,
      label: getDimensionLabel('audio'),
      status: getScoreStatus(dimensionScores.audio),
      description: getDimensionDescription('audio', dimensionScores.audio),
    },
    duration: {
      score: dimensionScores.duration,
      label: getDimensionLabel('duration'),
      status: getScoreStatus(dimensionScores.duration),
      description: getDimensionDescription('duration', dimensionScores.duration),
    },
  };

  // 汇总问题（按类型和严重性分组）
  const issueMap = new Map<string, IssueSummary>();
  for (const issue of issues) {
    const key = `${issue.severity}_${issue.type}`;
    const existing = issueMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      issueMap.set(key, {
        severity: issue.severity,
        type: issue.type,
        message: issue.message,
        location: issue.location,
        dimension: getIssueDimension(issue.type),
        count: 1,
      });
    }
  }

  // 汇总建议（按类型和优先级分组）
  const suggestionMap = new Map<string, SuggestionSummary>();
  for (const suggestion of suggestions) {
    const key = `${suggestion.priority}_${suggestion.type}`;
    const existing = suggestionMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      suggestionMap.set(key, {
        type: suggestion.type,
        priority: suggestion.priority,
        message: suggestion.message,
        autoFixable: suggestion.autoFixable ?? false,
        count: 1,
      });
    }
  }

  // 生成总结
  const summary = generateSummary(result);

  return {
    id: reportId,
    generatedAt: metadata.reviewedAt,
    target: {
      draftPath: options?.draftPath || 'unknown',
      videoPath: options?.videoPath,
      expectedDuration: options?.expectedDuration || metadata.targetDuration,
      actualDuration: metadata.actualDuration,
    },
    overallScore: result.score,
    passed: result.passed,
    dimensions,
    issues: Array.from(issueMap.values()),
    suggestions: Array.from(suggestionMap.values()),
    summary,
  };
}

/**
 * 根据问题类型判断所属维度
 */
function getIssueDimension(issueType: string): 'subtitle' | 'style' | 'sticker' | 'audio' | 'duration' {
  if (issueType.includes('subtitle') || issueType.includes('caption')) {
    return 'subtitle';
  }
  if (issueType.includes('style') || issueType.includes('template')) {
    return 'style';
  }
  if (issueType.includes('sticker') || issueType.includes('sticker')) {
    return 'sticker';
  }
  if (issueType.includes('audio') || issueType.includes('sound') || issueType.includes('bgm')) {
    return 'audio';
  }
  if (issueType.includes('duration') || issueType.includes('time')) {
    return 'duration';
  }
  return 'subtitle';
}

/**
 * 生成总结文本
 */
function generateSummary(result: ReviewResult): string {
  const { score, passed, dimensionScores, issues, suggestions } = result;

  const errorCount = issues.filter(i => i.severity === 'error').length;
  const warningCount = issues.filter(i => i.severity === 'warning').length;
  const highPrioritySuggestions = suggestions.filter(s => s.priority === 'high').length;

  // 找出最低分维度
  const sortedDimensions = Object.entries(dimensionScores).sort(([, a], [, b]) => a - b);
  const lowestDimension = sortedDimensions[0];
  const lowestDimensionLabel = getDimensionLabel(lowestDimension[0]);

  let summary: string;

  if (passed) {
    if (score >= 90) {
      summary = `整体质量优秀，综合评分 ${score} 分。所有维度均达标，建议可直接发布。`;
    } else if (score >= 75) {
      summary = `整体质量良好，综合评分 ${score} 分。${lowestDimensionLabel} 维度有提升空间，建议针对性优化。`;
    } else {
      summary = `整体质量基本合格，综合评分 ${score} 分。存在 ${warningCount} 个警告，建议优化后发布。`;
    }
  } else {
    if (errorCount > 0) {
      summary = `未通过审查，综合评分 ${score} 分。存在 ${errorCount} 个错误和 ${warningCount} 个警告，主要问题在 ${lowestDimensionLabel} 维度，请优先修复。`;
    } else {
      summary = `未通过审查，综合评分 ${score} 分。存在 ${warningCount} 个警告，建议优化后重新审查。`;
    }
  }

  if (highPrioritySuggestions > 0) {
    summary += ` 有 ${highPrioritySuggestions} 个高优先级建议值得注意。`;
  }

  return summary;
}

// ===== Markdown 报告生成 =====

/**
 * 生成 Markdown 格式报告
 */
export function toMarkdownReport(report: ReviewReport): string {
  const { overallScore, passed, dimensions, issues, suggestions, summary, target, generatedAt } = report;

  const statusBadge = passed ? '✅ 通过' : '❌ 未通过';
  const scoreLevel = overallScore >= 90 ? '优秀' : overallScore >= 75 ? '良好' : overallScore >= 60 ? '合格' : '不合格';

  let md = `# AI 自审报告\n\n`;
  md += `> 生成时间: ${generatedAt.toLocaleString('zh-CN')}\n\n`;

  md += `## 审查概览\n\n`;
  md += `| 项目 | 值 |\n`;
  md += `|---|---|\n`;
  md += `| **综合评分** | ${overallScore}/100 (${scoreLevel}) |\n`;
  md += `| **审查结果** | ${statusBadge} |\n`;
  md += `| **草稿路径** | \`${target.draftPath}\` |\n`;
  if (target.videoPath) {
    md += `| **视频路径** | \`${target.videoPath}\` |\n`;
  }
  if (target.expectedDuration) {
    md += `| **预期时长** | ${target.expectedDuration.toFixed(0)}s |\n`;
  }
  if (target.actualDuration) {
    md += `| **实际时长** | ${target.actualDuration.toFixed(0)}s |\n`;
  }
  md += `\n`;

  md += `## 维度评分\n\n`;
  md += `| 维度 | 评分 | 状态 | 说明 |\n`;
  md += `|---|---|---|---|\n`;
  for (const [, dim] of Object.entries(dimensions)) {
    const statusIcon = dim.status === 'excellent' ? '🟢' : dim.status === 'good' ? '🟡' : dim.status === 'warning' ? '🟠' : '🔴';
    md += `| ${dim.label} | ${dim.score}/100 | ${statusIcon} ${dim.status} | ${dim.description} |\n`;
  }
  md += `\n`;

  if (issues.length > 0) {
    md += `## 问题列表\n\n`;
    for (const issue of issues) {
      const icon = issue.severity === 'error' ? '🔴' : '🟠';
      md += `- ${icon} **[${issue.severity.toUpperCase()}]** ${issue.message}`;
      if (issue.location) {
        md += ` (${issue.location})`;
      }
      if (issue.count > 1) {
        md += ` ×${issue.count}`;
      }
      md += `\n`;
    }
    md += `\n`;
  }

  if (suggestions.length > 0) {
    md += `## 改进建议\n\n`;
    // 按优先级排序
    const sortedSuggestions = [...suggestions].sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

    for (const suggestion of sortedSuggestions) {
      const priorityIcon = suggestion.priority === 'high' ? '🔺' : suggestion.priority === 'medium' ? '🔸' : '🔹';
      const autoFixBadge = suggestion.autoFixable ? ' [可自动修复]' : '';
      md += `- ${priorityIcon} **[${suggestion.priority.toUpperCase()}]** ${suggestion.message}${autoFixBadge}`;
      if (suggestion.count > 1) {
        md += ` (${suggestion.count} 处)`;
      }
      md += `\n`;
    }
    md += `\n`;
  }

  md += `## 总结\n\n`;
  md += `${summary}\n\n`;
  md += `---\n`;
  md += `*本报告由 AI 自审引擎自动生成*\n`;

  return md;
}

// ===== JSON 报告导出 =====

/**
 * 导出为 JSON 格式
 */
export function toJsonReport(report: ReviewReport): string {
  return JSON.stringify(report, null, 2);
}

// ===== 简化版报告（用于 UI 显示）=====

export interface CompactReport {
  score: number;
  passed: boolean;
  issueCount: number;
  errorCount: number;
  warningCount: number;
  topIssues: Array<{
    severity: string;
    message: string;
    location?: string;
  }>;
  summary: string;
}

/**
 * 生成紧凑版报告（用于 UI 快速显示）
 */
export function toCompactReport(result: ReviewResult): CompactReport {
  const errorCount = result.issues.filter(i => i.severity === 'error').length;
  const warningCount = result.issues.filter(i => i.severity === 'warning').length;

  return {
    score: result.score,
    passed: result.passed,
    issueCount: result.issues.length,
    errorCount,
    warningCount,
    topIssues: result.issues.slice(0, 5).map(i => ({
      severity: i.severity,
      message: i.message,
      location: i.location,
    })),
    summary: generateSummary(result),
  };
}
