'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FileText,
  Sparkles,
  Volume2,
  Clock,
  Type,
  Image,
  Music,
  Copy,
  Check,
} from 'lucide-react';
import type { ReviewResult, ReviewSuggestion } from '@/lib/director/auto_reviewer';
import type { CompactReport, ReviewReport } from '@/lib/director/review_report';

interface ReviewReportProps {
  /** 自审结果 */
  result: ReviewResult;
  /** 可选的预生成报告 */
  report?: ReviewReport;
  /** 是否显示详细信息（默认展开） */
  expanded?: boolean;
  /** 是否显示操作按钮 */
  showActions?: boolean;
  /** 紧凑模式 */
  compact?: boolean;
  /** 自定义类名 */
  className?: string;
}

export default function ReviewReportComponent({
  result,
  report,
  expanded = false,
  showActions = true,
  compact = false,
  className = '',
}: ReviewReportProps) {
  const [isExpanded, setIsExpanded] = useState(expanded);
  const [copied, setCopied] = useState(false);

  const compactReport: CompactReport = report
    ? {
        score: report.overallScore,
        passed: report.passed,
        issueCount: report.issues.length,
        errorCount: report.issues.filter(i => i.severity === 'error').length,
        warningCount: report.issues.filter(i => i.severity === 'warning').length,
        topIssues: report.issues.slice(0, 5).map(i => ({
          severity: i.severity,
          message: i.message,
          location: i.location,
        })),
        summary: report.summary,
      }
    : {
        score: result.score,
        passed: result.passed,
        issueCount: result.issues.length,
        errorCount: result.issues.filter(i => i.severity === 'error').length,
        warningCount: result.issues.filter(i => i.severity === 'warning').length,
        topIssues: result.issues.slice(0, 5).map(i => ({
          severity: i.severity,
          message: i.message,
          location: i.location,
        })),
        summary: '',
      };

  // 紧凑模式渲染
  if (compact) {
    return (
      <CompactReviewReport
        result={compactReport}
        className={className}
      />
    );
  }

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-emerald-400';
    if (score >= 75) return 'text-cyan-400';
    if (score >= 60) return 'text-amber-400';
    return 'text-red-400';
  };

  const getScoreBg = (score: number) => {
    if (score >= 90) return 'bg-emerald-500/10 border-emerald-500/20';
    if (score >= 75) return 'bg-cyan-500/10 border-cyan-500/20';
    if (score >= 60) return 'bg-amber-500/10 border-amber-500/20';
    return 'bg-red-500/10 border-red-500/20';
  };

  const getDimensionIcon = (dimension: string) => {
    switch (dimension) {
      case 'subtitle':
        return <Type className="w-4 h-4" />;
      case 'style':
        return <Image className="w-4 h-4" />;
      case 'sticker':
        return <Sparkles className="w-4 h-4" />;
      case 'audio':
        return <Music className="w-4 h-4" />;
      case 'duration':
        return <Clock className="w-4 h-4" />;
      default:
        return <FileText className="w-4 h-4" />;
    }
  };

  const getDimensionLabel = (dimension: string) => {
    const labels: Record<string, string> = {
      subtitle: '字幕',
      style: '样式',
      sticker: '贴纸',
      audio: '音效',
      duration: '时长',
    };
    return labels[dimension] || dimension;
  };

  const handleCopyMarkdown = async () => {
    if (!report) return;

    const { toMarkdownReport } = await import('@/lib/director/review_report');
    const markdown = toMarkdownReport(report);
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`rounded-2xl border ${getScoreBg(result.score)} ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3">
          {result.passed ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
          ) : (
            <XCircle className="w-6 h-6 text-red-400" />
          )}
          <div>
            <h3 className={`text-base font-bold ${result.passed ? 'text-emerald-400' : 'text-red-400'}`}>
              {result.passed ? '自审通过' : '自审未通过'}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              {report?.generatedAt?.toLocaleString('zh-CN') || new Date().toLocaleString('zh-CN')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Score */}
          <div className="text-right">
            <span className={`text-2xl font-bold ${getScoreColor(result.score)}`}>
              {result.score}
            </span>
            <span className="text-sm text-zinc-500">/100</span>
          </div>

          {/* Expand/Collapse */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 rounded-xl hover:bg-white/5 transition-colors"
          >
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-zinc-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400" />
            )}
          </button>
        </div>
      </div>

      {/* Issue summary */}
      <div className="px-4 pb-3 flex items-center gap-4">
        {compactReport.errorCount > 0 && (
          <span className="flex items-center gap-1.5 text-sm text-red-400">
            <XCircle className="w-3.5 h-3.5" />
            {compactReport.errorCount} 个错误
          </span>
        )}
        {compactReport.warningCount > 0 && (
          <span className="flex items-center gap-1.5 text-sm text-amber-400">
            <AlertTriangle className="w-3.5 h-3.5" />
            {compactReport.warningCount} 个警告
          </span>
        )}
        {compactReport.errorCount === 0 && compactReport.warningCount === 0 && (
          <span className="flex items-center gap-1.5 text-sm text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            无问题
          </span>
        )}
      </div>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-white/5 px-4 py-4 space-y-4">
          {/* Dimension scores */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest">
              维度评分
            </h4>
            <div className="grid grid-cols-5 gap-2">
              {(Object.entries(result.dimensionScores) as [keyof typeof result.dimensionScores, number][]).map(
                ([dimension, score]) => {
                  const dimScore = typeof score === 'number' ? score : 0;
                  return (
                    <div
                      key={dimension}
                      className={`rounded-xl p-3 text-center ${getScoreBg(dimScore)}`}
                    >
                      <div className="flex justify-center mb-1">
                        <span className={getScoreColor(dimScore)}>
                          {getDimensionIcon(dimension)}
                        </span>
                      </div>
                      <div className={`text-lg font-bold ${getScoreColor(dimScore)}`}>
                        {dimScore}
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">
                        {getDimensionLabel(dimension)}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {/* Issues list */}
          {result.issues.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest">
                问题列表
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {result.issues.map((issue, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 text-sm p-2 rounded-lg bg-white/5"
                  >
                    {issue.severity === 'error' ? (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={
                        issue.severity === 'error' ? 'text-red-300' : 'text-amber-300'
                      }>
                        {issue.message}
                      </p>
                      {issue.location && (
                        <p className="text-xs text-zinc-500 mt-0.5 font-mono">
                          {issue.location}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Suggestions */}
          {result.suggestions.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-widest">
                改进建议
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {result.suggestions.map((suggestion, idx) => (
                  <SuggestionItem key={idx} suggestion={suggestion} />
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          {showActions && report && (
            <div className="flex items-center gap-3 pt-2 border-t border-white/5">
              <button
                onClick={handleCopyMarkdown}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-sm text-zinc-300"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copied ? '已复制' : '复制报告'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ===== 子组件 =====

interface CompactReviewReportProps {
  result: CompactReport;
  className?: string;
}

function CompactReviewReport({ result, className = '' }: CompactReviewReportProps) {
  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-emerald-400';
    if (score >= 75) return 'text-cyan-400';
    if (score >= 60) return 'text-amber-400';
    return 'text-red-400';
  };

  return (
    <div className={`flex items-center gap-4 ${className}`}>
      {/* Score badge */}
      <div className={`flex items-center gap-2 px-3 py-2 rounded-xl ${
        result.passed ? 'bg-emerald-500/10' : 'bg-red-500/10'
      }`}>
        {result.passed ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        ) : (
          <XCircle className="w-4 h-4 text-red-400" />
        )}
        <span className={`text-lg font-bold ${getScoreColor(result.score)}`}>
          {result.score}
        </span>
      </div>

      {/* Summary */}
      <div className="flex-1 min-w-0">
        <p className="text-sm text-zinc-300 truncate">
          {result.summary || (result.passed ? 'AI 自审通过' : '存在质量问题')}
        </p>
        <div className="flex items-center gap-3 mt-1">
          {result.errorCount > 0 && (
            <span className="text-xs text-red-400 flex items-center gap-1">
              <XCircle className="w-3 h-3" />
              {result.errorCount}
            </span>
          )}
          {result.warningCount > 0 && (
            <span className="text-xs text-amber-400 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {result.warningCount}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

interface SuggestionItemProps {
  suggestion: ReviewSuggestion;
}

function SuggestionItem({ suggestion }: SuggestionItemProps) {
  const priorityColors = {
    high: 'text-red-400',
    medium: 'text-amber-400',
    low: 'text-cyan-400',
  };

  const priorityIcons = {
    high: '▲',
    medium: '●',
    low: '○',
  };

  return (
    <div className="flex items-start gap-2 text-sm p-2 rounded-lg bg-white/5">
      <span className={`${priorityColors[suggestion.priority]} shrink-0 mt-0.5`}>
        {priorityIcons[suggestion.priority]}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-zinc-300">{suggestion.message}</p>
        <div className="flex items-center gap-2 mt-1">
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${
            suggestion.priority === 'high' ? 'bg-red-500/20 text-red-400' :
            suggestion.priority === 'medium' ? 'bg-amber-500/20 text-amber-400' :
            'bg-cyan-500/20 text-cyan-400'
          }`}>
            {suggestion.priority === 'high' ? '高优先级' :
             suggestion.priority === 'medium' ? '中优先级' : '低优先级'}
          </span>
          {suggestion.autoFixable && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
              可自动修复
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ===== 便捷函数 =====

/**
 * 创建紧凑的问题列表展示
 */
export function ReviewIssueList({ issues }: { issues: ReviewReport['issues'] }) {
  const [showAll, setShowAll] = useState(false);
  const displayIssues = showAll ? issues : issues.slice(0, 3);

  return (
    <div className="space-y-2">
      {displayIssues.map((issue, idx) => (
        <div key={idx} className="flex items-start gap-2 text-sm">
          {issue.severity === 'error' ? (
            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <p className={issue.severity === 'error' ? 'text-red-300' : 'text-amber-300'}>
              {issue.message}
            </p>
            {issue.location && (
              <p className="text-xs text-zinc-500 mt-0.5 font-mono">{issue.location}</p>
            )}
            {issue.count > 1 && (
              <p className="text-xs text-zinc-500 mt-0.5">共 {issue.count} 处</p>
            )}
          </div>
        </div>
      ))}

      {issues.length > 3 && !showAll && (
        <button
          onClick={() => setShowAll(true)}
          className="text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
        >
          查看全部 {issues.length} 个问题
        </button>
      )}
    </div>
  );
}
