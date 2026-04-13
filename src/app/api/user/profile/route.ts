/**
 * 获取用户信息 API
 * GET /api/user/profile
 */
import { NextRequest, NextResponse } from 'next/server';
import { readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

const DATA_DIR = path.join(process.cwd(), 'data');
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

    const users = await getUsers();
    const user = users[tokenData.userId];
    if (!user) {
      return NextResponse.json({ success: false, error: '用户不存在' }, { status: 404 });
    }

    // 返回用户公开信息
    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('[User/Profile] Error:', error);
    return NextResponse.json({ success: false, error: '获取用户信息失败' }, { status: 500 });
  }
}
