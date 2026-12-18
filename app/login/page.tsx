"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login, type AuthState } from "@/app/actions/auth";

const inputCls =
  "admin-input w-full rounded-lg border border-ink-600/80 bg-ink-800/75 px-4 py-3 text-sm text-fg placeholder:text-fg-faint";

const initialState: AuthState = { message: "", success: false };

export default function LoginPage() {
  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(
    login,
    initialState
  );

  return (
    <div className="admin-shell flex min-h-screen items-center justify-center px-4">
      <div className="admin-panel w-full max-w-md rounded-2xl p-8">
        <h1 className="text-center text-2xl text-fg">管理员登录</h1>
        <p className="mb-7 mt-1.5 text-center text-xs tracking-[0.12em] text-fg-faint">
          JIANGLAI520 · 后台
        </p>

        {/* ===== 登录表单 ===== */}
        <form action={loginAction} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1 block text-sm text-fg-muted">
              邮箱
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              placeholder="你的邮箱"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1 block text-sm text-fg-muted">
              密码
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              placeholder="密码"
              className={inputCls}
            />
          </div>

          <button
            type="submit"
            disabled={loginPending}
            className="w-full rounded-lg bg-gradient-to-r from-brand-600 to-brand-500 py-3 font-medium text-white transition-colors hover:from-brand-500 hover:to-glow-400 disabled:bg-ink-600"
          >
            {loginPending ? "登录中..." : "登录"}
          </button>

          {loginState.message && (
            <p
              className={`text-center text-sm ${
                loginState.success ? "admin-text-ok" : "admin-text-danger"
              }`}
            >
              {loginState.message}
            </p>
          )}
        </form>

        <div className="mt-6 text-center">
          <Link href="/" className="text-sm text-fg-faint transition-colors hover:text-brand-400">
            ← 返回首页
          </Link>
        </div>
      </div>
    </div>
  );
}
