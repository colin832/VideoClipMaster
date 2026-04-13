export interface User {
  id: string;
  username: string;
  passwordHash: string;
  role: 'admin' | 'user';
  apiKeys: string[];  // API key IDs
  createdAt: string;
  lastLoginAt?: string;
}

export interface ApiKey {
  id: string;
  key: string;           // 加密存储
  label: string;          // 如 "Key-1", "MiniMax-主号"
  ownerId: string;
  isActive: boolean;
  dailyLimit?: number;    // 每日配额限制
  usedToday: number;      // 今日已用量
  lastUsedAt?: string;
}

export interface UsageLog {
  id: string;
  userId: string;
  keyId: string;
  timestamp: string;
  tokens?: number;
}
