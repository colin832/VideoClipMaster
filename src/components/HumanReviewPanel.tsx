'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Pencil,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Film,
  Palette,
  ListOrdered,
  Mic,
  Scissors,
  Sparkles,
  Image,
  Save,
  AlertTriangle,
} from 'lucide-react';

export interface ReviewItem {
  id: string;
  category: 'video' | 'template' | 'subtitle' | 'silence' | 'keyword' | 'material' | 'style' | 'cover';
  title: string;
  description: string;
  aiResult: string;
  status: 'pending' | 'approved' | 'corrected' | 'rejected';
  correctedValue?: string;
  severity?: 'info' | 'warning' | 'error';
}

interface HumanReviewPanelProps {
  items: ReviewItem[];
  onApprove: (id: string) => void;
  onCorrect: (id: string, value: string) => void;
  onReject: (id: string) => void;
  onUpdateKnowledgeBase: () => void;
  isUpdating?: boolean;
}

const CategoryIcon = ({ category }: { category: ReviewItem['category'] }) => {
  const cls = 'w-4 h-4';
  switch (category) {
    case 'video':
      return <Film className={`${cls} text-cyan-400`} />;
    case 'template':
      return <Palette className={`${cls} text-purple-400`} />;
    case 'subtitle':
      return <ListOrdered className={`${cls} text-amber-400`} />;
    case 'silence':
      return <Mic className={`${cls} text-zinc-400`} />;
    case 'keyword':
      return <Sparkles className={`${cls} text-pink-400`} />;
    case 'material':
      return <Scissors className={`${cls} text-orange-400`} />;
    case 'style':
      return <Palette className={`${cls} text-indigo-400`} />;
    case 'cover':
      return <Image className={`${cls} text-emerald-400`} />;
    default:
      return <CheckCircle2 className={`${cls} text-zinc-400`} />;
  }
};

const StatusBadge = ({ status }: { status: ReviewItem['status'] }) => {
  switch (status) {
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-bold text-emerald-400 uppercase tracking-widest">
          <CheckCircle2 className="w-3 h-3" />
          通过
        </span>
      );
    case 'corrected':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-[10px] font-bold text-amber-400 uppercase tracking-widest">
          <Pencil className="w-3 h-3" />
          已修正
        </span>
      );
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-[10px] font-bold text-red-400 uppercase tracking-widest">
          <RotateCcw className="w-3 h-3" />
          打回
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-zinc-800/50 border border-white/5 text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
          待审
        </span>
      );
  }
};

export default function HumanReviewPanel({
  items,
  onApprove,
  onCorrect,
  onReject,
  onUpdateKnowledgeBase,
  isUpdating,
}: HumanReviewPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const approvedCount = items.filter((i) => i.status === 'approved').length;
  const correctedCount = items.filter((i) => i.status === 'corrected').length;
  const rejectedCount = items.filter((i) => i.status === 'rejected').length;
  const pendingCount = items.filter((i) => i.status === 'pending').length;
  const allReviewed = pendingCount === 0;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startEdit = (item: ReviewItem) => {
    setEditingId(item.id);
    setEditValue(item.correctedValue || item.aiResult);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditValue('');
  };

  const submitEdit = (id: string) => {
    if (editValue.trim()) {
      onCorrect(id, editValue.trim());
    }
    cancelEdit();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h2 className="text-[13px] font-bold text-zinc-200">AI 分析结果</h2>
            <p className="text-[10px] text-zinc-500">请逐项审查并给出判断</p>
          </div>
        </div>

        {/* Summary badges */}
        <div className="flex gap-2">
          {[
            { label: '通过', count: approvedCount, color: 'emerald' },
            { label: '修正', count: correctedCount, color: 'amber' },
            { label: '打回', count: rejectedCount, color: 'red' },
          ].map(({ label, count, color }) => (
            <span
              key={label}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest
                bg-${color}-500/10 border border-${color}-500/20 text-${color}-400`}
            >
              {label} {count}
            </span>
          ))}
        </div>
      </div>

      {/* Review items */}
      <div className="space-y-3">
        {items.map((item) => {
          const isExpanded = expandedIds.has(item.id);
          const isEditing = editingId === item.id;

          return (
            <div
              key={item.id}
              className={`rounded-2xl border transition-all overflow-hidden ${
                item.status === 'approved'
                  ? 'bg-emerald-500/5 border-emerald-500/15'
                  : item.status === 'corrected'
                    ? 'bg-amber-500/5 border-amber-500/15'
                    : item.status === 'rejected'
                      ? 'bg-red-500/5 border-red-500/15'
                      : 'bg-zinc-900/40 border-white/5 hover:border-white/10'
              }`}
            >
              {/* Item header */}
              <div
                className="flex items-center gap-3 p-4 cursor-pointer"
                onClick={() => toggleExpand(item.id)}
              >
                <CategoryIcon category={item.category} />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-zinc-200">{item.title}</p>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5 truncate">{item.description}</p>
                </div>

                {isExpanded ? (
                  <ChevronUp className="w-4 h-4 text-zinc-600 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-zinc-600 shrink-0" />
                )}
              </div>

              {/* Expanded content */}
              {isExpanded && (
                <div className="px-4 pb-4 space-y-4 border-t border-white/5 pt-4">
                  {/* AI result */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest">
                      AI 识别结果
                    </span>
                    <p className="text-sm text-zinc-300 bg-zinc-950/50 rounded-xl p-3 font-mono">
                      {item.aiResult}
                    </p>
                  </div>

                  {/* Corrected value */}
                  {item.status === 'corrected' && item.correctedValue && (
                    <div className="space-y-2">
                      <span className="text-[10px] font-bold text-amber-600 uppercase tracking-widest">
                        已修正为
                      </span>
                      <p className="text-sm text-amber-300 bg-amber-950/20 rounded-xl p-3 font-mono">
                        {item.correctedValue}
                      </p>
                    </div>
                  )}

                  {/* Action buttons (only when pending) */}
                  {item.status === 'pending' && (
                    <div className="flex gap-3 pt-2">
                      {/* Approve */}
                      <button
                        onClick={() => onApprove(item.id)}
                        className="flex-1 flex items-center justify-center gap-2 h-11 rounded-xl
                          bg-emerald-500/10 border border-emerald-500/20
                          hover:bg-emerald-500/20 hover:border-emerald-500/30
                          text-sm font-bold text-emerald-400 transition-all"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        通过
                      </button>

                      {/* Edit / Correct */}
                      {isEditing ? (
                        <div className="flex-1 flex gap-2">
                          <input
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') submitEdit(item.id);
                              if (e.key === 'Escape') cancelEdit();
                            }}
                            placeholder="输入修正值..."
                            className="flex-1 h-11 bg-zinc-900 border border-amber-500/30 rounded-xl px-4
                              text-sm font-mono text-zinc-200 focus:border-amber-500/50 outline-none"
                            autoFocus
                          />
                          <button
                            onClick={() => submitEdit(item.id)}
                            className="h-11 px-4 rounded-xl bg-amber-500/10 border border-amber-500/20
                              hover:bg-amber-500/20 text-sm font-bold text-amber-400 transition-all"
                          >
                            确认
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="h-11 px-4 rounded-xl bg-zinc-800 border border-white/5
                              hover:border-white/10 text-sm font-bold text-zinc-400 transition-all"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => startEdit(item)}
                          className="flex-1 flex items-center justify-center gap-2 h-11 rounded-xl
                            bg-amber-500/10 border border-amber-500/20
                            hover:bg-amber-500/20 hover:border-amber-500/30
                            text-sm font-bold text-amber-400 transition-all"
                        >
                          <Pencil className="w-4 h-4" />
                          修正
                        </button>
                      )}

                      {/* Reject */}
                      <button
                        onClick={() => onReject(item.id)}
                        className="flex-1 flex items-center justify-center gap-2 h-11 rounded-xl
                          bg-red-500/10 border border-red-500/20
                          hover:bg-red-500/20 hover:border-red-500/30
                          text-sm font-bold text-red-400 transition-all"
                      >
                        <RotateCcw className="w-4 h-4" />
                        打回
                      </button>
                    </div>
                  )}

                  {/* Already reviewed - show action */}
                  {item.status !== 'pending' && (
                    <button
                      onClick={() => onApprove(item.id)}
                      className="text-[11px] text-zinc-600 hover:text-cyan-400 transition-colors underline underline-offset-2"
                    >
                      重新审查
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Update knowledge base button */}
      {allReviewed && (
        <button
          onClick={onUpdateKnowledgeBase}
          disabled={isUpdating}
          className="w-full h-14 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600
            hover:shadow-[0_0_30px_rgba(6,182,212,0.2)]
            disabled:opacity-50 disabled:cursor-not-allowed
            flex items-center justify-center gap-3 text-sm font-bold uppercase tracking-widest
            transition-all"
        >
          {isUpdating ? (
            <>
              <div className="w-4 h-4 border-2 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin" />
              知识库更新中...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              修正已确认，更新知识库
            </>
          )}
        </button>
      )}

      {!allReviewed && (
        <p className="text-center text-[11px] text-zinc-600 italic">
          {pendingCount} 项待审查，请完成所有项后再更新知识库
        </p>
      )}
    </div>
  );
}
