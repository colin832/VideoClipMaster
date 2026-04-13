'use client';

import { ArrowRight, Loader2 } from 'lucide-react';

interface ExecuteButtonProps {
  isProcessing: boolean;
  disabled: boolean;
  onClick: () => void;
}

export default function ExecuteButton({ isProcessing, disabled, onClick }: ExecuteButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || isProcessing}
      className={`
        w-full h-20 rounded-2xl relative overflow-hidden transition-all duration-500 active:scale-[0.98]
        ${isProcessing
          ? 'bg-zinc-800 cursor-not-allowed'
          : disabled
            ? 'bg-zinc-800/50 text-zinc-600 cursor-not-allowed'
            : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:shadow-[0_0_40px_rgba(6,182,212,0.25)] hover:scale-[1.01]'
        }
      `}
    >
      {/* Shimmer effect when not processing */}
      {!isProcessing && !disabled && (
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full animate-[shimmer_2s_infinite]" />
      )}

      {/* Content */}
      <div className="relative z-10 flex items-center justify-center gap-4">
        {isProcessing ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            <span className="text-base font-bold text-zinc-400 uppercase tracking-[0.3em]">
              双生协同重构中...
            </span>
          </>
        ) : (
          <>
            <span className="text-lg font-bold uppercase tracking-[0.4em]">
              {disabled ? '填写必要信息' : '启动剪辑'}
            </span>
            <ArrowRight className={`w-5 h-5 ${disabled ? 'text-zinc-600' : ''}`} />
          </>
        )}
      </div>

      <style jsx>{`
        @keyframes shimmer {
          100% {
            transform: translateX(200%);
          }
        }
      `}</style>
    </button>
  );
}
