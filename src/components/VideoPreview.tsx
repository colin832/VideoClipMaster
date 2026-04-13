'use client';

import { Film, Maximize2, FolderOpen } from 'lucide-react';

interface VideoPreviewProps {
  videoPath: string;
}

export default function VideoPreview({ videoPath }: VideoPreviewProps) {
  if (!videoPath) {
    return (
      <div className="relative h-full min-h-[320px] bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-900 rounded-2xl border border-white/5 overflow-hidden">
        {/* Empty state */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-500">
          <div className="w-20 h-20 rounded-full bg-zinc-800/50 flex items-center justify-center mb-4">
            <Film className="w-10 h-10 text-zinc-600" />
          </div>
          <p className="text-sm font-medium">等待素材载入</p>
          <p className="text-xs text-zinc-600 mt-1">请在左侧输入视频路径</p>
        </div>
        {/* Grid overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:20px_20px] pointer-events-none" />
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[320px] bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-900 rounded-2xl border border-white/5 overflow-hidden group">
      {/* Video element */}
      <video
        src={`file://${videoPath}`}
        className="w-full h-full object-contain bg-black"
        controls
        preload="metadata"
      />

      {/* Overlay gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

      {/* Bottom info bar */}
      <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 text-zinc-400">
            <Film className="w-3 h-3" />
            视频已加载
          </span>
          <div className="flex gap-3">
            <a
              href={`file://${videoPath}`}
              target="_blank"
              className="flex items-center gap-1 text-zinc-400 hover:text-cyan-400 transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
              全屏
            </a>
            <span className="text-zinc-600">|</span>
            <span className="flex items-center gap-1 text-zinc-500">
              <FolderOpen className="w-3 h-3" />
              本地预览
            </span>
          </div>
        </div>
      </div>

      {/* Grid overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.015)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />
    </div>
  );
}
