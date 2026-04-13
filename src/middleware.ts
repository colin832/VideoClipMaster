import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// 鉴权配置变量
// 本地开发模式下，可以配置 Guest 穿透免密
const GUEST_LOCAL_MODE = process.env.NODE_ENV === 'development';
const ADMIN_SECRET_TOKEN = process.env.ADMIN_SECRET_TOKEN || 'vcm-super-admin-2026';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // ===============================
  // 1. 代理 /api/ 后端守护体系
  // ===============================
  // 防止被任意外部跨域访问，可以加基础的 IP 或 Host 阻断限制
  if (pathname.startsWith('/api/')) {
    // API 防刷或内部调用的保护逻辑。暂且放行。
    return NextResponse.next();
  }

  // ===============================
  // 2. 超级管理员 /admin/ 后端鉴权
  // ===============================
  if (pathname.startsWith('/admin')) {
    // 检查本地免密特权
    if (GUEST_LOCAL_MODE) {
      // 穿透
      return NextResponse.next();
    }
    
    // 如果不是本地环境，严查 Cookies
    const vcmAuth = request.cookies.get('vcm_auth_token')?.value;
    
    if (vcmAuth !== ADMIN_SECRET_TOKEN) {
      // 拦截并重定向回主页或者输入密码页
      const redirectUrl = new URL('/', request.url);
      redirectUrl.searchParams.set('error', 'requires_admin');
      return NextResponse.redirect(redirectUrl);
    }
  }

  // 放行公共资源和通用页面
  return NextResponse.next();
}

// 静态资源的路径可以规避掉 Middleware 扫描
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
