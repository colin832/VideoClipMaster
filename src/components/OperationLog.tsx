'use client';

import { useRef, useEffect } from 'react';
import { Terminal, Clock } from 'lucide-react';

interface LogEntry {
  timestamp: Date;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

interface OperationLogProps {
  logs: LogEntry[];
  currentLog?: string;
}

export default function OperationLog({ logs, currentLog }: OperationLogProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, currentLog]);

  const getLevelColor = (level: LogEntry['level']) => {
    switch (level) {
      case 'success':
        return 'text-emerald-400';
      case 'warning':
        return 'text-amber-400';
      case 'error':
        return 'text-red-400';
      default:
        return 'text-zinc-400';
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  };

  return (
    <div className="bg-zinc-900/60 rounded-2xl border border-white/5 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
        <div className="flex items-center gap-3">
          <Terminal className="w-4 h-4 text-zinc-500" />
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">
            操作日志
          </span>
        </div>
        <div className="flex items-center gap-2 text-zinc-600">
          <Clock className="w-3 h-3" />
          <span className="text-[10px] font-medium">{new Date().toLocaleDateString('zh-CN')}</span>
        </div>
      </div>

      {/* Log content */}
      <div
        ref={scrollRef}
        className="h-48 overflow-y-auto p-4 font-mono text-[11px] leading-relaxed"
      >
        {logs.length === 0 && !currentLog ? (
          <p className="text-zinc-600 italic">等待系统日志...</p>
        ) : (
          <>
            {logs.map((log, idx) => (
              <div key={idx} className="flex gap-3 mb-2">
                <span className="text-zinc-600 shrink-0">[{formatTime(log.timestamp)}]</span>
                <span className={`${getLevelColor(log.level)}`}>{log.message}</span>
              </div>
            ))}
            {currentLog && (
              <div className="flex gap-3 mb-2">
                <span className="text-cyan-500 shrink-0 animate-pulse">[{formatTime(new Date())}]</span>
                <span className="text-cyan-400">{currentLog}</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
