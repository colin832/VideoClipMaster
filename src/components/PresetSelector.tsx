'use client';

import { useState, useEffect } from 'react';
import { Palette, FileText, FolderOpen, History, Trash2, Check } from 'lucide-react';

interface Preset {
  name: string;
  label: string;
  hostName?: string;
  template?: string;
}

interface PresetSelectorProps {
  selectedPreset: string;
  onSelectPreset: (preset: string) => void;
}

const DEFAULT_PRESETS: Preset[] = [
  { name: 'YLmuban', label: '燕律模板' },
  { name: 'default', label: '默认模板' },
];

const STORAGE_KEY = 'videoclip_template_paths';

export default function PresetSelector({ selectedPreset, onSelectPreset }: PresetSelectorProps) {
  const [presets, setPresets] = useState<Preset[]>(DEFAULT_PRESETS);
  const [loading, setLoading] = useState(false);
  const [customPaths, setCustomPaths] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [inputPath, setInputPath] = useState('');

  // 加载历史路径
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const paths = JSON.parse(stored);
        if (Array.isArray(paths)) {
          setCustomPaths(paths);
        }
      } catch {
        // ignore
      }
    }
  }, []);

  // 加载预设
  useEffect(() => {
    async function fetchPresets() {
      setLoading(true);
      try {
        const res = await fetch('/api/presets');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            setPresets(data);
          }
        }
      } catch (err) {
        console.error('Failed to fetch presets:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchPresets();
  }, []);

  // 保存路径到历史
  const saveToHistory = (path: string) => {
    const trimmed = path.trim();
    if (!trimmed) return;

    // 如果已存在，先移除（避免重复）
    const filtered = customPaths.filter(p => p !== trimmed);
    // 添加到最前面
    const newPaths = [trimmed, ...filtered].slice(0, 10); // 最多保留10个
    setCustomPaths(newPaths);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newPaths));
  };

  // 删除历史路径
  const deletePath = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newPaths = customPaths.filter(p => p !== path);
    setCustomPaths(newPaths);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newPaths));
    // 如果当前选中的被删除，清除选择
    if (selectedPreset === path) {
      onSelectPreset('');
    }
  };

  // 选择预设
  const handlePresetSelect = (name: string) => {
    onSelectPreset(name);
    setShowHistory(false);
  };

  // 确认输入新路径
  const handleInputSubmit = () => {
    const trimmed = inputPath.trim();
    if (!trimmed) return;
    saveToHistory(trimmed);
    onSelectPreset(trimmed);
    setInputPath('');
  };

  // 判断当前选中的是什么类型
  const isPreset = presets.some(p => p.name === selectedPreset);
  const isHistoryPath = customPaths.includes(selectedPreset);
  const isCustomInput = selectedPreset && !isPreset && !isHistoryPath;

  const getDisplayName = (path: string) => {
    // 取路径最后一部分作为显示名
    const parts = path.split(/[/\\]/);
    return parts[parts.length - 1] || path;
  };

  return (
    <div className="space-y-3">
      <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
        <FileText className="w-3 h-3" />
        02. 剪映工程文件模板
      </label>

      {/* 主选择区域 */}
      <div className="space-y-2">
        {/* 下拉选择器 */}
        <div className="relative">
          <select
            value={selectedPreset}
            onChange={(e) => handlePresetSelect(e.target.value)}
            className="w-full h-14 bg-zinc-900 border border-white/5 rounded-xl px-4 pr-10 text-sm font-medium
              focus:border-cyan-500/30 focus:bg-zinc-800/50 transition-all outline-none appearance-none cursor-pointer"
            disabled={loading}
          >
            <option value="">-- 选择模板 --</option>
            <optgroup label="📋 预设模板">
              {presets.map((preset) => (
                <option key={preset.name} value={preset.name}>
                  {preset.label}
                </option>
              ))}
            </optgroup>
            {customPaths.length > 0 && (
              <optgroup label="📁 历史路径">
                {customPaths.map((path) => (
                  <option key={path} value={path}>
                    {getDisplayName(path)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <Palette className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" />
        </div>

        {/* 快捷操作栏 */}
        <div className="flex gap-2">
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`flex-1 h-10 rounded-lg border transition-all text-sm flex items-center justify-center gap-2 ${
              showHistory
                ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                : 'bg-zinc-800/50 border-white/5 text-zinc-500 hover:border-cyan-500/30'
            }`}
          >
            <History className="w-4 h-4" />
            历史记录 {customPaths.length > 0 && `(${customPaths.length})`}
          </button>
        </div>

        {/* 历史路径展开列表 */}
        {showHistory && customPaths.length > 0 && (
          <div className="bg-zinc-900/80 border border-white/10 rounded-xl overflow-hidden">
            <div className="px-3 py-2 border-b border-white/5">
              <span className="text-[10px] text-zinc-500 uppercase tracking-widest">已记忆的路径</span>
            </div>
            <div className="max-h-48 overflow-y-auto">
              {customPaths.map((path, idx) => (
                <div
                  key={idx}
                  onClick={() => { handlePresetSelect(path); setShowHistory(false); }}
                  className={`px-4 py-3 cursor-pointer flex items-center justify-between group transition-colors ${
                    selectedPreset === path
                      ? 'bg-cyan-500/10'
                      : 'hover:bg-zinc-800/50'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-zinc-300 truncate">{getDisplayName(path)}</p>
                    <p className="text-[10px] text-zinc-600 truncate" title={path}>{path}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedPreset === path && (
                      <Check className="w-4 h-4 text-cyan-500" />
                    )}
                    <button
                      onClick={(e) => deletePath(path, e)}
                      className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-red-500/20 transition-all"
                      title="删除此路径"
                    >
                      <Trash2 className="w-3 h-3 text-red-400" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 输入新路径 */}
        <div className="space-y-2">
          <div className="relative">
            <FolderOpen className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-cyan-500" />
            <input
              type="text"
              value={inputPath}
              onChange={(e) => setInputPath(e.target.value)}
              placeholder="例如: D:\JianyingPro Drafts\我的模板"
              className="w-full h-12 bg-zinc-900 border border-dashed border-white/10 rounded-xl pl-12 pr-4 text-sm font-mono
                focus:border-cyan-500/50 focus:bg-zinc-800/50 transition-all outline-none"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleInputSubmit();
              }}
            />
          </div>
          <button
            onClick={handleInputSubmit}
            disabled={!inputPath.trim()}
            className="w-full h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/30
              hover:bg-cyan-500/20 transition-all text-sm text-cyan-400 font-medium
              disabled:opacity-50 disabled:cursor-not-allowed"
          >
            添加到历史记录
          </button>
        </div>

        {/* 当前选择信息 */}
        {selectedPreset && (
          <div className={`p-3 rounded-xl border ${
            isPreset ? 'bg-zinc-900/50 border-white/5' : 'bg-cyan-500/5 border-cyan-500/20'
          }`}>
            {isPreset && (
              <p className="text-sm text-zinc-300">
                预设模板: <span className="text-cyan-400">{presets.find(p => p.name === selectedPreset)?.label}</span>
              </p>
            )}
            {isHistoryPath && (
              <p className="text-sm text-cyan-400 truncate" title={selectedPreset}>
                📁 {selectedPreset}
              </p>
            )}
            {isCustomInput && (
              <p className="text-sm text-amber-400 truncate" title={selectedPreset}>
                ✨ 新路径: {selectedPreset}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
