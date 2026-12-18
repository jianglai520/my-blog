"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import {
  createGuestbookMessage,
  type GuestbookFormState,
} from "@/app/actions/guestbook";
import AvatarPicker from "@/app/components/AvatarPicker";

const initial: GuestbookFormState = { message: "", success: false };

const inputCls =
  "w-full rounded-lg border border-ink-600 bg-ink-800/60 px-4 py-3 text-sm text-fg placeholder:text-fg-faint focus:outline-none focus:ring-2 focus:ring-brand-500";

/** 留言板表单（信件风格：署名 + 内容，调用 Server Action，带 IP 限流） */
export default function GuestbookForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<GuestbookFormState, FormData>(
    createGuestbookMessage,
    initial
  );
  const formRef = useRef<HTMLFormElement>(null);
  const lastState = useRef(state);

  // 提交成功且是新一次结果时清空表单（含头像预览），并刷新列表让新留言立即可见
  useEffect(() => {
    if (state === lastState.current) return;
    lastState.current = state;
    if (state.success) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  return (
    <form ref={formRef} action={formAction} className="space-y-5">
      <div>
        <label
          htmlFor="gb-name"
          className="mb-2 block text-xs tracking-wide text-fg-faint"
        >
          署名 <span>（可选，留空为匿名）</span>
        </label>
        <input
          id="gb-name"
          name="name"
          type="text"
          maxLength={30}
          placeholder="匿名"
          className={`${inputCls} max-w-xs`}
        />
      </div>

      <div>
        <AvatarPicker />
      </div>

      <div>
        <label
          htmlFor="gb-content"
          className="mb-2 block text-xs tracking-wide text-fg-faint"
        >
          留言内容
        </label>
        <textarea
          id="gb-content"
          name="content"
          rows={5}
          maxLength={1000}
          placeholder="写点什么吧…（留言会公开）"
          className={`${inputCls} resize-y font-serif text-[15px] leading-[1.9]`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-brand-600 to-brand-500 px-6 py-2.5 text-sm font-medium text-white transition-all hover:from-brand-500 hover:to-glow-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
        >
          {pending ? (
            <Loader2 size={15} className="animate-spin" aria-hidden="true" />
          ) : (
            <Send size={14} aria-hidden="true" />
          )}
          {pending ? "寄出中…" : "寄出"}
        </button>
        <span
          role="status"
          aria-live="polite"
          className={`text-sm ${
            state.message
              ? state.success
                ? "text-emerald-400"
                : "text-red-400"
              : "sr-only"
          }`}
        >
          {state.message}
        </span>
      </div>
    </form>
  );
}
