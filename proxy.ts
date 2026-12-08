import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import {
  INTERNAL_EMAIL_HEADER,
  INTERNAL_ID_HEADER,
  INTERNAL_SIG_HEADER,
  INTERNAL_TS_HEADER,
  signIdentity,
} from "@/lib/server/internal-auth";

/**
 * 路由守卫（Next.js 16：middleware 已更名为 proxy）。
 *
 * matcher 只覆盖 `/admin`：
 * - 其他路由不再运行 middleware，省掉每天数千次函数调用（Fluid CPU 的主要隐藏成本）
 * - 安全前提：`requireAdmin()` 只信任 HMAC 签名过的身份头；明文头在非 /admin 路径无效
 * - 未配置 INTERNAL_HEADER_SECRET 时不写身份头，requireAdmin 回退到 getUser()
 *
 * 注意：旧分页链接 `/?page=N`、`/tags/x?page=N` 的 308 重定向已移除。
 * 这两类链接早已被路径分页取代，保留它们会让 middleware 重新覆盖全站。
 */
export async function proxy(request: NextRequest) {
  // 清掉客户端伪造的内部身份头（包括签名头），必须在任何 return 之前执行
  request.headers.delete(INTERNAL_ID_HEADER);
  request.headers.delete(INTERNAL_EMAIL_HEADER);
  request.headers.delete(INTERNAL_SIG_HEADER);
  request.headers.delete(INTERNAL_TS_HEADER);

  let supabaseResponse = NextResponse.next({ request });

  // 按需加载 Supabase SDK：降低 middleware 冷启动成本
  const { createServerClient } = await import("@supabase/ssr");
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  // 验证会话：getClaims() 用 JWKS 本地验签，失败回退 getUser()
  let authUser: { id: string; email: string } | null = null;

  try {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (!error && claims?.sub) {
      authUser = {
        id: claims.sub,
        email: typeof claims.email === "string" ? claims.email : "",
      };
    }
  } catch {
    // 交给下面的 getUser 兜底
  }

  if (!authUser) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) authUser = { id: user.id, email: user.email ?? "" };
  }

  // 只写「签名过的」身份头；没有 secret 时不写，requireAdmin 走 getUser()
  if (authUser) {
    const signed = await signIdentity(authUser.id, authUser.email);
    if (signed) {
      request.headers.set(INTERNAL_ID_HEADER, authUser.id);
      request.headers.set(INTERNAL_EMAIL_HEADER, authUser.email);
      request.headers.set(INTERNAL_SIG_HEADER, signed.sig);
      request.headers.set(INTERNAL_TS_HEADER, signed.ts);
    }
  }

  // Server Action 的 POST 也命中 /admin；放行由 action 内的 requireAdmin() 鉴权，
  // 若直接重定向会导致客户端报 "An unexpected response was received from the server"。
  const isServerAction =
    request.method === "POST" && request.headers.has("next-action");

  if (!authUser && !isServerAction) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  // 重建响应：确保鉴权后写入的请求头一定被转发
  const response = NextResponse.next({ request });
  for (const cookie of supabaseResponse.cookies.getAll()) {
    response.cookies.set(cookie);
  }
  return response;
}

export const config = {
  /**
   * 只匹配后台路由。
   * 收窄的前提是内部身份头必须签名（见 lib/server/internal-auth.ts），
   * 否则公开路径会被绕过删头逻辑，重新引入 x-admin-id 伪造漏洞。
   */
  matcher: ["/admin", "/admin/:path*"],
};
