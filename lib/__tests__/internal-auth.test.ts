// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";

const SECRET = "test-secret-0123456789abcdef0123456789abcdef";

async function loadModule(secret: string | undefined) {
  vi.resetModules();
  if (secret === undefined) delete process.env.INTERNAL_HEADER_SECRET;
  else process.env.INTERNAL_HEADER_SECRET = secret;
  return import("@/lib/server/internal-auth");
}

describe("internal-auth", () => {
  beforeEach(() => {
    delete process.env.INTERNAL_HEADER_SECRET;
  });

  it("签名后可以验签并还原身份", async () => {
    const mod = await loadModule(SECRET);
    const signed = await mod.signIdentity("user-1", "a@example.com");
    expect(signed).not.toBeNull();

    const verified = await mod.verifyIdentity(
      "user-1",
      "a@example.com",
      signed!.sig,
      signed!.ts,
    );
    expect(verified).toEqual({ id: "user-1", email: "a@example.com" });
  });

  it("篡改签名或身份会被拒绝", async () => {
    const mod = await loadModule(SECRET);
    const signed = await mod.signIdentity("user-1", "a@example.com");

    await expect(
      mod.verifyIdentity("user-2", "a@example.com", signed!.sig, signed!.ts),
    ).resolves.toBeNull();
    await expect(
      mod.verifyIdentity("user-1", "a@example.com", `${signed!.sig}tampered`, signed!.ts),
    ).resolves.toBeNull();
  });

  it("过期时间戳会被拒绝", async () => {
    const mod = await loadModule(SECRET);
    const signed = await mod.signIdentity("user-1", "a@example.com");
    const oldTs = String(Number(signed!.ts) - 61_000);

    await expect(
      mod.verifyIdentity("user-1", "a@example.com", signed!.sig, oldTs),
    ).resolves.toBeNull();
  });

  it("未配置 secret 时不签名、不验签", async () => {
    const mod = await loadModule(undefined);
    expect(mod.internalAuthEnabled()).toBe(false);
    await expect(mod.signIdentity("user-1", "a@example.com")).resolves.toBeNull();
    await expect(
      mod.verifyIdentity("user-1", "a@example.com", "sig", String(Date.now())),
    ).resolves.toBeNull();
  });
});
