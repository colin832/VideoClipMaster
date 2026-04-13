'use client';

import { Command, Smartphone, Cpu, Gauge, User, LogOut } from 'lucide-react';
import { useDirectorStore } from '@/lib/store';
import { SYSTEM_VERSION } from '@/lib/constants';

interface HeaderProps {
  mobileLinked: boolean;
  xp: number;
}

export default function Header({ mobileLinked, xp }: HeaderProps) {
  const { currentUser, authToken, setUser } = useDirectorStore();

  const handleLogout = () => {
    setUser(null, null);
  };

  return (
    <header className="h-16 border-b border-white/5 bg-[#09090b]/80 backdrop-blur-xl px-8 flex items-center justify-between sticky top-0 z-50">
      {/* Logo & Title */}
      <div className="flex items-center gap-5">
        <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-cyan-500/20 rotate-3">
          <Command className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-[14px] font-black tracking-widest uppercase flex items-center gap-2">
            途星剪辑台 <span className="text-cyan-500">{SYSTEM_VERSION}</span>
          </h1>
          <div className="flex items-center gap-2 mt-0.5">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-[0.3em]">Neural Bridge Active</span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-6">
        {/* CPU indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900/50 border border-white/5">
          <Cpu className="w-3 h-3 text-zinc-500" />
          <span className="text-[10px] font-bold text-zinc-400">CPU</span>
          <span className="text-[10px] font-black text-cyan-400">24%</span>
        </div>

        {/* Performance indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900/50 border border-white/5">
          <Gauge className="w-3 h-3 text-zinc-500" />
          <span className="text-[10px] font-bold text-zinc-400">PERF</span>
          <span className="text-[10px] font-black text-emerald-400">OPT</span>
        </div>

        {/* Mobile status */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all ${
          mobileLinked
            ? 'bg-cyan-500/5 border-cyan-500/20 text-cyan-400'
            : 'bg-red-500/5 border-red-500/20 text-red-400'
        }`}>
          <Smartphone className="w-3 h-3" />
          <span className="text-[10px] font-bold uppercase">{mobileLinked ? '已接入' : '未连接'}</span>
        </div>

        {/* XP */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900/50 border border-white/5">
          <span className="text-[10px] font-bold text-zinc-500 uppercase">XP</span>
          <span className="text-[10px] font-black text-amber-400">{xp.toLocaleString()}</span>
        </div>

        {/* User status */}
        {currentUser ? (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-500/5 border border-cyan-500/20">
            <User className="w-3 h-3 text-cyan-400" />
            <span className="text-[10px] font-bold text-cyan-400">{currentUser.username}</span>
            <button onClick={handleLogout} className="ml-1 hover:text-red-400 transition-colors">
              <LogOut className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900/50 border border-white/5">
            <User className="w-3 h-3 text-zinc-500" />
            <span className="text-[10px] font-bold text-zinc-500">未登录</span>
          </div>
        )}
      </div>
    </header>
  );
}
