/**
 * TrackVisualizer - 轨道可视化组件 (赛博极客增强版)
 * 渲染视频/音频/字幕轨道的时间块，支持精细时间刻度和炫酷动效
 */

export interface TrackItem {
  start: number;      // 开始时间（秒）
  duration: number;   // 持续时间（秒）
  color: string;      // 颜色
  label?: string;     // 可选标签
  id: string;         // 唯一ID
}

export interface Track {
  type: 'video' | 'audio' | 'text';
  items: TrackItem[];
  label?: string;     // 自定义轨道标签
}

interface TrackVisualizerProps {
  tracks: Track[];
  totalDuration: number;      // 总时长（秒）
  pixelsPerSecond: number;    // 每秒对应像素数
  trackHeight: number;        // 轨道高度（像素）
  currentTime?: number;       // 当前播放时间（秒）- 用于播放头
  showTimeRuler?: boolean;    // 是否显示时间标尺
  compact?: boolean;          // 紧凑模式（用于底部状态栏）
  scrollX?: number;           // 横向滚动位置
  onScrollXChange?: (x: number) => void;  // 滚动回调
  zoomLevel?: number;         // 缩放级别 (1-10)
  onZoomChange?: (zoom: number) => void;  // 缩放回调
  selectedItemId?: string;    // 当前选中的项目ID
  onItemClick?: (item: TrackItem, track: Track) => void; // 点击回调
}

// 轨道类型配置
const TRACK_CONFIG = {
  video: {
    label: '视频轨',
    icon: '🎬',
    color: '#3B82F6',
    glowColor: 'rgba(59, 130, 246, 0.6)',
    gradient: 'from-blue-500/30 to-blue-600/10',
  },
  audio: {
    label: '音频轨',
    icon: '🔊',
    color: '#22c55e',
    glowColor: 'rgba(34, 197, 94, 0.6)',
    gradient: 'from-emerald-500/30 to-emerald-600/10',
  },
  text: {
    label: '字幕轨',
    icon: '💬',
    color: '#ffde00',
    glowColor: 'rgba(255, 222, 0, 0.6)',
    gradient: 'from-amber-500/30 to-amber-600/10',
  },
} as const;

export default function TrackVisualizer({
  tracks,
  totalDuration,
  pixelsPerSecond,
  trackHeight,
  currentTime,
  showTimeRuler = true,
  compact = false,
  scrollX = 0,
  onScrollXChange,
  zoomLevel,
  onZoomChange,
  selectedItemId,
  onItemClick,
}: TrackVisualizerProps) {
  const zoom = zoomLevel ?? 1;
  const scaledPixelsPerSecond = pixelsPerSecond * zoom;
  const totalWidth = totalDuration * scaledPixelsPerSecond;
  const timelineHeight = compact ? 24 : 32;
  const rulerHeight = compact ? 20 : 28;

  // 生成时间刻度（智能显示秒/分）
  const generateTimeMarks = () => {
    const marks: { time: number; label: string; major: boolean }[] = [];
    const secondsPerMark = scaledPixelsPerSecond >= 30 ? 1 : scaledPixelsPerSecond >= 15 ? 2 : 5;
    const majorInterval = 60; // 每60秒显示大字

    for (let t = 0; t <= totalDuration; t += secondsPerMark) {
      const isMajor = t % majorInterval === 0;
      marks.push({
        time: t,
        label: isMajor
          ? t >= 60
            ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
            : `${t}s`
          : '',
        major: isMajor,
      });
    }
    return marks;
  };

  const timeMarks = generateTimeMarks();

  // 轨道类型获取
  const getTrackConfig = (type: 'video' | 'audio' | 'text') => TRACK_CONFIG[type];

  // 滚动处理
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (onScrollXChange) {
      onScrollXChange(e.currentTarget.scrollLeft);
    }
  };

  // 缩放处理
  const handleZoomIn = () => {
    if (onZoomChange && zoomLevel !== undefined) {
      onZoomChange(Math.min(zoomLevel + 1, 10));
    }
  };

  const handleZoomOut = () => {
    if (onZoomChange && zoomLevel !== undefined) {
      onZoomChange(Math.max(zoomLevel - 1, 1));
    }
  };

  // 计算可见区域
  const visibleDuration = totalDuration / zoom;

  if (compact) {
    // ===== 紧凑模式：用于底部状态栏 =====
    return (
      <div
        className="relative bg-zinc-950/95 rounded-lg border border-white/10 overflow-hidden"
        style={{ width: '100%', height: timelineHeight }}
      >
        {/* 可滚动容器 */}
        <div
          className="h-full overflow-x-auto overflow-y-hidden scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent"
          onScroll={handleScroll}
          ref={(el) => {
            if (el && scrollX !== undefined) {
              el.scrollLeft = scrollX;
            }
          }}
        >
          <div
            className="relative h-full"
            style={{ width: totalWidth, minWidth: '100%' }}
          >
            {/* 时间块（简化版） */}
            <div className="absolute inset-y-1 inset-x-0 flex items-center">
              {tracks.map((track, trackIndex) => (
                <div key={trackIndex} className="absolute inset-y-1 flex items-center">
                  {track.items.map((item, itemIndex) => {
                    const width = item.duration * scaledPixelsPerSecond;
                    const left = item.start * scaledPixelsPerSecond;
                    const config = getTrackConfig(track.type);
                    const isSelected = selectedItemId === item.id;

                    return (
                      <div
                        key={itemIndex}
                        onClick={() => onItemClick?.(item, track)}
                        className={`absolute top-1 bottom-1 rounded-sm transition-all duration-150 cursor-pointer
                          ${isSelected ? 'scale-y-125 z-20 shadow-[0_0_15px_white]' : 'hover:shadow-[0_0_12px_rgba(255,255,255,0.4)]'}`}
                        style={{
                          left: `${left}px`,
                          width: `${Math.max(width - 1, 3)}px`,
                          backgroundColor: item.color || config.color,
                          boxShadow: isSelected ? `0 0 12px white` : `0 0 6px ${item.color || config.color}50`,
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            {/* 播放头 */}
            {currentTime !== undefined && (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 z-10"
                style={{ left: `${currentTime * scaledPixelsPerSecond}px` }}
              >
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-cyan-400 rotate-45" />
              </div>
            )}
          </div>
        </div>

        {/* 缩放控制 */}
        {onZoomChange && (
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex flex-col gap-0.5 z-20">
            <button
              onClick={handleZoomIn}
              className="w-4 h-3 rounded-sm bg-zinc-800/80 border border-white/10 text-zinc-400 text-[8px] font-bold
                hover:bg-zinc-700/80 hover:text-cyan-400 transition-all"
              title="放大"
            >
              +
            </button>
            <button
              onClick={handleZoomOut}
              className="w-4 h-3 rounded-sm bg-zinc-800/80 border border-white/10 text-zinc-400 text-[8px] font-bold
                hover:bg-zinc-700/80 hover:text-cyan-400 transition-all"
              title="缩小"
            >
              -
            </button>
          </div>
        )}
      </div>
    );
  }

  // ===== 完整模式：用于审查阶段 =====
  return (
    <div
      className="relative bg-zinc-950/80 rounded-xl border border-white/5 overflow-hidden
        shadow-[0_0_40px_rgba(0,0,0,0.5)]"
      style={{ width: '100%' }}
    >
      {/* 顶部工具栏：缩放控制和显示信息 */}
      <div className="absolute top-2 right-2 z-30 flex items-center gap-2">
        {onZoomChange && (
          <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900/90 border border-white/10">
            <button
              onClick={handleZoomOut}
              className="w-6 h-6 rounded text-zinc-400 hover:text-cyan-400 hover:bg-zinc-800
                transition-all flex items-center justify-center text-lg font-bold"
              title="缩小"
            >
              -
            </button>
            <span className="text-[10px] font-mono text-zinc-500 w-8 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={handleZoomIn}
              className="w-6 h-6 rounded text-zinc-400 hover:text-cyan-400 hover:bg-zinc-800
                transition-all flex items-center justify-center text-lg font-bold"
              title="放大"
            >
              +
            </button>
          </div>
        )}
        <div className="px-2 py-1 rounded-md bg-zinc-900/90 border border-white/10">
          <span className="text-[10px] font-mono text-zinc-500">
            {totalDuration.toFixed(1)}s / {tracks.length}轨
          </span>
        </div>
      </div>

      {/* 可滚动容器 */}
      <div
        className="overflow-x-auto overflow-y-hidden scrollbar-thin scrollbar-thumb-cyan-900 scrollbar-track-transparent"
        onScroll={handleScroll}
        ref={(el) => {
          if (el && scrollX !== undefined) {
            el.scrollLeft = scrollX;
          }
        }}
      >
        <div style={{ width: totalWidth, minWidth: '100%' }}>
          {/* 赛博网格背景 */}
          <div className="absolute inset-0 opacity-5 pointer-events-none">
            <svg width={totalWidth} height="100%" className="relative">
              <defs>
                <pattern id="grid" width={scaledPixelsPerSecond} height={trackHeight + 8} patternUnits="userSpaceOnUse">
                  <path d={`M ${scaledPixelsPerSecond} 0 L 0 0 0 ${trackHeight + 8}`} fill="none" stroke="cyan" strokeWidth="0.5" />
                </pattern>
              </defs>
              <rect width={totalWidth} height="100%" fill="url(#grid)" />
            </svg>
          </div>

          {/* 轨道列表 */}
          <div className="relative space-y-2 p-2 z-10">
            {tracks.map((track, trackIndex) => {
              const config = getTrackConfig(track.type);

              return (
                <div
                  key={trackIndex}
                  className="relative rounded-lg bg-zinc-900/80 border border-white/5 overflow-hidden
                    transition-all duration-200 hover:border-white/10 group"
                  style={{ height: trackHeight }}
                >
                  {/* 轨道背景渐变 */}
                  <div className={`absolute inset-0 bg-gradient-to-r ${config.gradient} opacity-50`} />

                  {/* 轨道标签 */}
                  <div
                    className="absolute left-1.5 top-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5
                      px-2 py-1 rounded-md bg-zinc-950/90 border border-white/10
                      transition-all duration-200 group-hover:border-cyan-500/30"
                  >
                    <span className="text-sm">{config.icon}</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                      {track.label || config.label}
                    </span>
                  </div>

                  {/* 时间块 */}
                  <div className="absolute inset-y-1.5 left-24 right-1 flex items-center gap-1">
                    {track.items.map((item, itemIndex) => {
                      const width = item.duration * scaledPixelsPerSecond;
                      const left = item.start * scaledPixelsPerSecond;
                      const color = item.color || config.color;
                      const isSelected = selectedItemId === item.id;

                      return (
                        <div
                          key={itemIndex}
                          onClick={() => onItemClick?.(item, track)}
                          className={`absolute top-0.5 bottom-0.5 rounded-md transition-all duration-200 cursor-pointer
                            ${isSelected ? 'scale-y-125 z-40' : 'hover:scale-y-110 hover:z-30'}`}
                          style={{
                            left: `${left}px`,
                            width: `${Math.max(width - 3, 6)}px`,
                          }}
                          title={`${item.label || `${track.type} ${itemIndex + 1}`}: ${item.start.toFixed(1)}s - ${(item.start + item.duration).toFixed(1)}s`}
                        >
                          {/* 主单色背景 */}
                          <div
                            className="absolute inset-0 rounded-md transition-all duration-200"
                            style={{
                              backgroundColor: isSelected ? '#ffffff' : color,
                              boxShadow: isSelected 
                                ? `0 0 20px white, 0 0 40px ${color}`
                                : `0 0 8px ${color}60, inset 0 1px 0 rgba(255,255,255,0.2), inset 0 -1px 0 rgba(0,0,0,0.3)`,
                            }}
                          />

                          {/* 赛博高光 */}
                          <div className="absolute inset-0 rounded-md bg-gradient-to-b from-white/25 via-transparent to-transparent" />

                          {/* 边框 */}
                          <div className="absolute inset-0 rounded-md border border-white/15" />

                          {/* Hover 炫彩光效 */}
                          <div
                            className="absolute inset-0 rounded-md opacity-0 group-hover:opacity-100
                              transition-all duration-200 blur-sm"
                            style={{
                              background: `radial-gradient(ellipse at center, ${color}80 0%, transparent 70%)`,
                              boxShadow: `0 0 20px ${color}, 0 0 40px ${color}60`,
                            }}
                          />

                          {/* 时间标签（如果宽度足够） */}
                          {width > 60 && (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className="text-[9px] font-bold text-white/90 truncate px-1 drop-shadow-lg">
                                {item.label || `${item.duration.toFixed(1)}s`}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* 底部轨道类型指示线 */}
                  <div
                    className="absolute bottom-0 left-0 right-0 h-0.5 opacity-30"
                    style={{ backgroundColor: config.color }}
                  />
                </div>
              );
            })}
          </div>

          {/* 时间标尺 */}
          {showTimeRuler && (
            <div
              className="relative h-7 bg-zinc-900/90 border-t border-white/5 z-20"
              style={{ marginLeft: '92px', marginRight: '4px' }}
            >
              {/* 时间刻度线 */}
              {timeMarks.map((mark, i) => (
                <div
                  key={i}
                  className="absolute top-0 bottom-0 flex flex-col items-center"
                  style={{ left: `${mark.time * scaledPixelsPerSecond}px` }}
                >
                  {/* 刻度线 */}
                  <div
                    className={`w-px ${mark.major ? 'h-3 bg-zinc-500' : 'h-2 bg-zinc-700'} mt-0.5`}
                  />
                  {/* 时间标签 */}
                  {mark.label && (
                    <span
                      className={`absolute text-[10px] font-mono mt-1
                        ${mark.major ? 'text-cyan-400 font-bold' : 'text-zinc-600'}`}
                    >
                      {mark.label}
                    </span>
                  )}
                </div>
              ))}

              {/* 播放头 */}
              {currentTime !== undefined && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 z-30"
                  style={{ left: `${currentTime * scaledPixelsPerSecond}px` }}
                >
                  {/* 播放头三角 */}
                  <div
                    className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0
                      border-l-[6px] border-l-transparent
                      border-r-[6px] border-r-transparent
                      border-t-[8px] border-t-cyan-400"
                  />
                  {/* 发光效果 */}
                  <div
                    className="absolute -left-1 top-0 bottom-0 w-2 bg-cyan-400/20 blur-sm"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 底部装饰线 */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent" />

      {/* 右上角装饰 */}
      <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-cyan-500/20 rounded-tr-xl" />
      <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-cyan-500/20 rounded-bl-xl" />
    </div>
  );
}
