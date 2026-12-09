import type { ChangeType } from "@/lib/changelog";

/** 上海时区日期片段（与全站一致） */
export function dateParts(iso: string) {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day") };
}

export const TYPE_META: Record<ChangeType, { label: string; cls: string }> = {
  feat: { label: "新功能", cls: "border-brand-400/40 bg-brand-500/10 text-brand-300" },
  fix: { label: "修复", cls: "border-amber-400/40 bg-amber-500/10 text-amber-300" },
  docs: { label: "文档", cls: "border-sky-400/40 bg-sky-500/10 text-sky-300" },
  refactor: { label: "重构", cls: "border-violet-400/40 bg-violet-500/10 text-violet-300" },
  perf: { label: "性能", cls: "border-emerald-400/40 bg-emerald-500/10 text-emerald-300" },
  test: { label: "测试", cls: "border-ink-600 bg-ink-800/60 text-fg-muted" },
  chore: { label: "维护", cls: "border-ink-600 bg-ink-800/60 text-fg-muted" },
  style: { label: "样式", cls: "border-ink-600 bg-ink-800/60 text-fg-muted" },
  build: { label: "构建", cls: "border-ink-600 bg-ink-800/60 text-fg-muted" },
  ci: { label: "流水线", cls: "border-ink-600 bg-ink-800/60 text-fg-muted" },
  revert: { label: "回滚", cls: "border-ink-600 bg-ink-800/60 text-fg-muted" },
  update: { label: "更新", cls: "border-ink-600 bg-ink-800/60 text-fg-muted" },
};
