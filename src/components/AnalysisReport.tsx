'use client';

import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Sticker,
  Palette,
  Clock,
  Type,
  Move,
  Sparkles,
  Layers,
  AlertCircle,
  CheckCircle2,
  Info,
  Text,
} from 'lucide-react';
import { SubtitleItem, getTypeLabel, getTypeColor, getTypeBgColor, formatTime, formatTimeRange } from '@/lib/director/subtitle_visualizer';
import { StickerRecommendation, formatMatchScore, getMatchLevel, getMatchLevelColor, formatTimestamp, STICKER_CATEGORY_LABELS } from '@/lib/director/material_visualizer';
import { TemplateConfig, formatParamValue, formatColorValue, formatAnimation, formatPosition, compareParamValue } from '@/lib/director/template_visualizer';

/** 折叠状态类型 */
interface CollapseState {
  [key: string]: boolean;
}

/** 分析报告属性 */
interface AnalysisReportProps {
  /** 字幕数据 */
  subtitles?: SubtitleItem[];
  /** 贴纸推荐 */
  stickers?: StickerRecommendation[];
  /** 模板配置 */
  template?: TemplateConfig;
  /** 视频元数据 */
  videoMeta?: {
    duration: number;
    resolution: string;
    fps: number;
    format: string;
  };
  /** 是否显示 */
  visible?: boolean;
}

/** 通用折叠面板 */
interface CollapsibleSectionProps {
  id: string;
  title: string;
  icon: React.ReactNode;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
  state: CollapseState;
  onToggle: (id: string) => void;
  status?: 'success' | 'warning' | 'info';
}

function CollapsibleSection({
  id,
  title,
  icon,
  count,
  defaultOpen = false,
  children,
  state,
  onToggle,
  status = 'info',
}: CollapsibleSectionProps) {
  const isOpen = state[id] ?? defaultOpen;
  const isCollapsed = !isOpen;

  const statusColors = {
    success: 'text-emerald-400 border-emerald-500/20',
    warning: 'text-amber-400 border-amber-500/20',
    info: 'text-cyan-400 border-cyan-500/20',
  };

  return (
    <div className={`rounded-xl border ${statusColors[status]} bg-zinc-900/40 overflow-hidden`}>
      <button
        onClick={() => onToggle(id)}
        className="w-full flex items-center justify-between p-4 hover:bg-white/5 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className={statusColors[status]}>{icon}</span>
          <span className="text-sm font-semibold text-zinc-200">{title}</span>
          {count !== undefined && (
            <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-[10px] font-bold text-zinc-400">
              {count}
            </span>
          )}
        </div>
        {isCollapsed ? (
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-500" />
        )}
      </button>
      {isOpen && <div className="px-4 pb-4 space-y-2">{children}</div>}
    </div>
  );
}

/** 参数行组件 */
interface ParamRowProps {
  label: string;
  value: string;
  defaultValue?: string;
  isChanged?: boolean;
}

function ParamRow({ label, value, defaultValue, isChanged }: ParamRowProps) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <span className="text-zinc-500 min-w-[80px] shrink-0">{label}:</span>
      <span className={isChanged ? 'text-cyan-400' : 'text-zinc-300'}>
        {value}
        {isChanged && defaultValue && (
          <span className="text-zinc-600 ml-2">(默认: {defaultValue})</span>
        )}
      </span>
    </div>
  );
}

/** 时间轴行组件 */
interface TimelineRowProps {
  start: number;
  end: number;
  duration?: number;
}

function TimelineRow({ start, end, duration }: TimelineRowProps) {
  return (
    <div className="flex items-center gap-4 text-sm">
      <div className="flex items-center gap-2">
        <Clock className="w-3 h-3 text-zinc-500" />
        <span className="text-zinc-400 font-mono">
          {formatTimeRange(start, end)}
        </span>
      </div>
      {duration !== undefined && (
        <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-500 font-mono">
          {duration.toFixed(2)}s
        </span>
      )}
    </div>
  );
}

/** 字幕项行组件 */
interface SubtitleRowProps {
  item: SubtitleItem;
  index: number;
}

function SubtitleRow({ item, index }: SubtitleRowProps) {
  const typeColor = getTypeColor(item.classification.type);
  const typeBgColor = getTypeBgColor(item.classification.type);

  return (
    <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-zinc-600">#{index + 1}</span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${typeBgColor} ${typeColor}`}>
            {getTypeLabel(item.classification.type)}
          </span>
          {item.classification.confidence < 0.6 && (
            <span className="text-[10px] text-amber-500 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              低置信度
            </span>
          )}
        </div>
      </div>

      <p className="text-sm text-zinc-200 mb-3 leading-relaxed">"{item.classification.text}"</p>

      <div className="space-y-1.5">
        <TimelineRow start={item.timeline.start} end={item.timeline.end} duration={item.timeline.end - item.timeline.start} />

        <div className="flex items-center gap-2 text-sm">
          <Layers className="w-3 h-3 text-zinc-500" />
          <span className="text-zinc-400">{item.trackName}</span>
        </div>

        <div className="flex items-center gap-4 text-xs text-zinc-500">
          <span className="flex items-center gap-1">
            <Text className="w-3 h-3" />
            {item.style.fontName}
          </span>
          <span>{item.style.fontSize}px</span>
          <span>颜色: {formatColorValue(item.style.color)}</span>
        </div>

        <div className="flex items-center gap-4 text-xs text-zinc-500">
          <span className="flex items-center gap-1">
            <Move className="w-3 h-3" />
            ({item.style.position.x}, {item.style.position.y})
          </span>
          <span>
            描边: {item.style.strokeWidth}px {formatColorValue(item.style.strokeColor)}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Sparkles className="w-3 h-3" />
          <span>{item.style.animation}</span>
        </div>
      </div>

      {item.classification.reason && (
        <div className="mt-2 pt-2 border-t border-white/5">
          <span className="text-[10px] text-zinc-600">分类理由: </span>
          <span className="text-[10px] text-zinc-500">{item.classification.reason}</span>
        </div>
      )}
    </div>
  );
}

/** 贴纸推荐行组件 */
interface StickerRowProps {
  rec: StickerRecommendation;
  index: number;
}

function StickerRow({ rec, index }: StickerRowProps) {
  const level = getMatchLevel(rec.score);
  const levelColor = getMatchLevelColor(level);

  return (
    <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-zinc-600">#{index + 1}</span>
          <span className="text-sm font-semibold text-zinc-200">{rec.sticker.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-sm font-bold ${levelColor}`}>
            {formatMatchScore(rec.score)}
          </span>
        </div>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex items-center gap-2">
          <Sticker className="w-3 h-3 text-zinc-500" />
          <span className="text-zinc-400">{STICKER_CATEGORY_LABELS[rec.sticker.category]}</span>
        </div>

        <div className="flex items-center gap-2">
          <Info className="w-3 h-3 text-zinc-500" />
          <span className="text-zinc-400">{rec.reason}</span>
        </div>

        <div className="flex items-center gap-2">
          <Type className="w-3 h-3 text-zinc-500" />
          <span className="text-zinc-500">{rec.sticker.tags.join(', ')}</span>
        </div>

        {rec.timestamp !== undefined && (
          <div className="flex items-center gap-2">
            <Clock className="w-3 h-3 text-zinc-500" />
            <span className="text-zinc-400">出现时间: {formatTimestamp(rec.timestamp)}</span>
          </div>
        )}

        {rec.duration !== undefined && (
          <div className="flex items-center gap-2">
            <Clock className="w-3 h-3 text-zinc-500" />
            <span className="text-zinc-400">持续时长: {rec.duration}s</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** 模板参数对比行组件 */
interface TemplateParamRowProps {
  label: string;
  currentValue: string;
  defaultValue: string;
}

function TemplateParamRow({ label, currentValue, defaultValue }: TemplateParamRowProps) {
  const isChanged = currentValue !== defaultValue;

  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <span className="text-zinc-400">{label}</span>
      <div className="flex items-center gap-3">
        {isChanged && (
          <span className="text-[10px] text-zinc-600">{defaultValue}</span>
        )}
        <span className={isChanged ? 'text-cyan-400' : 'text-zinc-300'}>{currentValue}</span>
      </div>
    </div>
  );
}

/** 主分析报告组件 */
export default function AnalysisReport({
  subtitles = [],
  stickers = [],
  template,
  videoMeta,
  visible = true,
}: AnalysisReportProps) {
  const [collapsed, setCollapsed] = useState<CollapseState>({
    subtitles: true,
    stickers: true,
    template: true,
    videoMeta: false,
  });

  const toggleSection = (id: string) => {
    setCollapsed(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (!visible) return null;

  // 计算统计数据
  const subtitleStats = {
    total: subtitles.length,
    content: subtitles.filter(s => s.classification.type === 'content').length,
    title: subtitles.filter(s => s.classification.type === 'title').length,
    comment: subtitles.filter(s => s.classification.type === 'comment').length,
  };

  return (
    <div className="bg-zinc-900/60 rounded-2xl border border-white/5 p-6 space-y-4">
      {/* 标题 */}
      <div className="flex items-center gap-3 mb-6">
        <FileText className="w-5 h-5 text-cyan-400" />
        <h2 className="text-base font-bold text-zinc-200">分析报告</h2>
        <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-[10px] font-bold text-cyan-400">
          可视化详情
        </span>
      </div>

      {/* 视频元数据 */}
      {videoMeta && (
        <CollapsibleSection
          id="videoMeta"
          title="视频信息"
          icon={<Palette className="w-4 h-4" />}
          defaultOpen={false}
          state={collapsed}
          onToggle={toggleSection}
          status="info"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
              <span className="text-[10px] text-zinc-500 block mb-1">分辨率</span>
              <span className="text-sm font-mono text-zinc-200">{videoMeta.resolution}</span>
            </div>
            <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
              <span className="text-[10px] text-zinc-500 block mb-1">帧率</span>
              <span className="text-sm font-mono text-zinc-200">{videoMeta.fps} fps</span>
            </div>
            <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
              <span className="text-[10px] text-zinc-500 block mb-1">时长</span>
              <span className="text-sm font-mono text-zinc-200">{formatTime(videoMeta.duration)}</span>
            </div>
            <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
              <span className="text-[10px] text-zinc-500 block mb-1">格式</span>
              <span className="text-sm font-mono text-zinc-200">{videoMeta.format}</span>
            </div>
          </div>
        </CollapsibleSection>
      )}

      {/* 字幕分析 */}
      {subtitles.length > 0 && (
        <CollapsibleSection
          id="subtitles"
          title="字幕拆解"
          icon={<Type className="w-4 h-4" />}
          count={subtitleStats.total}
          defaultOpen={true}
          state={collapsed}
          onToggle={toggleSection}
          status="success"
        >
          {/* 统计摘要 */}
          <div className="flex items-center gap-4 mb-4 p-3 rounded-lg bg-zinc-950/50 border border-white/5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-zinc-500">正文</span>
              <span className="text-sm font-bold text-cyan-400">{subtitleStats.content}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-zinc-500">标题</span>
              <span className="text-sm font-bold text-amber-400">{subtitleStats.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-zinc-500">注释</span>
              <span className="text-sm font-bold text-purple-400">{subtitleStats.comment}</span>
            </div>
          </div>

          {/* 字幕列表 */}
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {subtitles.map((item, idx) => (
              <SubtitleRow key={item.id} item={item} index={idx} />
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* 贴纸/音效匹配 */}
      {stickers.length > 0 && (
        <CollapsibleSection
          id="stickers"
          title="素材匹配"
          icon={<Sticker className="w-4 h-4" />}
          count={stickers.length}
          defaultOpen={true}
          state={collapsed}
          onToggle={toggleSection}
          status="success"
        >
          {/* 匹配度统计 */}
          <div className="mb-4 p-3 rounded-lg bg-zinc-950/50 border border-white/5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-500">综合匹配度</span>
              <span className="text-lg font-bold text-emerald-400">
                {formatMatchScore(
                  stickers.reduce((sum, s) => sum + s.score, 0) / stickers.length
                )}
              </span>
            </div>
          </div>

          {/* 贴纸列表 */}
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {stickers.map((rec, idx) => (
              <StickerRow key={rec.sticker.id} rec={rec} index={idx} />
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* 模板参数 */}
      {template && (
        <CollapsibleSection
          id="template"
          title="模板配置"
          icon={<Palette className="w-4 h-4" />}
          defaultOpen={false}
          state={collapsed}
          onToggle={toggleSection}
          status="info"
        >
          {/* 模板基本信息 */}
          <div className="mb-4 p-3 rounded-lg bg-zinc-950/50 border border-white/5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-zinc-200">{template.subtitle.name}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold text-zinc-500 bg-zinc-800">
                v{template.subtitle.version}
              </span>
            </div>
            <p className="text-xs text-zinc-500">{template.subtitle.description}</p>
          </div>

          {/* 样式配置 */}
          <div className="mb-4">
            <h4 className="text-xs font-bold text-zinc-500 uppercase mb-2 flex items-center gap-2">
              <Palette className="w-3 h-3" /> 样式
            </h4>
            <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5 space-y-1">
              <ParamRow label="字体" value={template.subtitle.style.fontName} />
              <ParamRow label="字号" value={`${template.subtitle.style.fontSize}px`} />
              <ParamRow label="颜色" value={formatColorValue(template.subtitle.style.textColor)} />
              <ParamRow label="描边" value={`${template.subtitle.style.strokeWidth}px ${formatColorValue(template.subtitle.style.strokeColor)}`} />
              <ParamRow label="阴影" value={template.subtitle.style.shadowEnabled ? '启用' : '禁用'} />
            </div>
          </div>

          {/* 动画配置 */}
          <div className="mb-4">
            <h4 className="text-xs font-bold text-zinc-500 uppercase mb-2 flex items-center gap-2">
              <Sparkles className="w-3 h-3" /> 动画
            </h4>
            <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
              <span className="text-sm text-zinc-300">{formatAnimation(template.subtitle.animation)}</span>
            </div>
          </div>

          {/* 位置配置 */}
          <div className="mb-4">
            <h4 className="text-xs font-bold text-zinc-500 uppercase mb-2 flex items-center gap-2">
              <Move className="w-3 h-3" /> 位置
            </h4>
            <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
              <ParamRow label="坐标" value={formatPosition(template.subtitle.position)} />
              <ParamRow label="锚点" value={template.subtitle.position.anchor} />
            </div>
          </div>

          {/* 参数对比 */}
          {template.subtitle.params.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-zinc-500 uppercase mb-2 flex items-center gap-2">
                <FileText className="w-3 h-3" /> 参数
              </h4>
              <div className="p-3 rounded-lg bg-zinc-950/50 border border-white/5">
                {template.subtitle.params.map(param => {
                  const diff = compareParamValue(param);
                  return (
                    <TemplateParamRow
                      key={param.key}
                      label={param.label}
                      currentValue={formatParamValue(param)}
                      defaultValue={formatParamValue({ ...param, currentValue: param.defaultValue })}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </CollapsibleSection>
      )}

      {/* 空状态 */}
      {subtitles.length === 0 && stickers.length === 0 && !template && (
        <div className="text-center py-12">
          <FileText className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
          <p className="text-sm text-zinc-500">暂无分析数据</p>
          <p className="text-xs text-zinc-600 mt-1">执行任务后将自动生成分析报告</p>
        </div>
      )}
    </div>
  );
}
