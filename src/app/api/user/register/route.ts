/**
 * 用户注册 API
 * POST /api/user/register
 */
import { NextRequest, NextResponse } from 'next/server';
import { readFile, writeFile, mkdir } from 'fs/promises';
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

async function saveUsers(users: Record<string, { id: string; username: string; password: string; role: string }>) {
  await ensureDataDir();
  await writeFile(USERS_FILE, JSON.stringify(users, null, 2));
}

function simpleEncode(str: string): string {
  return Buffer.from(str).toString('base64');
}

function hashPassword(password: string): string {
  return simpleEncode(password);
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

    // 检查用户名是否已存在
    const existingUser = Object.values(users).find(u => u.username === username);
    if (existingUser) {
      return NextResponse.json({ success: false, error: '用户名已存在' }, { status: 409 });
    }

    // 创建新用户
    const userId = `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const newUser = {
      id: userId,
      username,
      password: hashPassword(password),
      role: 'user',
    };

    users[userId] = newUser;
    await saveUsers(users);

    // 返回用户信息（不含密码）
    return NextResponse.json({
      success: true,
      user: {
        id: newUser.id,
        username: newUser.username,
        role: newUser.role,
      },
    });
  } catch (error) {
    console.error('[User/Register] Error:', error);
    return NextResponse.json({ success: false, error: '注册失败' }, { status: 500 });
  }
}
