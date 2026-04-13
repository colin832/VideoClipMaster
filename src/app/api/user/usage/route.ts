/**
 * 获取用户 API 使用统计
 * GET /api/user/usage
 */
import { NextRequest, NextResponse } from 'next/server';
import { readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

const DATA_DIR = path.join(process.cwd(), 'data');
const API_KEYS_FILE = path.join(DATA_DIR, 'api-keys.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

async function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    await mkdir(DATA_DIR, { recursive: true });
  }
}

async function getUsers(): Promise<Record<string, { id: string; username: string; password: string; role: string }>> {
  await ensureDataDir();
  if (!existsSync(USERS_FILE)) {
    return {};
  }
  const content = await readFile(USERS_FILE, 'utf-8');
  return JSON.parse(content);
}

async function getApiKeys(): Promise<Record<string, { keys: Array<{ key: string; label: string; dailyLimit?: number; used?: number }> }>> {
  await ensureDataDir();
  if (!existsSync(API_KEYS_FILE)) {
    return {};
  }
  const content = await readFile(API_KEYS_FILE, 'utf-8');
  return JSON.parse(content);
}

function simpleDecode(str: string): string {
  return Buffer.from(str, 'base64').toString('utf-8');
}

function verifyToken(token: string): { userId: string; username: string; expiry: number } | null {
  try {
    const decoded = simpleDecode(token);
    const [userId, username, expiryStr] = decoded.split(':');
    const expiry = parseInt(expiryStr, 10);
    if (Date.now() > expiry) {
      return null;
    }
    return { userId, username, expiry };
  } catch {
    return null;
  }
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ success: false, error: '未提供 Authorization header' }, { status: 401 });
    }

    const token = authHeader.slice(7);
    const tokenData = verifyToken(token);
    if (!tokenData) {
      return NextResponse.json({ success: false, error: '无效或已过期的 token' }, { status: 401 });
    }

    // 验证用户存在
    const users = await getUsers();
    if (!users[tokenData.userId]) {
      return NextResponse.json({ success: false, error: '用户不存在' }, { status: 404 });
    }

    // 获取 API Keys 使用统计
    const apiKeysData = await getApiKeys();
    const userApiKeys = apiKeysData[tokenData.userId];

    if (!userApiKeys) {
      return NextResponse.json({
        success: true,
        usage: {
          totalKeys: 0,
          keys: [],
        },
      });
    }

    // 计算总使用量
    const totalUsed = userApiKeys.keys.reduce((sum: number, k: { used?: number }) => sum + (k.used || 0), 0);
    const totalLimit = userApiKeys.keys.reduce((sum: number, k: { dailyLimit?: number }) => sum + (k.dailyLimit || 0), 0);

    return NextResponse.json({
      success: true,
      usage: {
        totalKeys: userApiKeys.keys.length,
        totalUsed,
        totalLimit,
        keys: userApiKeys.keys.map((k: { key: string; label: string; dailyLimit?: number; used?: number }) => ({
          key: k.key,
          label: k.label,
          used: k.used || 0,
          dailyLimit: k.dailyLimit || 0,
        })),
      },
    });
  } catch (error) {
    console.error('[User/Usage] Error:', error);
    return NextResponse.json({ success: false, error: '获取使用统计失败' }, { status: 500 });
  }
}
