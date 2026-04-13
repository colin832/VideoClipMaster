'use client';

import { X, Type, Clock, Palette, Save, Trash2 } from 'lucide-react';
import { TrackItem, Track } from './TrackVisualizer';

interface PropertySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  item: TrackItem | null;
  track: Track | null;
  onUpdate: (updatedItem: TrackItem) => void;
  onDelete?: (itemId: string) => void;
}

const BRAND_COLORS = [
  { name: '燕律金', value: '#ffde00' },
  { name: '警示红', value: '#ab2c3b' },
  { name: '深邃黑', value: '#0a0a0a' },
  { name: '纯净白', value: '#ffffff' },
  { name: '法治蓝', value: '#3B82F6' },
  { name: '成功绿', value: '#22c55e' },
];

export default function PropertySidebar({
  isOpen,
  onClose,
  item,
  track,
  onUpdate,
  onDelete,
}: PropertySidebarProps) {
  if (!item) return null;

  return (
    <div
      className={`fixed top-0 right-0 h-full w-80 bg-zinc-950/95 border-l border-white/10 z-50 transform transition-transform duration-300 ease-out shadow-2xl backdrop-blur-md ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 bg-zinc-900/50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 flex items-center justify-center border border-cyan-500/20">
            <Type className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-200">片段编辑</h3>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest">{track?.type} TRACK</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-md hover:bg-white/5 text-zinc-500 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content */}
      <div className="p-6 space-y-8 overflow-y-auto h-[calc(100%-140px)]">
        {/* Text Area (if applicable) */}
        <div className="space-y-3">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
            <Type className="w-3 h-3" /> 内容文本
          </label>
          <textarea
            value={item.label || ''}
            onChange={(e) => onUpdate({ ...item, label: e.target.value })}
            className="w-full h-24 bg-zinc-900 border border-white/5 rounded-xl p-3 text-sm text-zinc-300 focus:outline-none focus:border-cyan-500/50 transition-colors resize-none"
            placeholder="输入字幕或标签..."
          />
        </div>

        {/* Color Palette */}
        <div className="space-y-4">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
            <Palette className="w-3 h-3" /> 预设色值 (Yanlv Pallete)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {BRAND_COLORS.map((color) => (
              <button
                key={color.value}
                onClick={() => onUpdate({ ...item, color: color.value })}
                className={`group relative flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-all
                  ${item.color === color.value ? 'bg-cyan-500/10 border-cyan-500/50' : 'bg-zinc-900/50 border-white/5 hover:border-white/10'}`}
              >
                <div
                  className="w-full h-8 rounded-md shadow-inner"
                  style={{ backgroundColor: color.value }}
                />
                <span className="text-[9px] text-zinc-500 group-hover:text-zinc-300">{color.name}</span>
                {item.color === color.value && (
                  <div className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-cyan-400" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Timing info */}
        <div className="space-y-4">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
            <Clock className="w-3 h-3" /> 时间轴信息
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-zinc-900/50 p-3 rounded-xl border border-white/5">
              <span className="block text-[9px] text-zinc-600 mb-1">开始位置</span>
              <span className="text-sm font-mono text-cyan-400">{item.start.toFixed(2)}s</span>
            </div>
            <div className="bg-zinc-900/50 p-3 rounded-xl border border-white/5">
              <span className="block text-[9px] text-zinc-600 mb-1">持续时长</span>
              <span className="text-sm font-mono text-amber-400">{item.duration.toFixed(2)}s</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="absolute bottom-0 left-0 right-0 p-6 bg-zinc-950 border-t border-white/10 flex gap-3">
        <button
          onClick={onClose}
          className="flex-1 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-sm font-bold hover:bg-cyan-500/20 transition-all flex items-center justify-center gap-2"
        >
          <Save className="w-4 h-4" /> 应用修改
        </button>
        {onDelete && (
          <button
            onClick={() => {
              onDelete(item.id);
              onClose();
            }}
            className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all flex items-center justify-center"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
