import { promises as fs } from 'fs';
import path from 'path';
import type { ApiKey } from './user-management/types';

const DATA_DIR = path.join(process.cwd(), 'data');
const API_KEYS_FILE = path.join(DATA_DIR, 'api-keys.json');

interface ApiKeyPoolState {
  keys: ApiKey[];
  currentIndex: number;
}

export class ApiKeyPool {
  private state: ApiKeyPoolState = {
    keys: [],
    currentIndex: 0,
  };

  /**
   * 加载 API Keys 从 data/api-keys.json
   */
  async loadKeys(): Promise<void> {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const content = await fs.readFile(API_KEYS_FILE, 'utf-8');
      const data = JSON.parse(content);
      this.state.keys = data.keys || [];
      this.state.currentIndex = data.currentIndex || 0;
      console.log(`[ApiKeyPool] Loaded ${this.state.keys.length} API keys`);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        console.log('[ApiKeyPool] api-keys.json not found, initializing empty pool');
        this.state.keys = [];
        this.state.currentIndex = 0;
        await this.saveState();
      } else {
        throw err;
      }
    }
  }

  /**
   * Round-Robin 轮换获取下一个可用 KEY
   * 跳过已用尽或未激活的 KEY
   */
  getNextKey(): ApiKey | null {
    if (this.state.keys.length === 0) {
      return null;
    }

    const totalKeys = this.state.keys.length;
    let attempts = 0;

    while (attempts < totalKeys) {
      const key = this.state.keys[this.state.currentIndex];
      this.state.currentIndex = (this.state.currentIndex + 1) % totalKeys;
      attempts++;

      if (key.isActive && !this.isExhausted(key)) {
        return key;
      }
    }

    return null;
  }

  /**
   * 检查 KEY 是否配额用尽
   */
  private isExhausted(key: ApiKey): boolean {
    if (!key.dailyLimit) return false;
    return key.usedToday >= key.dailyLimit;
  }

  /**
   * 标记 KEY 配额用尽
   */
  markExhausted(keyId: string): void {
    const key = this.state.keys.find(k => k.id === keyId);
    if (key) {
      key.usedToday = key.dailyLimit || 0;
      console.log(`[ApiKeyPool] Key ${keyId} marked as exhausted`);
      this.saveState().catch(console.error);
    }
  }

  /**
   * 恢复 KEY（重置每日计数）
   */
  restoreKey(keyId: string): void {
    const key = this.state.keys.find(k => k.id === keyId);
    if (key) {
      key.usedToday = 0;
      console.log(`[ApiKeyPool] Key ${keyId} restored`);
      this.saveState().catch(console.error);
    }
  }

  /**
   * 增加 KEY 使用计数
   */
  async incrementUsage(keyId: string): Promise<void> {
    const key = this.state.keys.find(k => k.id === keyId);
    if (key) {
      key.usedToday++;
      key.lastUsedAt = new Date().toISOString();
      await this.saveState();
    }
  }

  /**
   * 重置所有 KEY 的每日计数
   */
  resetDailyUsage(): void {
    for (const key of this.state.keys) {
      key.usedToday = 0;
    }
    console.log('[ApiKeyPool] Daily usage reset for all keys');
    this.saveState().catch(console.error);
  }

  /**
   * 获取所有 KEY 状态
   */
  getAllKeys(): ApiKey[] {
    return [...this.state.keys];
  }

  /**
   * 添加新 KEY
   */
  async addKey(key: ApiKey): Promise<void> {
    this.state.keys.push(key);
    await this.saveState();
  }

  /**
   * 移除 KEY
   */
  async removeKey(keyId: string): Promise<void> {
    this.state.keys = this.state.keys.filter(k => k.id !== keyId);
    await this.saveState();
  }

  /**
   * 保存状态到文件
   */
  async saveState(): Promise<void> {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const content = JSON.stringify({
      keys: this.state.keys,
      currentIndex: this.state.currentIndex,
    }, null, 2);
    await fs.writeFile(API_KEYS_FILE, content, 'utf-8');
  }
}

// 单例导出
export const apiKeyPool = new ApiKeyPool();
