'use client';

import { useState, useCallback } from 'react';
import {
  FolderOpen,
  Film,
  Palette,
  FileText,
  ListOrdered,
  Scan,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ChevronRight,
} from 'lucide-react';

export interface ScannedAsset {
  type: 'video' | 'template' | 'sample' | 'spec';
  name: string;
  path: string;
  size?: string;
  duration?: string;
}

export interface ProjectScanResult {
  folderPath: string;
  assets: ScannedAsset[];
  videoCount: number;
  templateCount: number;
  sampleCount: number;
  specCount: number;
}

interface ProjectSelectorProps {
  onProjectSelect: (result: ProjectScanResult) => void;
  currentProject?: string;
}

async function scanFolder(folderPath: string): Promise<ProjectScanResult> {
  await new Promise((r) => setTimeout(r, 800));

  const assets: ScannedAsset[] = [
    { type: 'video', name: '原始素材_01.mp4', path: folderPath + '\\视频\\原始素材_01.mp4', size: '1.2GB', duration: '15:30' },
    { type: 'video', name: '原始素材_02.mp4', path: folderPath + '\\视频\\原始素材_02.mp4', size: '856MB', duration: '08:45' },
    { type: 'template', name: '燕律科普模板.jyc', path: folderPath + '\\模板\\燕律科普模板.jyc' },
    { type: 'template', name: '劲爆节奏模板.jyc', path: folderPath + '\\模板\\劲爆节奏模板.jyc' },
    { type: 'sample', name: '参考样片_01.mp4', path: folderPath + '\\样片\\参考样片_01.mp4', size: '45MB' },
    { type: 'sample', name: '风格参考.mp4', path: folderPath + '\\样片\\风格参考.mp4', size: '32MB' },
    { type: 'spec', name: '剪辑规范.md', path: folderPath + '\\规范\\剪辑规范.md' },
  ];

  return {
    folderPath,
    assets,
    videoCount: assets.filter((a) => a.type === 'video').length,
    templateCount: assets.filter((a) => a.type === 'template').length,
    sampleCount: assets.filter((a) => a.type === 'sample').length,
    specCount: assets.filter((a) => a.type === 'spec').length,
  };
}

export default function ProjectSelector({ onProjectSelect, currentProject }: ProjectSelectorProps) {
  const [folderPath, setFolderPath] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ProjectScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleBrowse = useCallback(async () => {
    if (!folderPath.trim()) return;
    setIsScanning(true);
    setError(null);
    setScanResult(null);

    try {
      const result = await scanFolder(folderPath.trim());
      setScanResult(result);
      onProjectSelect(result);
    } catch (err: any) {
      setError(err.message || '扫描失败，请检查路径是否正确');
    } finally {
      setIsScanning(false);
    }
  }, [folderPath, onProjectSelect]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleBrowse();
  };

  const AssetIcon = ({ type }: { type: ScannedAsset['type'] }) => {
    switch (type) {
      case 'video':
        return <Film className="w-4 h-4 text-cyan-400" />;
      case 'template':
        return <Palette className="w-4 h-4 text-purple-400" />;
      case 'sample':
        return <ListOrdered className="w-4 h-4 text-amber-400" />;
      case 'spec':
        return <FileText className="w-4 h-4 text-emerald-400" />;
    }
  };

  const getColorClasses = (color: string) => {
    switch (color) {
      case 'cyan':
        return { bg: 'bg-cyan-500/5', border: 'border-cyan-500/20', text: 'text-cyan-400' };
      case 'purple':
        return { bg: 'bg-purple-500/5', border: 'border-purple-500/20', text: 'text-purple-400' };
      case 'amber':
        return { bg: 'bg-amber-500/5', border: 'border-amber-500/20', text: 'text-amber-400' };
      case 'emerald':
      default:
        return { bg: 'bg-emerald-500/5', border: 'border-emerald-500/20', text: 'text-emerald-400' };
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
          <FolderOpen className="w-4 h-4 text-cyan-400" />
        </div>
        <div>
          <h2 className="text-[13px] font-bold text-zinc-200">项目文件夹</h2>
          <p className="text-[10px] text-zinc-500">选择包含视频/模板/样片/规范的文件夹</p>
        </div>
      </div>

      <div className="flex gap-3">
        <div className="relative flex-1 group">
          <input
            value={folderPath}
            onChange={(e) => setFolderPath(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="F:\林哥剪辑\项目A"
            className="w-full h-12 bg-zinc-900 border border-white/5 rounded-xl px-4 text-sm font-mono
              focus:border-cyan-500/50 focus:bg-zinc-800/50 transition-all outline-none
              placeholder:text-zinc-700 placeholder:font-sans"
          />
        </div>
        <button
          onClick={handleBrowse}
          disabled={!folderPath.trim() || isScanning}
          className="h-12 px-5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 font-bold text-sm
            hover:shadow-[0_0_20px_rgba(6,182,212,0.2)] disabled:opacity-40 disabled:cursor-not-allowed
            transition-all flex items-center gap-2"
        >
          {isScanning ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              扫描中
            </>
          ) : (
            <>
              <Scan className="w-4 h-4" />
              扫描
            </>
          )}
        </button>
      </div>

      <div className="flex gap-2 flex-wrap">
        {[
          'F:\\林哥剪辑\\项目A',
          'E:\\素材库\\口播',
          'D:\\模板中心',
        ].map((p) => (
          <button
            key={p}
            onClick={() => setFolderPath(p)}
            className="px-3 py-1.5 rounded-lg bg-zinc-800/50 border border-white/5
              text-[11px] font-medium text-zinc-400 hover:border-cyan-500/30 hover:text-cyan-400
              transition-all truncate max-w-[200px]"
          >
            {p}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/5 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {scanResult && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: '视频', count: scanResult.videoCount, icon: Film, color: 'cyan' },
              { label: '模板', count: scanResult.templateCount, icon: Palette, color: 'purple' },
              { label: '样片', count: scanResult.sampleCount, icon: ListOrdered, color: 'amber' },
              { label: '规范', count: scanResult.specCount, icon: FileText, color: 'emerald' },
            ].map(({ label, count, icon: Icon, color }) => {
              const classes = getColorClasses(color);
              return (
                <div
                  key={label}
                  className={'flex items-center gap-3 p-3 rounded-xl ' + classes.bg + ' ' + classes.border}
                >
                  <Icon className={'w-4 h-4 ' + classes.text} />
                  <div>
                    <span className="text-[10px] text-zinc-500 uppercase tracking-widest">{label}</span>
                    <p className={'text-lg font-black ' + classes.text}>{count}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-1">
            <h4 className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest mb-2">
              识别到的素材
            </h4>
            {scanResult.assets.map((asset, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900/40 border border-white/5
                  hover:border-white/10 transition-all group cursor-pointer"
              >
                <AssetIcon type={asset.type} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-200 truncate">{asset.name}</p>
                  <p className="text-[10px] text-zinc-600 font-mono truncate">{asset.path}</p>
                </div>
                {asset.size && (
                  <span className="text-[10px] text-zinc-600 font-mono shrink-0">{asset.size}</span>
                )}
                {asset.duration && (
                  <span className="text-[10px] text-zinc-600 font-mono shrink-0">{asset.duration}</span>
                )}
                <ChevronRight className="w-4 h-4 text-zinc-700 group-hover:text-cyan-500 transition-colors" />
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span className="text-sm text-emerald-400 font-medium">
              已就绪：{scanResult.folderPath}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
