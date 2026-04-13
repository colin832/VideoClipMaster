/**
 * 用户登录 API
 * POST /api/user/login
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

function simpleEncode(str: string): string {
  return Buffer.from(str).toString('base64');
}

function simpleDecode(str: string): string {
  return Buffer.from(str, 'base64').toString('utf-8');
}

function generateToken(userId: string, username: string): string {
  const expiry = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 天过期
  return simpleEncode(`${userId}:${username}:${expiry}`);
}

function hashPassword(password: string): string {
  return simpleEncode(password);
}

function verifyPassword(password: string, hash: string): boolean {
  return hashPassword(password) === hash;
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json({ success: false, error: '用户名和密码不能为空' }, { status: 400 });
    }

    const users = await getUsers();

    // 查找用户
    const user = Object.values(users).find(u => u.username === username);
    if (!user) {
      return NextResponse.json({ success: false, error: '用户名或密码错误' }, { status: 401 });
    }

    // 验证密码
    if (!verifyPassword(password, user.password)) {
      return NextResponse.json({ success: false, error: '用户名或密码错误' }, { status: 401 });
    }

    // 生成 token
    const token = generateToken(user.id, user.username);

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
      },
      token,
    });
  } catch (error) {
    console.error('[User/Login] Error:', error);
    return NextResponse.json({ success: false, error: '登录失败' }, { status: 500 });
  }
}
