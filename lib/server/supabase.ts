import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getPublicEnv } from "@/lib/env";
import { unstable_cache } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/db/schema";
import { logger } from "@/lib/logger";
import {
  INTERNAL_EMAIL_HEADER,
  INTERNAL_ID_HEADER,
  INTERNAL_SIG_HEADER,
  INTERNAL_TS_HEADER,
  verifyIdentity,
} from "@/lib/server/internal-auth";

/**
 * 服务端 Supabase 客户端（cookie session）。
 * 仅供 Server Components / Server Actions / Route Handlers 使用；
 * 客户端组件禁止 import 本模块（server-only 会直接报构建错误）。
 */
export async function getServerSupabase() {
  const cookieStore = await cookies();

  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();

  return createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // 在 Server Component 中调用 setAll 会抛错（无法写 cookie），
            // 可安全忽略：session cookie 由 proxy.ts 负责刷新。
          }
        },
      },
    }
  );
}

/** 当前登录用户（服务端唯一可信的登录判断），未登录返回 null */
export async function getCurrentUser() {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** 未授权异常：Server Action 中抛出后由调用方统一转换为表单错误 */
export class UnauthorizedError extends Error {
  constructor(message = "无权限执行此操作") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

/**
 * profiles.is_admin 查询结果缓存 30 秒。
 * 用户身份仍由 getUser() 校验，缓存只省掉每次请求的 profiles REST 往返；
 * 角色变更最多延迟 30 秒生效（单博主场景可接受）。
 */
const isAdminCached = unstable_cache(
  async (userId: string): Promise<boolean> => {
    const row = await db.query.profiles.findFirst({
      where: eq(profiles.id, userId),
      columns: { is_admin: true },
    });
    return Boolean(row?.is_admin);
  },
  ["is-admin"],
  { revalidate: 30 },
);

/**
 * 校验当前用户是否为博主（profiles.is_admin = true）。
 * 数据库查询失败时按「非管理员」处理（安全默认）。
 */
export async function requireAdmin(): Promise<{ id: string; email: string }> {
  const requestHeaders = await headers();

  // 快速路径：只信任 proxy 用 HMAC 签名过的身份头。
  // 未配置 INTERNAL_HEADER_SECRET、签名错误或时间戳过期都会落到下面的 getUser() 兜底。
  const trusted = await verifyIdentity(
    requestHeaders.get(INTERNAL_ID_HEADER),
    requestHeaders.get(INTERNAL_EMAIL_HEADER),
    requestHeaders.get(INTERNAL_SIG_HEADER),
    requestHeaders.get(INTERNAL_TS_HEADER),
  );

  if (trusted) {
    let isAdmin = false;
    try {
      isAdmin = await isAdminCached(trusted.id);
    } catch (error) {
      logger.error("读取管理员权限失败:", error);
    }
    if (!isAdmin) throw new UnauthorizedError("仅博主可执行此操作");
    return trusted;
  }

  // 兜底：非 /admin 路径、未配置 secret 或签名无效时，回到 Supabase Auth 校验
  const user = await getCurrentUser();
  if (!user?.email) throw new UnauthorizedError("请先登录");

  let isAdmin = false;
  try {
    isAdmin = await isAdminCached(user.id);
  } catch (error) {
    logger.error("读取管理员权限失败:", error);
  }

  if (!isAdmin) {
    throw new UnauthorizedError("仅博主可执行此操作");
  }

  return { id: user.id, email: user.email };
}
