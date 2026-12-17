"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { btnDangerCls, btnSecondaryCls, btnSecondarySmCls } from "./shared";

/* ================= Toast 通知系统 ================= */

export type ToastKind = "success" | "error" | "info";

type ToastItem = {
  id: number;
  kind: ToastKind;
  text: string;
};

type ToastContextValue = {
  push: (text: string, kind?: ToastKind) => void;
};

const ToastContext = createContext<ToastContextValue>({
  push: () => {},
});

/** 在后台任意子组件发送轻量通知；未挂载 Provider 时静默降级，方便单测直接渲染子组件 */
export function useAdminToast() {
  return useContext(ToastContext);
}

export function AdminToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (text: string, kind: ToastKind = "info") => {
      const clean = text.trim();
      if (!clean) return;
      const id = nextId.current++;
      setItems((prev) => [...prev.slice(-3), { id, kind, text: clean }]);
      const timer = setTimeout(() => dismiss(id), 3600);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const currentTimers = timers.current;
    return () => {
      for (const timer of currentTimers.values()) clearTimeout(timer);
      currentTimers.clear();
    };
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {items.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        >
          {items.map((item) => {
            const Icon =
              item.kind === "success"
                ? CheckCircle2
                : item.kind === "error"
                  ? XCircle
                  : Info;
            const toneCls =
              item.kind === "success"
                ? "admin-text-ok"
                : item.kind === "error"
                  ? "admin-text-danger"
                  : "admin-text-accent";
            return (
              <div
                key={item.id}
                role="status"
                className="admin-panel pointer-events-auto flex items-start gap-3 rounded-xl px-3.5 py-3 text-sm text-fg shadow-lg"
              >
                <Icon size={16} className={`mt-1 shrink-0 ${toneCls}`} />
                <span className="min-w-0 flex-1 leading-snug">{item.text}</span>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="关闭通知"
                  className="shrink-0 rounded p-0.5 text-fg-faint transition-colors hover:text-fg"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

/* ================= 确认弹窗与删除按钮 ================= */

/** 替代原生 confirm() 的无障碍确认对话框 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "确认删除",
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef(pending);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const getFocusable = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );

    // 打开时把焦点移入弹窗（第一个可聚焦元素是「取消」，默认更安全）
    getFocusable()[0]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!pendingRef.current) onCancelRef.current();
        return;
      }
      if (e.key !== "Tab") return;

      const items = getFocusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={() => {
        if (!pending) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="admin-panel w-full max-w-md rounded-2xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="admin-badge-danger flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
            <AlertTriangle size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h3
              id="confirm-dialog-title"
              className="text-base font-semibold text-fg"
            >
              {title}
            </h3>
            {description && (
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">
                {description}
              </p>
            )}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className={btnSecondaryCls}
          >
            取消
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending && <Loader2 size={14} className="animate-spin" />}
            {pending ? "处理中…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 统一的二次确认删除按钮：
 * 点击后弹出 ConfirmDialog，确认时以 FormData 调用 Server Action 并触发刷新与 Toast。
 */
export function ConfirmDeleteButton({
  title,
  description,
  label = "删除",
  fieldName,
  fieldValue,
  action,
  successMessage = "已删除",
  className,
  iconOnly = false,
  onAfterDelete,
}: {
  title: string;
  description?: string;
  label?: string;
  fieldName: string;
  fieldValue: string | number;
  action: (formData: FormData) => Promise<void>;
  successMessage?: string;
  className?: string;
  iconOnly?: boolean;
  onAfterDelete?: () => void;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set(fieldName, String(fieldValue));
        await action(fd);
        setOpen(false);
        toast.push(successMessage, "success");
        onAfterDelete?.();
        router.refresh();
      } catch {
        toast.push("删除失败，请稍后重试", "error");
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title={label}
        className={className ?? btnDangerCls}
      >
        <Trash2 size={14} />
        {!iconOnly && <span>{label}</span>}
      </button>

      <ConfirmDialog
        open={open}
        title={title}
        description={description}
        pending={pending}
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

/* ================= 状态徽章与空状态 ================= */

export type BadgeTone = "accent" | "ok" | "warn" | "danger" | "muted";

const TONE_CLASS: Record<BadgeTone, string> = {
  accent: "admin-badge-accent",
  ok: "admin-badge-ok",
  warn: "admin-badge-warn",
  danger: "admin-badge-danger",
  muted: "border border-ink-600 bg-ink-800/70 text-fg-muted",
};

export function StatusBadge({
  tone = "muted",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium leading-tight ${TONE_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="admin-card flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-ink-600 bg-ink-900/60 text-fg-faint">
        {icon}
      </div>
      <p className="text-sm font-medium text-fg">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-xs text-fg-faint">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * 区块头部：标题 + 说明 + 右侧操作。
 * 设置、项目、技能、收件箱等区块统一使用，避免每个文件各写一套标题结构。
 */
export function SectionHeader({
  title,
  description,
  actions,
  as = "h2",
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  as?: "h2" | "h3";
}) {
  const Heading = as;
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <Heading
          className={
            as === "h2"
              ? "text-base font-semibold text-fg"
              : "text-sm font-semibold text-fg"
          }
        >
          {title}
        </Heading>
        {description && <p className="mt-1 text-xs text-fg-faint">{description}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

/** 表单区块：统一面板、圆角、内边距与头部 */
export function FormSection({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`admin-panel space-y-4 rounded-2xl p-5 sm:p-6 ${className}`}>
      {title && (
        <SectionHeader
          as="h3"
          title={title}
          description={description}
          actions={actions}
        />
      )}
      {children}
    </section>
  );
}

/**
 * 互动收件箱的「标记已处理 / 恢复待处理」按钮。
 * 使用 Server Action 表单提交，不弹确认；待处理计数由服务端 AdminCounts 驱动刷新。
 */
export function HandledToggleButton({
  handled,
  kind,
  id,
  action,
}: {
  handled: boolean;
  kind: "comment" | "guestbook" | "message";
  id: number;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="handled" value={handled ? "0" : "1"} />
      <button type="submit" className={btnSecondarySmCls}>
        {handled ? "恢复待处理" : "标记已处理"}
      </button>
    </form>
  );
}
