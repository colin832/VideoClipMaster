/**
 * 模板参数可视化器 (Template Visualizer)
 * 展示完整模板配置和参数对比
 */

/** 模板参数类型 */
export type TemplateParamType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'color'
  | 'position'
  | 'select'
  | 'array';

/** 模板参数定义 */
export interface TemplateParam {
  key: string;
  label: string;
  type: TemplateParamType;
  defaultValue: unknown;
  currentValue: unknown;
  options?: string[];       // for select type
  min?: number;            // for number type
  max?: number;            // for number type
  step?: number;           // for number type
  unit?: string;           // for number type (e.g., 'px', 'ms', '%')
}

/** 模板样式配置 */
export interface TemplateStyle {
  fontName: string;
  fontSize: number;
  textColor: string;
  bgColor?: string;
  strokeWidth: number;
  strokeColor: string;
  shadowEnabled: boolean;
  shadowColor?: string;
  shadowBlur?: number;
}

/** 模板动画配置 */
export interface TemplateAnimation {
  type: 'none' | 'fade' | 'slide' | 'scale' | 'bounce' | 'typewriter';
  duration: number;       // ms
  easing: 'linear' | 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out';
  delay: number;          // ms
}

/** 模板位置配置 */
export interface TemplatePosition {
  x: number | 'center' | 'left' | 'right';
  y: number | 'center' | 'top' | 'bottom';
  anchor: 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}

/** 字幕模板 */
export interface SubtitleTemplate {
  id: string;
  name: string;
  version: string;
  description: string;
  category: 'title' | 'content' | 'comment';
  params: TemplateParam[];
  style: TemplateStyle;
  animation: TemplateAnimation;
  position: TemplatePosition;
  trackName: string;
}

/** 转场模板 */
export interface TransitionTemplate {
  id: string;
  name: string;
  type: 'cut' | 'fade' | 'slide' | 'zoom' | 'flash' | 'dissolve';
  duration: number;
  params: TemplateParam[];
}

/** 滤镜模板 */
export interface FilterTemplate {
  id: string;
  name: string;
  type: string;
  intensity: number;       // 0-100
  params: TemplateParam[];
}

/** 完整模板配置 */
export interface TemplateConfig {
  subtitle: SubtitleTemplate;
  transition?: TransitionTemplate;
  filter?: FilterTemplate;
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    author: string;
    presetId: string;
  };
}

/** 参数对比结果 */
export interface ParamDiff {
  key: string;
  label: string;
  hasChanged: boolean;
  defaultValue: unknown;
  currentValue: unknown;
  diffType: 'added' | 'removed' | 'changed' | 'unchanged';
}

/** 模板对比结果 */
export interface TemplateDiff {
  templateId: string;
  templateName: string;
  paramDiffs: ParamDiff[];
  styleDiff?: ParamDiff[];
  animationDiff?: ParamDiff[];
  summary: {
    totalParams: number;
    changedCount: number;
    addedCount: number;
    removedCount: number;
  };
}

/**
 * 格式化颜色值
 */
export function formatColorValue(color: string): string {
  // 统一转换为 HEX 显示
  if (color.startsWith('#')) {
    return color.toUpperCase();
  }
  if (color.startsWith('rgb')) {
    const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (match) {
      const r = parseInt(match[1]).toString(16).padStart(2, '0');
      const g = parseInt(match[2]).toString(16).padStart(2, '0');
      const b = parseInt(match[3]).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`.toUpperCase();
    }
  }
  return color;
}

/**
 * 格式化位置值
 */
export function formatPosition(pos: TemplatePosition): string {
  const xVal = typeof pos.x === 'number' ? `${pos.x}px` : pos.x;
  const yVal = typeof pos.y === 'number' ? `${pos.y}px` : pos.y;
  return `(${xVal}, ${yVal})`;
}

/**
 * 格式化动画配置
 */
export function formatAnimation(anim: TemplateAnimation): string {
  if (anim.type === 'none') {
    return '无动画';
  }
  return `${getAnimationTypeLabel(anim.type)} | ${anim.duration}ms | ${anim.easing} | 延迟 ${anim.delay}ms`;
}

/** 动画类型中文映射 */
export function getAnimationTypeLabel(type: TemplateAnimation['type']): string {
  const labels: Record<TemplateAnimation['type'], string> = {
    none: '无',
    fade: '淡入淡出',
    slide: '滑动',
    scale: '缩放',
    bounce: '弹跳',
    typewriter: '打字机',
  };
  return labels[type] || type;
}

/**
 * 格式化参数值为可读字符串
 */
export function formatParamValue(param: TemplateParam): string {
  const { type, currentValue, unit, options } = param;

  if (currentValue === undefined || currentValue === null) {
    return '未设置';
  }

  switch (type) {
    case 'string':
      return String(currentValue);

    case 'number':
      const num = Number(currentValue);
      return unit ? `${num}${unit}` : String(num);

    case 'boolean':
      return currentValue ? '是' : '否';

    case 'color':
      return formatColorValue(String(currentValue));

    case 'position':
      if (typeof currentValue === 'object') {
        const pos = currentValue as { x: number; y: number };
        return `(${pos.x}, ${pos.y})`;
      }
      return String(currentValue);

    case 'select':
      if (options && Array.isArray(options)) {
        const idx = parseInt(String(currentValue), 10);
        return isNaN(idx) ? String(currentValue) : options[idx] || String(currentValue);
      }
      return String(currentValue);

    case 'array':
      if (Array.isArray(currentValue)) {
        return `[${currentValue.slice(0, 3).join(', ')}${currentValue.length > 3 ? '...' : ''}]`;
      }
      return String(currentValue);

    default:
      return String(currentValue);
  }
}

/**
 * 格式化默认值
 */
export function formatDefaultValue(param: TemplateParam): string {
  const paramCopy = { ...param, currentValue: param.defaultValue };
  return formatParamValue(paramCopy);
}

/**
 * 比较参数是否有变化
 */
export function compareParamValue(param: TemplateParam): ParamDiff {
  const { key, label, defaultValue, currentValue } = param;

  // 处理特殊情况
  if (defaultValue === undefined && currentValue !== undefined) {
    return {
      key,
      label,
      hasChanged: true,
      defaultValue,
      currentValue,
      diffType: 'added',
    };
  }

  if (defaultValue !== undefined && currentValue === undefined) {
    return {
      key,
      label,
      hasChanged: true,
      defaultValue,
      currentValue,
      diffType: 'removed',
    };
  }

  if (JSON.stringify(defaultValue) !== JSON.stringify(currentValue)) {
    return {
      key,
      label,
      hasChanged: true,
      defaultValue,
      currentValue,
      diffType: 'changed',
    };
  }

  return {
    key,
    label,
    hasChanged: false,
    defaultValue,
    currentValue,
    diffType: 'unchanged',
  };
}

/**
 * 生成参数对比树形结构
 */
export function formatParamDiffAsTree(diff: ParamDiff): string {
  const indent = '  ';

  if (!diff.hasChanged) {
    return `${diff.label}: ${formatValueAsString(diff.currentValue)}`;
  }

  const lines: string[] = [];
  lines.push(`${diff.label}:`);
  lines.push(`${indent}├─ 当前值: ${formatValueAsString(diff.currentValue)}`);
  lines.push(`${indent}└─ 默认值: ${formatValueAsString(diff.defaultValue)}`);

  return lines.join('\n');
}

/**
 * 辅助函数：格式化值为字符串
 */
function formatValueAsString(value: unknown): string {
  if (value === undefined) return '未设置';
  if (value === null) return '空';
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * 生成模板配置完整报告
 */
export function generateTemplateReport(config: TemplateConfig): string {
  const lines: string[] = [];

  lines.push('📋 模板配置报告');
  lines.push('═'.repeat(40));
  lines.push(`模板名称: ${config.subtitle.name}`);
  lines.push(`模板ID: ${config.subtitle.id}`);
  lines.push(`版本: ${config.subtitle.version}`);
  lines.push(`描述: ${config.subtitle.description}`);
  lines.push(`分类: ${getCategoryLabel(config.subtitle.category)}`);
  lines.push('─'.repeat(40));

  // 样式配置
  lines.push('\n🎨 样式配置:');
  lines.push(`  ├─ 字体: ${config.subtitle.style.fontName}`);
  lines.push(`  ├─ 字号: ${config.subtitle.style.fontSize}px`);
  lines.push(`  ├─ 文字颜色: ${formatColorValue(config.subtitle.style.textColor)}`);
  if (config.subtitle.style.bgColor) {
    lines.push(`  ├─ 背景颜色: ${formatColorValue(config.subtitle.style.bgColor)}`);
  }
  lines.push(`  ├─ 描边宽度: ${config.subtitle.style.strokeWidth}px`);
  lines.push(`  ├─ 描边颜色: ${formatColorValue(config.subtitle.style.strokeColor)}`);
  lines.push(`  └─ 阴影: ${config.subtitle.style.shadowEnabled ? '启用' : '禁用'}`);

  // 动画配置
  lines.push('\n✨ 动画配置:');
  lines.push(`  └─ ${formatAnimation(config.subtitle.animation)}`);

  // 位置配置
  lines.push('\n📍 位置配置:');
  lines.push(`  └─ 位置: ${formatPosition(config.subtitle.position)} | 锚点: ${config.subtitle.position.anchor}`);

  // 轨道名称
  lines.push(`\n🎚️ 轨道: ${config.subtitle.trackName}`);

  // 参数列表
  if (config.subtitle.params.length > 0) {
    lines.push('\n🔧 参数配置:');
    lines.push('─'.repeat(40));
    config.subtitle.params.forEach(param => {
      const diff = compareParamValue(param);
      const statusIcon = diff.hasChanged ? '📝' : '  ';
      const currentStr = formatParamValue(param);
      const defaultStr = formatDefaultValue(param);

      if (diff.hasChanged) {
        lines.push(`  ${statusIcon} ${param.label}:`);
        lines.push(`      当前: ${currentStr}`);
        lines.push(`      默认: ${defaultStr}`);
      } else {
        lines.push(`  ${statusIcon} ${param.label}: ${currentStr}`);
      }
    });
  }

  // 元数据
  lines.push('\n📅 元数据:');
  lines.push(`  ├─ 创建时间: ${config.metadata.createdAt.toLocaleString()}`);
  lines.push(`  └─ 更新时间: ${config.metadata.updatedAt.toLocaleString()}`);

  return lines.join('\n');
}

/**
 * 生成参数对比摘要
 */
export function generateParamDiffSummary(diff: TemplateDiff): string {
  const { summary, templateName } = diff;
  const lines: string[] = [];

  lines.push(`📊 ${templateName} 参数对比`);
  lines.push('─'.repeat(40));
  lines.push(`总参数数: ${summary.totalParams}`);
  lines.push(`已修改: ${summary.changedCount}`);
  lines.push(`新增: ${summary.addedCount}`);
  lines.push(`移除: ${summary.removedCount}`);

  const changePercent = summary.totalParams > 0
    ? ((summary.changedCount / summary.totalParams) * 100).toFixed(1)
    : '0';
  lines.push(`修改比例: ${changePercent}%`);

  return lines.join('\n');
}

/** 分类标签 */
export function getCategoryLabel(category: SubtitleTemplate['category']): string {
  const labels: Record<SubtitleTemplate['category'], string> = {
    title: '标题模板',
    content: '正文模板',
    comment: '注释模板',
  };
  return labels[category] || category;
}

/**
 * 创建默认字幕模板
 */
export function createDefaultSubtitleTemplate(presetId: string = 'default'): SubtitleTemplate {
  return {
    id: `subtitle_${Date.now()}`,
    name: '默认字幕模板',
    version: '1.0.0',
    description: '标准字幕样式',
    category: 'content',
    params: [],
    style: {
      fontName: '思源黑体',
      fontSize: 36,
      textColor: '#FFFFFF',
      strokeWidth: 0,
      strokeColor: '#000000',
      shadowEnabled: false,
    },
    animation: {
      type: 'fade',
      duration: 300,
      easing: 'ease-out',
      delay: 0,
    },
    position: {
      x: 'center',
      y: 'bottom',
      anchor: 'bottom-left',
    },
    trackName: '字幕轨道 1',
  };
}
