'use client';

import { useState, useEffect } from 'react';
import { Key, Plus, Trash2, ToggleLeft, ToggleRight } from 'lucide-react';

interface ApiKey {
  id: string;
  key: string;
  label: string;
  enabled: boolean;
  createdAt: string;
}

interface ApiKeyManagerProps {
  token: string;
  onUpdate?: () => void;
}

export default function ApiKeyManager({ token, onUpdate }: ApiKeyManagerProps) {
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newKey, setNewKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchApiKeys();
  }, [token]);

  const fetchApiKeys = async () => {
    try {
      const res = await fetch('/api/user/apikeys', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setApiKeys(data.keys || []);
      }
    } catch {
      setError('Failed to load API keys');
    }
  };

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newLabel.trim()) return;

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/user/apikeys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ key: newKey, label: newLabel }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Failed to add API key');
        return;
      }

      setNewKey('');
      setNewLabel('');
      fetchApiKeys();
      onUpdate?.();
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteKey = async (id: string) => {
    try {
      await fetch(`/api/user/apikeys/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      setApiKeys((prev) => prev.filter((k) => k.id !== id));
      onUpdate?.();
    } catch {
      setError('Failed to delete API key');
    }
  };

  const handleToggleKey = async (id: string, currentEnabled: boolean) => {
    try {
      await fetch(`/api/user/apikeys/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: !currentEnabled }),
      });
      setApiKeys((prev) =>
        prev.map((k) => (k.id === id ? { ...k, enabled: !currentEnabled } : k))
      );
      onUpdate?.();
    } catch {
      setError('Failed to toggle API key');
    }
  };

  return (
    <div className="bg-zinc-800 rounded-xl border border-zinc-700 p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Key className="text-blue-400" size={20} />
        <h2 className="text-lg font-semibold text-white">API Keys</h2>
      </div>

      {/* Add New Key Form */}
      <form onSubmit={handleAddKey} className="flex gap-3">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Key label (e.g., Production)"
          className="flex-1 bg-zinc-900 border border-zinc-600 rounded-lg px-4 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition-colors"
        />
        <input
          type="text"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          placeholder="sk-..."
          className="flex-[2] bg-zinc-900 border border-zinc-600 rounded-lg px-4 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition-colors font-mono text-sm"
        />
        <button
          type="submit"
          disabled={loading || !newKey.trim() || !newLabel.trim()}
          className="bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 text-white px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
        >
          <Plus size={18} />
          Add
        </button>
      </form>

      {error && <p className="text-red-400 text-sm">{error}</p>}

      {/* Keys List */}
      <div className="space-y-3">
        {apiKeys.length === 0 ? (
          <p className="text-zinc-500 text-sm text-center py-4">No API keys configured</p>
        ) : (
          apiKeys.map((apiKey) => (
            <div
              key={apiKey.id}
              className="flex items-center justify-between bg-zinc-900 rounded-lg px-4 py-3 border border-zinc-700"
            >
              <div className="flex items-center gap-3">
                <span className={`w-2 h-2 rounded-full ${apiKey.enabled ? 'bg-green-400' : 'bg-zinc-600'}`} />
                <div>
                  <p className="text-white font-medium">{apiKey.label}</p>
                  <p className="text-zinc-500 text-xs font-mono">{apiKey.key.slice(0, 20)}...</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleToggleKey(apiKey.id, apiKey.enabled)}
                  className={`p-2 rounded-lg transition-colors ${
                    apiKey.enabled ? 'text-green-400 hover:bg-zinc-800' : 'text-zinc-500 hover:bg-zinc-800'
                  }`}
                  title={apiKey.enabled ? 'Disable' : 'Enable'}
                >
                  {apiKey.enabled ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                </button>
                <button
                  onClick={() => handleDeleteKey(apiKey.id)}
                  className="p-2 text-red-400 hover:bg-zinc-800 rounded-lg transition-colors"
                  title="Delete"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
