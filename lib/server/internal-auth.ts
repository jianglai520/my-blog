/**
 * 内部身份头签名（proxy → requireAdmin 的快速路径）。
 *
 * 背景：
 *   proxy 在 /admin 请求上完成会话校验后，把用户身份通过请求头传给页面/Action。
 *   如果直接信任明文头，任何路径上的伪造都会变成管理员。
 *   因此这里用 HMAC-SHA256 对 `id|email|timestamp` 签名，requireAdmin 验签通过才信任；
 *   没有配置 secret 时 proxy 不写头，requireAdmin 回退到 getUser()（安全但稍慢）。
 *
 * 环境变量：INTERNAL_HEADER_SECRET（>= 32 字符，Vercel Production / .env.local）
 */

export const INTERNAL_ID_HEADER = "x-admin-id";
export const INTERNAL_EMAIL_HEADER = "x-admin-email";
export const INTERNAL_SIG_HEADER = "x-admin-sig";
export const INTERNAL_TS_HEADER = "x-admin-ts";

const SECRET = process.env.INTERNAL_HEADER_SECRET ?? "";
const MAX_SKEW_MS = 60_000;

export function internalAuthEnabled(): boolean {
  return SECRET.length >= 32;
}

async function sign(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(payload)),
  );

  let binary = "";
  for (const byte of signature) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 为当前身份生成签名与时间戳；未配置 secret 时返回 null */
export async function signIdentity(
  id: string,
  email: string,
): Promise<{ sig: string; ts: string } | null> {
  if (!internalAuthEnabled()) return null;
  const ts = String(Date.now());
  return { sig: await sign(`${id}|${email}|${ts}`), ts };
}

/** 验签：签名正确且时间戳在 60 秒内才返回身份，否则 null */
export async function verifyIdentity(
  id: string | null,
  email: string | null,
  sig: string | null,
  ts: string | null,
): Promise<{ id: string; email: string } | null> {
  if (!internalAuthEnabled() || !id || !sig || !ts) return null;
  if (!/^\d+$/.test(ts)) return null;

  const timestamp = Number(ts);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > MAX_SKEW_MS) {
    return null;
  }

  const expected = await sign(`${id}|${email ?? ""}|${ts}`);
  if (expected.length !== sig.length) return null;

  // 定长比较，避免时序侧信道
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  }

  return diff === 0 ? { id, email: email ?? "" } : null;
}
