'use client';

import { useState, useEffect } from 'react';
import {
  FileText, Video, Music, Sticker, Layers, Settings,
  Check, X, Edit3, ChevronDown, ChevronUp, AlertCircle, Loader2,
  Eye, Activity, Sparkles, MessageSquare
} from 'lucide-react';

interface TrackInfo {
  index: number;
  id: string;
  type: string;
  name: string | null;
  render_index: number;
  segment_count: number;
}

interface TextStyle {
  role: string;
  font_id: string;
  font_size: number;
  font_color: string;
  position: { x: number; y: number };
  scale: number;
  animations: Array<{ name: string; type: string; duration: number }>;
  stroke: { color: string; width: number };
  shadow: { enable: boolean; color: string; alpha: number; blur: number; distance: number };
  sample_text: string;
}

interface AudioTrackInfo {
  index: number;
  role: string;
  material_id: string;
  material_name: string;
  material_path: string;
  duration_us: number;
  volume: number;
}

interface StickerTrackInfo {
  index: number;
  material_id: string;
  name: string;
  material_type: string;
  animation_refs: string[];
}

interface TemplateAnalysis {
  resolution: { width: number; height: number };
  fps: number;
  duration_us: number;
  source_draft: string;
  tracks: TrackInfo[];
  text_styles: TextStyle[];
  audio_tracks: AudioTrackInfo[];
  sticker_tracks: StickerTrackInfo[];
  transitions: { name: string; count: number }[];
}

interface VideoDisassembly {
  summary: { style: string; topic: string; tone: string };
  disassembly: Array<{ start: number; end: number; content: string; visuals: string; action: string }>;
  key_elements: string[];
}

interface TemplateAnalyzerProps {
  templatePath: string;
  videoDisassembly?: VideoDisassembly;
  directorStrategy?: {
    creative_vibe: string;
    director_insight: string;
    matching_rules: Array<{ role: string; logic: string }>;
    parameter_tweaks: Array<{ target: string; suggestion: string }>;
  };
  initialAnalysis?: TemplateAnalysis;
  onConfirm?: (analysis: TemplateAnalysis) => void;
  onCancel?: () => void;
  isLoading?: boolean;
  readOnly?: boolean;
}

export default function TemplateAnalyzer({
  templatePath,
  videoDisassembly,
  directorStrategy,
  initialAnalysis,
  onConfirm,
  onCancel,
  isLoading: externalLoading,
  readOnly = false
}: TemplateAnalyzerProps) {
  const [analysis, setAnalysis] = useState<TemplateAnalysis | null>(initialAnalysis || null);
  const [loading, setLoading] = useState(!initialAnalysis);
  const [error, setError] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editedStyles, setEditedStyles] = useState<Record<string, TextStyle>>({});

  // 展开/收起状态
  const [expandedSections, setExpandedSections] = useState({
    basic: true,
    tracks: true,
    text: true,
    audio: false,
    stickers: false,
    transitions: false,
    disassembly: true,
  });

  useEffect(() => {
    if (initialAnalysis) {
      setAnalysis(initialAnalysis);
      const stylesMap: Record<string, TextStyle> = {};
      initialAnalysis.text_styles?.forEach((s: TextStyle) => {
        stylesMap[s.role] = { ...s };
      });
      setEditedStyles(stylesMap);
      setLoading(false);
      return;
    }

    if (!templatePath) {
      setError('未提供模板路径');
      setLoading(false);
      return;
    }

    fetchAnalysis();
  }, [templatePath, initialAnalysis]);

  const fetchAnalysis = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/template/analyze?path=${encodeURIComponent(templatePath)}`);
      const data = await res.json();

      if (!data.success) {
        throw new Error(data.error || '解析失败');
      }

      setAnalysis(data);

      // 初始化编辑状态
      const stylesMap: Record<string, TextStyle> = {};
      data.text_styles.forEach((s: TextStyle) => {
        stylesMap[s.role] = { ...s };
      });
      setEditedStyles(stylesMap);
    } catch (err: any) {
      setError(err.message || '解析模板失败');
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const updateTextStyle = (role: string, field: string, value: any) => {
    setEditedStyles(prev => ({
      ...prev,
      [role]: { ...prev[role], [field]: value }
    }));
  };

  const handleConfirm = () => {
    if (!analysis) return;

    // 应用编辑后的样式
    const updatedAnalysis = {
      ...analysis,
      text_styles: Object.values(editedStyles)
    };

    if (onConfirm) onConfirm(updatedAnalysis);
  };
  
  if (externalLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-zinc-400 gap-4">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
        <p>正在跨模态解析模板特征参数...</p>
      </div>
    );
  }

  const formatDuration = (us: number) => {
    const s = Math.floor(us / 1000000);
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return min > 0 ? `${min}m ${sec}s` : `${sec}s`;
  };

  const getRoleLabel = (role: string) => {
    const labels: Record<string, string> = {
      'subtitle_body': '正文字幕',
      'subtitle_highlight': '重点字幕',
      'deco': '装饰字幕',
      'watermark': '水印字幕',
      'title': '标题字幕',
    };
    return labels[role] || role;
  };

  if (loading || externalLoading) {
    return (
      <div className="bg-zinc-900/40 p-8 rounded-2xl border border-white/5">
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="w-12 h-12 text-cyan-400 animate-spin mb-4" />
          <p className="text-zinc-400">正在解析模板结构...</p>
          <p className="text-xs text-zinc-600 mt-2">{templatePath.split(/[/\\]/).pop()}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-zinc-900/40 p-8 rounded-2xl border border-red-500/20">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-6 h-6 text-red-400 shrink-0" />
          <div>
            <p className="text-red-400 font-medium">模板解析失败</p>
            <p className="text-sm text-zinc-400 mt-1">{error}</p>
            <button
              onClick={fetchAnalysis}
              className="mt-4 px-4 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400 hover:bg-red-500/20 transition-colors"
            >
              重试
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!analysis) return null;

  const videoTracks = analysis.tracks.filter(t => t.type === 'video');
  const audioTrackCount = analysis.tracks.filter(t => t.type === 'audio').length;
  const textTrackCount = analysis.tracks.filter(t => t.type === 'text').length;
  const stickerTrackCount = analysis.tracks.filter(t => t.type === 'sticker').length;

  return (
    <div className="bg-zinc-900/40 rounded-2xl border border-white/5 overflow-hidden">
      {/* 头部 */}
      <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between bg-zinc-900/20">
        <div className="flex items-center gap-3">
          <FileText className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="font-bold text-zinc-200">模板分析结果</h3>
            <p className="text-xs text-zinc-500">{analysis.source_draft}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setEditMode(!editMode)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              editMode
                ? 'bg-amber-500/20 border border-amber-500/30 text-amber-400'
                : 'bg-zinc-800 border border-white/5 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {editMode ? '退出编辑' : '编辑模式'}
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
        {/* ===== MiniMax 导演级创意报告 ===== */}
        {directorStrategy && (
          <SectionBox
            title="MiniMax 导演级创意策划 (Strategy)"
            icon={<MessageSquare className="w-4 h-4 text-emerald-400" />}
            expanded={true}
            onToggle={() => {}}
          >
            <div className="space-y-4">
              <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-widest">视觉灵魂</span>
                </div>
                <p className="text-sm text-emerald-100 font-medium">{directorStrategy.creative_vibe}</p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-400">导演洞察 (Director&apos;s Insight)</p>
                <div className="bg-zinc-900/50 border border-white/5 rounded-xl p-4 text-sm text-zinc-300 leading-relaxed italic">
                  &ldquo;{directorStrategy.director_insight}&rdquo;
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-zinc-500 uppercase">匹配逻辑策略</p>
                  <div className="space-y-1">
                    {directorStrategy.matching_rules.map((rule, i) => (
                      <div key={i} className="text-[11px] text-zinc-400 flex gap-2">
                        <span className="text-emerald-500">•</span>
                        <span><b className="text-zinc-300">{rule.role}:</b> {rule.logic}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-zinc-500 uppercase">参数微调建议</p>
                  <div className="space-y-1">
                    {directorStrategy.parameter_tweaks.map((tweak, i) => (
                      <div key={i} className="text-[11px] text-zinc-400 flex gap-2">
                        <span className="text-amber-500">•</span>
                        <span><b className="text-zinc-300">{tweak.target}:</b> {tweak.suggestion}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </SectionBox>
        )}
        {/* ===== 视频语义拆解 (Vision AI) ===== */}
        {videoDisassembly && (
          <SectionBox
            title="AI 视频语义拆解 (Disassembly)"
            icon={<Sparkles className="w-4 h-4 text-cyan-400" />}
            expanded={expandedSections.disassembly}
            onToggle={() => toggleSection('disassembly')}
          >
            <div className="space-y-4">
              {/* 总结 */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-3">
                  <p className="text-[10px] text-zinc-500 uppercase tracking-wider">识别风格</p>
                  <p className="text-sm font-bold text-cyan-400 mt-1">{videoDisassembly.summary.style}</p>
                </div>
                <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-3">
                  <p className="text-[10px] text-zinc-500 uppercase tracking-wider">核心主题</p>
                  <p className="text-sm font-bold text-cyan-400 mt-1">{videoDisassembly.summary.topic}</p>
                </div>
                <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-3">
                  <p className="text-[10px] text-zinc-500 uppercase tracking-wider">情感基调</p>
                  <p className="text-sm font-bold text-cyan-400 mt-1">{videoDisassembly.summary.tone}</p>
                </div>
              </div>

              {/* 段落拆解 */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-400 flex items-center gap-2">
                  <Activity className="w-3 h-3" />
                  内容段落拆解
                </p>
                <div className="space-y-2">
                  {videoDisassembly.disassembly.map((item, idx) => (
                    <div key={idx} className="bg-zinc-800/40 border border-white/5 rounded-xl p-3 text-xs">
                      <div className="flex items-center justify-between mb-2">
                        <span className="bg-zinc-700 text-zinc-300 px-2 py-0.5 rounded-full font-mono">
                          {item.start.toFixed(1)}s - {item.end.toFixed(1)}s
                        </span>
                        <Eye className="w-3 h-3 text-zinc-600" />
                      </div>
                      <p className="text-zinc-200 font-medium mb-1">
                        <span className="text-cyan-400/60 mr-1">内容:</span> {item.content}
                      </p>
                      <p className="text-zinc-400">
                        <span className="text-zinc-600 mr-1">视觉:</span> {item.visuals}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 关键元素 */}
              <div className="flex flex-wrap gap-2">
                {videoDisassembly.key_elements.map((el, idx) => (
                  <span key={idx} className="px-2 py-1 bg-zinc-800 border border-white/5 rounded-lg text-[10px] text-zinc-500">
                    #{el}
                  </span>
                ))}
              </div>
            </div>
          </SectionBox>
        )}

        {/* ===== 基础信息 ===== */}
        <SectionBox
          title="基础信息"
          icon={<Settings className="w-4 h-4" />}
          expanded={expandedSections.basic}
          onToggle={() => toggleSection('basic')}
        >
          <div className="grid grid-cols-4 gap-4 text-center">
            <InfoCard label="分辨率" value={`${analysis.resolution.width}×${analysis.resolution.height}`} />
            <InfoCard label="比例" value={analysis.resolution.width > analysis.resolution.height ? '16:9' : '9:16'} />
            <InfoCard label="时长" value={formatDuration(analysis.duration_us)} />
            <InfoCard label="帧率" value={`${analysis.fps} fps`} />
          </div>
          <div className="mt-4 flex gap-4 text-sm">
            <span className="text-zinc-400">轨道总数: <span className="text-cyan-400">{analysis.tracks.length}</span></span>
            <span className="text-zinc-400">视频: <span className="text-cyan-400">{videoTracks.length}</span></span>
            <span className="text-zinc-400">音频: <span className="text-cyan-400">{audioTrackCount}</span></span>
            <span className="text-zinc-400">字幕: <span className="text-cyan-400">{textTrackCount}</span></span>
            <span className="text-zinc-400">贴纸: <span className="text-cyan-400">{stickerTrackCount}</span></span>
          </div>
        </SectionBox>

        {/* ===== 轨道结构 ===== */}
        <SectionBox
          title={`轨道结构 (${analysis.tracks.length})`}
          icon={<Layers className="w-4 h-4" />}
          expanded={expandedSections.tracks}
          onToggle={() => toggleSection('tracks')}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-zinc-500 text-xs uppercase tracking-wider">
                  <th className="pb-2 pr-4">#</th>
                  <th className="pb-2 pr-4">类型</th>
                  <th className="pb-2 pr-4">层级</th>
                  <th className="pb-2">片段数</th>
                </tr>
              </thead>
              <tbody className="text-zinc-300">
                {analysis.tracks.map((track, idx) => (
                  <tr key={idx} className="border-t border-white/5">
                    <td className="py-2 pr-4 text-zinc-500">{track.index}</td>
                    <td className="py-2 pr-4">
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        track.type === 'video' ? 'bg-purple-500/20 text-purple-400' :
                        track.type === 'audio' ? 'bg-green-500/20 text-green-400' :
                        track.type === 'text' ? 'bg-blue-500/20 text-blue-400' :
                        track.type === 'sticker' ? 'bg-amber-500/20 text-amber-400' :
                        'bg-zinc-500/20 text-zinc-400'
                      }`}>
                        {track.type}
                      </span>
                    </td>
                    <td className="py-2 pr-4">{track.render_index}</td>
                    <td className="py-2">{track.segment_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionBox>

        {/* ===== 字幕样式 ===== */}
        <SectionBox
          title={`字幕样式 (${analysis.text_styles.reduce((a, s) => a + s.count, 0)}条)`}
          icon={<FileText className="w-4 h-4" />}
          expanded={expandedSections.text}
          onToggle={() => toggleSection('text')}
        >
          {analysis.text_styles.length === 0 ? (
            <p className="text-zinc-500 text-sm">未识别到字幕轨道</p>
          ) : (
            <div className="space-y-4">
              {analysis.text_styles.map((style) => {
                const displayStyle = editedStyles[style.role] || style;
                return (
                  <div key={style.role} className="bg-zinc-800/50 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${
                          style.role === 'subtitle_body' ? 'bg-blue-500/20 text-blue-400' :
                          style.role === 'subtitle_highlight' ? 'bg-amber-500/20 text-amber-400' :
                          'bg-zinc-500/20 text-zinc-400'
                        }`}>
                          {getRoleLabel(style.role)}
                        </span>
                      </div>
                      {editMode && (
                        <Edit3 className="w-4 h-4 text-zinc-500" />
                      )}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span className="text-zinc-500 block">字体ID</span>
                        {editMode ? (
                          <input
                            type="text"
                            value={displayStyle.font_id}
                            onChange={(e) => updateTextStyle(style.role, 'font_id', e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 mt-1 text-zinc-300"
                          />
                        ) : (
                          <span className="text-zinc-300">{displayStyle.font_id || '系统默认'}</span>
                        )}
                      </div>
                      <div>
                        <span className="text-zinc-500 block">字号</span>
                        {editMode ? (
                          <input
                            type="number"
                            value={displayStyle.font_size}
                            onChange={(e) => updateTextStyle(style.role, 'font_size', Number(e.target.value))}
                            className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 mt-1 text-zinc-300"
                          />
                        ) : (
                          <span className="text-zinc-300">{displayStyle.font_size || '默认'}</span>
                        )}
                      </div>
                      <div>
                        <span className="text-zinc-500 block">缩放 (Scale)</span>
                        <span className="text-zinc-300">{displayStyle.scale?.toFixed(2) || '1.00'}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">颜色</span>
                        {editMode ? (
                          <div className="flex items-center gap-2 mt-1">
                            <input
                              type="color"
                              value={displayStyle.font_color || '#FFFFFF'}
                              onChange={(e) => updateTextStyle(style.role, 'font_color', e.target.value)}
                              className="w-8 h-6 rounded cursor-pointer"
                            />
                            <span className="text-zinc-300 text-xs">{displayStyle.font_color}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 mt-1">
                            <span
                              className="w-4 h-4 rounded border border-white/20"
                              style={{ backgroundColor: displayStyle.font_color || '#FFFFFF' }}
                            />
                            <span className="text-zinc-300">{displayStyle.font_color}</span>
                          </div>
                        )}
                      </div>
                      <div>
                        <span className="text-zinc-500 block">位置 (X, Y)</span>
                        <div className="flex gap-2 text-zinc-300">
                          <span>X: {displayStyle.position?.x.toFixed(2)}</span>
                          <span>Y: {displayStyle.position?.y.toFixed(2)}</span>
                        </div>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">描边宽度</span>
                        <span className="text-zinc-300">{displayStyle.stroke?.width || 0} px</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">描边颜色</span>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className="w-4 h-4 rounded border border-white/20"
                            style={{ backgroundColor: displayStyle.stroke?.color || 'transparent' }}
                          />
                          <span className="text-zinc-300">{displayStyle.stroke?.color || '无'}</span>
                        </div>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">阴影透明度</span>
                        <span className="text-zinc-300">{displayStyle.shadow?.alpha || 0}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">动效数量</span>
                        <span className="text-zinc-300">{displayStyle.animations?.length || 0}</span>
                      </div>
                    </div>

                    {displayStyle.sample_text && (
                      <div className="mt-3 pt-3 border-t border-white/10">
                        <span className="text-zinc-500 text-xs">示例内容: </span>
                        <span className="text-zinc-400 text-xs">{displayStyle.sample_text}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SectionBox>

        {/* ===== 音频轨道 ===== */}
        <SectionBox
          title={`音频轨道 (${analysis.audio_tracks.length})`}
          icon={<Music className="w-4 h-4" />}
          expanded={expandedSections.audio}
          onToggle={() => toggleSection('audio')}
        >
          {analysis.audio_tracks.length === 0 ? (
            <p className="text-zinc-500 text-sm">未识别到音频轨道</p>
          ) : (
            <div className="space-y-2">
              {/* BGM 汇总 */}
              {analysis.audio_tracks.filter(a => a.role === 'bgm').length > 0 && (
                <div className="mb-3">
                  <span className="text-xs text-zinc-500 uppercase tracking-wider">背景音乐 (BGM)</span>
                </div>
              )}
              {analysis.audio_tracks.filter(a => a.role === 'bgm').map((audio, idx) => (
                <div key={`bgm-${idx}`} className="bg-zinc-800/50 rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-zinc-200">{audio.material_name || 'BGM'}</p>
                    <p className="text-xs text-zinc-500 truncate max-w-md">{audio.material_path}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-zinc-400">{formatDuration(audio.duration_us)}</p>
                    <p className="text-zinc-500">音量 {Math.round((audio.volume || 1) * 100)}%</p>
                  </div>
                </div>
              ))}

              {/* SFX 汇总 */}
              {analysis.audio_tracks.filter(a => a.role === 'sfx').length > 0 && (
                <div className="mb-3 mt-4">
                  <span className="text-xs text-zinc-500 uppercase tracking-wider">音效 (SFX)</span>
                </div>
              )}
              {analysis.audio_tracks.filter(a => a.role === 'sfx').map((audio, idx) => (
                <div key={`sfx-${idx}`} className="bg-zinc-800/50 rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-zinc-200">{audio.material_name || `音效 ${idx + 1}`}</p>
                    <p className="text-xs text-zinc-500 truncate max-w-md">{audio.material_path}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-zinc-400">{formatDuration(audio.duration_us)}</p>
                    <p className="text-zinc-500">音量 {Math.round((audio.volume || 1) * 100)}%</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionBox>

        {/* ===== 贴纸/动效 ===== */}
        <SectionBox
          title={`贴纸/动效 (${analysis.sticker_tracks.length})`}
          icon={<Sticker className="w-4 h-4" />}
          expanded={expandedSections.stickers}
          onToggle={() => toggleSection('stickers')}
        >
          {analysis.sticker_tracks.length === 0 ? (
            <p className="text-zinc-500 text-sm">未识别到贴纸轨道</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {analysis.sticker_tracks.map((sticker, idx) => (
                <div key={idx} className="bg-zinc-800/50 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <Sticker className="w-4 h-4 text-amber-400" />
                    <span className="text-sm text-zinc-200">{sticker.name || '贴纸'}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                      sticker.material_type === 'sticker'
                        ? 'bg-amber-500/20 text-amber-400'
                        : 'bg-zinc-500/20 text-zinc-400'
                    }`}>
                      {sticker.material_type}
                    </span>
                  </div>
                  {sticker.animation_refs.length > 0 && (
                    <p className="text-xs text-zinc-500">动效引用: {sticker.animation_refs.length} 个</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionBox>

        {/* ===== 转场/特效 ===== */}
        <SectionBox
          title={`转场/特效 (${analysis.transitions.length})`}
          icon={<Layers className="w-4 h-4" />}
          expanded={expandedSections.transitions}
          onToggle={() => toggleSection('transitions')}
        >
          {analysis.transitions.length === 0 ? (
            <p className="text-zinc-500 text-sm">未识别到转场/特效</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {analysis.transitions.map((tr, idx) => (
                <span key={idx} className="px-3 py-1.5 bg-zinc-800 rounded-lg text-sm text-zinc-300">
                  {tr.name} <span className="text-zinc-500">×{tr.count}</span>
                </span>
              ))}
            </div>
          )}
        </SectionBox>
      </div>

      {/* 底部操作栏 - 增加吸底效果增强引导感 */}
      {!readOnly && (
        <div className="sticky bottom-0 px-6 py-4 border-t border-white/5 flex items-center justify-between bg-zinc-900/95 backdrop-blur-md z-10 shadow-[0_-10px_20px_rgba(0,0,0,0.5)]">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg bg-zinc-800 border border-white/5 text-zinc-400 hover:text-zinc-200 transition-colors text-sm"
          >
            返回修改
          </button>
          <button
            onClick={handleConfirm}
            className="px-6 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-medium hover:shadow-lg hover:shadow-cyan-500/20 transition-all text-sm flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            确认并开始处理
          </button>
        </div>
      )}
    </div>
  );
}

// 子组件
function SectionBox({
  title,
  icon,
  expanded,
  onToggle,
  children
}: {
  title: string;
  icon: React.ReactNode;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-zinc-800/30 rounded-xl overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-zinc-800/50 transition-colors"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-zinc-300">
          {icon}
          {title}
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-zinc-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-500" />
        )}
      </button>
      {expanded && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-zinc-800/50 rounded-lg p-3">
      <p className="text-[10px] text-zinc-500 uppercase tracking-wider">{label}</p>
      <p className="text-lg font-bold text-zinc-200 mt-1">{value}</p>
    </div>
  );
}
