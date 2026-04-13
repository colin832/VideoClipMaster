'use client';

import {
  Check,
  XCircle,
  FolderOpen,
  Play,
  ThumbsUp,
  ThumbsDown,
  BrainCircuit,
  AlertTriangle,
} from 'lucide-react';
import type { TaskResult } from '@/lib/store';

interface ResultPanelProps {
  result: TaskResult | null;
  onReset: () => void;
  onFeedback: (rating: 'like' | 'dislike') => void;
}

export default function ResultPanel({ result, onReset, onFeedback }: ResultPanelProps) {
  if (!result) return null;

  if (result.error) {
    return (
      <div className="p-6 rounded-2xl bg-red-500/5 border border-red-500/20">
        <div className="flex items-start gap-4">
          <XCircle className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-base font-bold text-red-400">任务异常</h3>
            <p className="text-sm text-red-300/80 mt-2">{result.error}</p>
            <button
              onClick={onReset}
              className="mt-4 text-sm text-zinc-500 hover:text-cyan-400 transition-colors underline underline-offset-4"
            >
              重新开始任务
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Check className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-bold text-emerald-400">剪辑完成</h3>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onFeedback('like')}
            className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all"
            title="满意"
          >
            <ThumbsUp className="w-4 h-4 text-emerald-400" />
          </button>
          <button
            onClick={() => onFeedback('dislike')}
            className="p-2 rounded-xl bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 transition-all"
            title="不满意"
          >
            <ThumbsDown className="w-4 h-4 text-red-400" />
          </button>
        </div>
      </div>

      {/* Draft path */}
      {result.draftPath && (
        <div className="space-y-3">
          <p className="text-xs text-zinc-500">
            草稿路径: <span className="text-zinc-300 font-mono ml-1">{result.draftPath}</span>
          </p>
          <div className="flex gap-3">
            <a
              href={`file://${result.draftPath}`}
              target="_blank"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all text-sm text-emerald-400"
            >
              <FolderOpen className="w-4 h-4" />
              打开文件夹
            </a>
            <button
              onClick={() => {
                fetch('/api/run', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'open_in_jianying', draftPath: result.draftPath }),
                });
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 hover:bg-cyan-500/20 transition-all text-sm text-cyan-400"
            >
              <Play className="w-4 h-4" />
              在剪映中打开
            </button>
          </div>
        </div>
      )}

      {/* Quality score */}
      {result.qualityScore !== undefined && (
        <div className="flex items-center gap-4">
          <span className="text-xs text-zinc-500">质量评分:</span>
          <span className={`text-lg font-bold ${
            result.qualityScore >= 80 ? 'text-emerald-400' :
            result.qualityScore >= 60 ? 'text-amber-400' :
            'text-red-400'
          }`}>
            {result.qualityScore}
          </span>
        </div>
      )}

      {/* Quality issues */}
      {result.qualityIssues && result.qualityIssues.length > 0 && (
        <div className="space-y-2">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">质量报告</span>
          {result.qualityIssues.map((issue, idx) => (
            <div key={idx} className="flex items-start gap-2 text-sm">
              {issue.severity === 'error' ? (
                <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <span className={issue.severity === 'error' ? 'text-red-300' : 'text-amber-300'}>
                {issue.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Style learned */}
      {result.styleLearned && (
        <p className="text-xs text-cyan-400 flex items-center gap-2">
          <BrainCircuit className="w-3 h-3" />
          风格特征已学习并存入记忆库
        </p>
      )}

      {/* Reset */}
      <button
        onClick={onReset}
        className="text-sm text-zinc-500 hover:text-cyan-400 transition-colors underline underline-offset-4"
      >
        开始新任务
      </button>
    </div>
  );
}
