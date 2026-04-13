/**
 * 字幕拆解可视化器 (Subtitle Visualizer)
 * 将字幕的完整参数格式化为易读的树形结构
 */

import { SubtitleClassification, SubtitleType } from './subtitle_classifier';

/** 字幕样式参数 */
export interface SubtitleStyle {
  fontName: string;
  fontSize: number;
  color: string;        // RGB/HEX 格式
  position: {
    x: number;
    y: number;
  };
  strokeWidth: number;
  strokeColor: string;
  animation: SubtitleAnimation;
}

/** 字幕动画类型 */
export type SubtitleAnimation =
  | 'none'
  | 'fade_in'
  | 'fade_out'
  | 'typewriter'
  | 'slide_up'
  | 'slide_down'
  | 'scale'
  | 'bounce';

/** 单条字幕的完整数据 */
export interface SubtitleItem {
  id: string;
  classification: SubtitleClassification;
  timeline: {
    start: number;  // 秒
    end: number;    // 秒
  };
  trackName: string;
  style: SubtitleStyle;
}

/** 字幕段（用于时间轴展示）*/
export interface SubtitleSegment {
  id: string;
  text: string;
  type: SubtitleType;
  start: number;
  end: number;
  duration: number;
}

/** 字幕轨道 */
export interface SubtitleTrack {
  name: string;
  items: SubtitleItem[];
  totalDuration: number;
}

/** 字幕分析报告 */
export interface SubtitleAnalysisReport {
  totalCount: number;
  tracks: SubtitleTrack[];
  summary: {
    contentCount: number;
    titleCount: number;
    commentCount: number;
    totalDuration: number;
    avgDuration: number;
  };
}

/** 颜色格式转换工具 */
export function formatColor(color: string): string {
  // 如果是 rgb() 格式，转换为 HEX
  if (color.startsWith('rgb')) {
    const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (match) {
      const r = parseInt(match[1]).toString(16).padStart(2, '0');
      const g = parseInt(match[2]).toString(16).padStart(2, '0');
      const b = parseInt(match[3]).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`.toUpperCase();
    }
  }
  return color.toUpperCase();
}

/** 时间格式化为 mm:ss.ms */
export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 100);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
}

/** 时间范围格式化 */
export function formatTimeRange(start: number, end: number): string {
  return `${formatTime(start)} → ${formatTime(end)}`;
}

/** 获取类型标签颜色 */
export function getTypeColor(type: SubtitleType): string {
  switch (type) {
    case 'title':
      return 'text-amber-400';
    case 'comment':
      return 'text-purple-400';
    case 'content':
    default:
      return 'text-cyan-400';
  }
}

/** 获取类型标签背景色 */
export function getTypeBgColor(type: SubtitleType): string {
  switch (type) {
    case 'title':
      return 'bg-amber-500/10 border-amber-500/30';
    case 'comment':
      return 'bg-purple-500/10 border-purple-500/30';
    case 'content':
    default:
      return 'bg-cyan-500/10 border-cyan-500/30';
  }
}

/** 获取动画类型标签 */
export function getAnimationLabel(animation: SubtitleAnimation): string {
  const labels: Record<SubtitleAnimation, string> = {
    none: '无动画',
    fade_in: '淡入',
    fade_out: '淡出',
    typewriter: '打字机',
    slide_up: '上滑',
    slide_down: '下滑',
    scale: '缩放',
    bounce: '弹跳',
  };
  return labels[animation] || animation;
}

/**
 * 将字幕项格式化为树形结构字符串
 */
export function formatSubtitleAsTree(item: SubtitleItem): string {
  const lines: string[] = [];
  const indent = '  ';

  lines.push(`📝 字幕: "${item.classification.text}"`);
  lines.push(`${indent}├─ 类型: ${getTypeLabel(item.classification.type)}`);
  lines.push(`${indent}├─ 时间轴: ${formatTimeRange(item.timeline.start, item.timeline.end)}`);
  lines.push(`${indent}├─ 轨道: ${item.trackName}`);
  lines.push(`${indent}├─ 样式:`);
  lines.push(`${indent}│   ├─ 字体: ${item.style.fontName}`);
  lines.push(`${indent}│   ├─ 字号: ${item.style.fontSize}px`);
  lines.push(`${indent}│   ├─ 颜色: ${formatColor(item.style.color)}`);
  lines.push(`${indent}│   ├─ 位置: (${item.style.position.x}, ${item.style.position.y})`);
  lines.push(`${indent}│   ├─ 描边: ${item.style.strokeWidth}px ${formatColor(item.style.strokeColor)}`);
  lines.push(`${indent}│   └─ 动画: ${getAnimationLabel(item.style.animation)}`);
  lines.push(`${indent}└─ 置信度: ${(item.classification.confidence * 100).toFixed(0)}%`);

  if (item.classification.reason) {
    lines.push(`    分类理由: ${item.classification.reason}`);
  }

  return lines.join('\n');
}

/** 获取类型中文标签 */
export function getTypeLabel(type: SubtitleType): string {
  const labels: Record<SubtitleType, string> = {
    title: '标题',
    comment: '注释',
    content: '正文',
  };
  return labels[type] || type;
}

/**
 * 生成字幕分析摘要
 */
export function generateSubtitleSummary(report: SubtitleAnalysisReport): string {
  const { summary, totalCount } = report;
  const lines: string[] = [];

  lines.push('📊 字幕分析报告');
  lines.push('─'.repeat(40));
  lines.push(`总计: ${totalCount} 条`);
  lines.push(`  ├─ 正文: ${summary.contentCount} 条`);
  lines.push(`  ├─ 标题: ${summary.titleCount} 条`);
  lines.push(`  └─ 注释: ${summary.commentCount} 条`);
  lines.push('─'.repeat(40));
  lines.push(`总时长: ${formatTime(summary.totalDuration)}`);
  lines.push(`平均时长: ${summary.avgDuration.toFixed(2)}s`);
  lines.push(`轨道数: ${report.tracks.length}`);

  return lines.join('\n');
}

/**
 * 创建默认字幕样式
 */
export function createDefaultStyle(type: SubtitleType): SubtitleStyle {
  const baseStyle: SubtitleStyle = {
    fontName: '思源黑体',
    fontSize: 36,
    color: '#FFFFFF',
    position: { x: 0, y: 0 },
    strokeWidth: 0,
    strokeColor: '#000000',
    animation: 'none',
  };

  switch (type) {
    case 'title':
      return {
        ...baseStyle,
        fontName: '思源黑体 Bold',
        fontSize: 54,
        color: '#FFD700',
        strokeWidth: 2,
        strokeColor: '#000000',
        animation: 'fade_in',
      };
    case 'comment':
      return {
        ...baseStyle,
        fontName: '活泼可爱字体',
        fontSize: 28,
        color: '#FF69B4',
        strokeWidth: 1,
        strokeColor: '#FFFFFF',
        animation: 'slide_up',
      };
    case 'content':
    default:
      return {
        ...baseStyle,
        fontSize: 36,
        color: '#FFFFFF',
        animation: 'fade_in',
      };
  }
}

/**
 * 批量创建字幕项
 */
export function createSubtitleItems(
  classifications: SubtitleClassification[],
  timeline: Array<{ start: number; end: number }>,
  trackName: string = '默认轨道'
): SubtitleItem[] {
  return classifications.map((cls, idx) => ({
    id: `subtitle_${idx}_${Date.now()}`,
    classification: cls,
    timeline: timeline[idx] || { start: idx * 3, end: idx * 3 + 3 },
    trackName,
    style: createDefaultStyle(cls.type),
  }));
}
