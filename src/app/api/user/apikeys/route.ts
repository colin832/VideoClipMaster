/**
 * 更新用户 API Keys
 * PUT /api/user/apikeys
 */
import { NextRequest, NextResponse } from 'next/server';
import { readFile, writeFile, mkdir } from 'fs/promises';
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

async function saveApiKeys(data: Record<string, { keys: Array<{ key: string; label: string; dailyLimit?: number; used?: number }> }>) {
  await ensureDataDir();
  await writeFile(API_KEYS_FILE, JSON.stringify(data, null, 2));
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

// GET: 获取用户的 API Keys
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

    // 获取用户的 API Keys
    const apiKeysData = await getApiKeys();
    const userKeys = apiKeysData[tokenData.userId]?.keys || [];

    // 返回keys（不返回实际的key值，只返回元数据）
    return NextResponse.json({
      success: true,
      keys: userKeys.map((k) => ({
        label: k.label,
        dailyLimit: k.dailyLimit,
        used: k.used || 0,
      })),
    });
  } catch (error) {
    console.error('[User/ApiKeys] Error:', error);
    return NextResponse.json({ success: false, error: '获取 API Keys 失败' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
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

    const body = await req.json();
    const { keys } = body;

    if (!Array.isArray(keys)) {
      return NextResponse.json({ success: false, error: 'keys 必须是数组' }, { status: 400 });
    }

    // 验证用户存在
    const users = await getUsers();
    if (!users[tokenData.userId]) {
      return NextResponse.json({ success: false, error: '用户不存在' }, { status: 404 });
    }

    // 保存 API Keys
    const apiKeysData = await getApiKeys();
    apiKeysData[tokenData.userId] = {
      keys: keys.map((k: { key: string; label: string; dailyLimit?: number }) => ({
        key: k.key,
        label: k.label,
        dailyLimit: k.dailyLimit,
        used: 0, // 初始化使用量为 0
      })),
    };
    await saveApiKeys(apiKeysData);

    return NextResponse.json({
      success: true,
      message: 'API Keys 更新成功',
      keys: apiKeysData[tokenData.userId].keys,
    });
  } catch (error) {
    console.error('[User/ApiKeys] Error:', error);
    return NextResponse.json({ success: false, error: '更新 API Keys 失败' }, { status: 500 });
  }
}
