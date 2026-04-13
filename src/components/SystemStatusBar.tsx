'use client';

import { Activity, Zap, Database, Wifi } from 'lucide-react';

interface SystemStatusBarProps {
  sisterState: string;
}

export default function SystemStatusBar({ sisterState }: SystemStatusBarProps) {
  return (
    <footer className="h-10 px-6 border-t border-white/5 bg-[#09090b] flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-zinc-600">
      <div className="flex items-center gap-6">
        {/* Neural Link Status */}
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${sisterState === 'idle' ? 'bg-zinc-700' : 'bg-cyan-500 animate-pulse'}`} />
          <span>Neural Link: {sisterState === 'idle' ? 'STANDBY' : 'ACTIVE'}</span>
        </div>

        {/* Matrix Status */}
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-zinc-800" />
          <span>Matrix: SUPREME</span>
        </div>

        {/* Pipeline Status */}
        <div className="flex items-center gap-2">
          <Activity className="w-3 h-3 text-zinc-600" />
          <span>Pipeline: READY</span>
        </div>
      </div>

      <div className="flex items-center gap-6">
        {/* System indicators */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <Database className="w-3 h-3 text-zinc-700" />
            <span className="text-zinc-700">Memory: OK</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Zap className="w-3 h-3 text-zinc-700" />
            <span className="text-zinc-700">Power: OK</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Wifi className="w-3 h-3 text-zinc-700" />
            <span className="text-zinc-700">Sync: OK</span>
          </div>
        </div>

        {/* Copyright */}
        <div className="text-zinc-700">
          MATRIX SYNC &copy; 2026
        </div>
      </div>
    </footer>
  );
}
