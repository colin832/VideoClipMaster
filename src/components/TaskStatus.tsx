'use client';

import { Check, Brain, Loader2 } from 'lucide-react';
import type { Step } from '@/lib/store';

interface TaskStatusProps {
  steps: Step[];
  sisterState: string;
  logContent: string;
}

export default function TaskStatus({ steps, sisterState, logContent }: TaskStatusProps) {
  const getStepIcon = (status: Step['status']) => {
    switch (status) {
      case 'completed':
        return (
          <div className="w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center shadow-[0_0_8px_rgba(16,185,129,0.3)]">
            <Check className="w-2.5 h-2.5 text-emerald-400" />
          </div>
        );
      case 'running':
        return (
          <div className="relative">
            <div className="w-4 h-4 rounded-full bg-cyan-500/20 border border-cyan-500/50 flex items-center justify-center animate-pulse shadow-[0_0_12px_rgba(6,182,212,0.4)]">
              <Loader2 className="w-2.5 h-2.5 text-cyan-400 animate-spin" />
            </div>
          </div>
        );
      case 'failed':
        return (
          <div className="w-4 h-4 rounded-full bg-red-500/20 border border-red-500/50 flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
          </div>
        );
      default:
        return (
          <div className="w-4 h-4 rounded-full border border-zinc-700 bg-zinc-900/50" />
        );
    }
  };

  const getHarnessIcon = (status: Step['status']) => {
    return (
      <div className={`w-5 h-5 rounded-lg flex items-center justify-center transition-all duration-500 ${
        status === 'running' 
          ? 'bg-gradient-to-br from-purple-500/20 to-cyan-500/20 border border-cyan-400/50 shadow-[0_0_15px_rgba(6,182,212,0.3)]'
          : status === 'completed'
          ? 'bg-emerald-500/10 border border-emerald-500/30'
          : 'bg-zinc-900/50 border border-zinc-800'
      }`}>
        <Brain className={`w-3 h-3 ${
          status === 'running' ? 'text-cyan-400' : 
          status === 'completed' ? 'text-emerald-400' : 'text-zinc-600'
        }`} />
      </div>
    );
  };

  const getStatusLabel = (status: Step['status']) => {
    switch (status) {
      case 'completed':
        return '已完成';
      case 'running':
        return '执行中...';
      case 'failed':
        return '异常';
      default:
        return '待执行';
    }
  };

  return (
    <div className="bg-zinc-900/60 p-6 rounded-2xl border border-white/5">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-2 h-2 rounded-full ${
            sisterState === 'executing' ? 'bg-cyan-500 animate-pulse' :
            sisterState === 'planning' ? 'bg-amber-500 animate-pulse' :
            sisterState === 'finished' ? 'bg-emerald-500' :
            sisterState === 'waiting_auth' ? 'bg-amber-400' :
            'bg-zinc-500'
          }`} />
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">
            {sisterState === 'idle' ? '待命中' :
             sisterState === 'planning' ? '规划中' :
             sisterState === 'executing' ? '执行中' :
             sisterState === 'waiting_auth' ? '等待授权' :
             sisterState === 'finished' ? '已完成' : '未知'}
          </span>
        </div>
        <span className="text-[10px] font-bold text-zinc-600 uppercase italic">
          {steps.filter(s => s.status === 'completed').length}/{steps.length} 步骤
        </span>
      </div>

      {/* Log output */}
      <div className="p-4 rounded-xl bg-zinc-950/50 border border-white/5 mb-6">
        <p className="text-[11px] text-cyan-400/80 font-medium leading-relaxed">{logContent}</p>
      </div>

      {/* Steps timeline */}
      <div className="space-y-0 relative">
        <h3 className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest mb-4 pb-3 border-b border-white/5">
          处理流水线
        </h3>

        {steps.map((step, idx) => (
          <div key={step.id} className="relative flex gap-4 pb-8 last:pb-0">
            {/* Connector line */}
            {idx !== steps.length - 1 && (
              <div className={`absolute left-[7px] top-6 w-px h-full ${
                step.status === 'completed' || step.status === 'running'
                  ? 'bg-gradient-to-b from-cyan-500/50 via-zinc-800 to-transparent'
                  : 'bg-transparent border-l border-dashed border-zinc-800'
              }`} />
            )}

            {/* Step dot */}
            <div className={`z-10 ${step.id === 99 ? 'mt-0' : 'mt-1'}`}>
              {step.id === 99 ? getHarnessIcon(step.status) : getStepIcon(step.status)}
            </div>

            {/* Step content */}
            <div className={`flex-1 ${step.id === 99 ? '-mt-1.2' : '-mt-0.5'}`}>
              <div className="flex items-center gap-2">
                <p className={`text-sm font-bold ${
                  step.id === 99 ? 'text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400 font-black' :
                  step.status === 'pending' ? 'text-zinc-600' :
                  step.status === 'failed' ? 'text-red-400' :
                  'text-zinc-200'
                }`}>
                  {step.name}
                </p>
                {step.id === 99 && (
                   <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 font-bold uppercase tracking-widest animate-pulse">
                     Agent Harness
                   </span>
                )}
              </div>
              <p className={`text-[10px] font-medium mt-1 leading-relaxed ${
                step.status === 'completed' ? 'text-emerald-500/70' :
                step.status === 'running' ? 'text-cyan-500/70' :
                step.status === 'failed' ? 'text-red-500/70' :
                'text-zinc-700'
              }`}>
                {step.message || getStatusLabel(step.status)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
