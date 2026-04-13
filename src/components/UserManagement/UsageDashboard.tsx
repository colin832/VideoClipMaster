'use client';

import { useState, useEffect } from 'react';
import { BarChart3, Key, Zap } from 'lucide-react';

interface UsageData {
  todayUsed: number;
  dailyLimit: number;
  activeKey: string | null;
  keyPool: Array<{ id: string; label: string; enabled: boolean }>;
}

interface UsageDashboardProps {
  token: string;
}

export default function UsageDashboard({ token }: UsageDashboardProps) {
  const [usage, setUsage] = useState<UsageData>({
    todayUsed: 0,
    dailyLimit: 10000,
    activeKey: null,
    keyPool: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUsage();
    const interval = setInterval(fetchUsage, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, [token]);

  const fetchUsage = async () => {
    try {
      const res = await fetch('/api/user/usage', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUsage(data);
      }
    } catch {
      // Silently fail, use defaults
    } finally {
      setLoading(false);
    }
  };

  const percentage = Math.min((usage.todayUsed / usage.dailyLimit) * 100, 100);
  const percentageClass =
    percentage >= 90 ? 'bg-red-500' :
    percentage >= 70 ? 'bg-yellow-500' :
    'bg-blue-500';

  const activeKeyLabel = usage.keyPool.find(k => k.id === usage.activeKey)?.label || 'None';

  return (
    <div className="bg-zinc-800 rounded-xl border border-zinc-700 p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <BarChart3 className="text-blue-400" size={20} />
        <h2 className="text-lg font-semibold text-white">Usage Dashboard</h2>
      </div>

      {loading ? (
        <div className="animate-pulse space-y-3">
          <div className="h-4 bg-zinc-700 rounded w-1/3" />
          <div className="h-8 bg-zinc-700 rounded" />
          <div className="h-2 bg-zinc-700 rounded" />
        </div>
      ) : (
        <>
          {/* Daily Usage */}
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-zinc-400">Today's Usage</span>
              <span className="text-white font-medium">
                {usage.todayUsed.toLocaleString()} / {usage.dailyLimit.toLocaleString()}
              </span>
            </div>
            <div className="h-2 bg-zinc-900 rounded-full overflow-hidden">
              <div
                className={`h-full ${percentageClass} transition-all duration-500`}
                style={{ width: `${percentage}%` }}
              />
            </div>
            <p className="text-xs text-zinc-500 mt-1">{percentage.toFixed(1)}% used</p>
          </div>

          {/* Key Pool Status */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-zinc-900 rounded-lg p-4 border border-zinc-700">
              <div className="flex items-center gap-2 text-zinc-400 text-sm mb-1">
                <Zap size={14} />
                Active Key
              </div>
              <p className="text-white font-medium truncate">{activeKeyLabel}</p>
            </div>
            <div className="bg-zinc-900 rounded-lg p-4 border border-zinc-700">
              <div className="flex items-center gap-2 text-zinc-400 text-sm mb-1">
                <Key size={14} />
                Key Pool
              </div>
              <p className="text-white font-medium">
                {usage.keyPool.filter(k => k.enabled).length} / {usage.keyPool.length} available
              </p>
            </div>
          </div>

          {/* Key Pool List */}
          {usage.keyPool.length > 0 && (
            <div>
              <p className="text-sm text-zinc-400 mb-2">Key Pool Status</p>
              <div className="space-y-2">
                {usage.keyPool.map((key) => (
                  <div
                    key={key.id}
                    className="flex items-center justify-between bg-zinc-900 rounded-lg px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${key.enabled ? 'bg-green-400' : 'bg-zinc-600'}`} />
                      <span className="text-white text-sm">{key.label}</span>
                      {key.id === usage.activeKey && (
                        <span className="text-xs bg-blue-600 text-white px-2 py-0.5 rounded">Active</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
