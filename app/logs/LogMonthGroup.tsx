"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { ChangelogEntry } from "@/lib/changelog";
import { dateParts, TYPE_META } from "./meta";

/**
 * 更新日志的月份组：与归档页一致，点击月份标题可折叠/展开（默认展开）。
 */
export default function LogMonthGroup({
  monthKey,
  label,
  items,
}: {
  monthKey: string;
  label: string;
  items: ChangelogEntry[];
}) {
  const [open, setOpen] = useState(true);

  return (
    <section className="relative mb-8 pl-9">
      {/* 月份节点（对齐时间轴） */}
      <span
        aria-hidden="true"
        className="absolute left-[3px] top-[6px] h-3.5 w-3.5 rounded-full bg-brand-500 ring-4 ring-brand-500/15"
      />

      <h2 className="font-display text-xl font-bold text-fg">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={`log-month-${monthKey}`}
          className="flex w-full items-center gap-2 text-left transition-colors hover:text-brand-300"
        >
          {label}
          <span className="text-xs font-normal text-fg-faint">
            · {items.length} 次改动
          </span>
          <span className="ml-auto text-fg-faint" aria-hidden="true">
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </span>
        </button>
      </h2>

      {open && (
        <ul id={`log-month-${monthKey}`} className="mt-3 space-y-2">
          {items.map((entry) => {
            const meta = TYPE_META[entry.type] ?? TYPE_META.update;
            const { month, day } = dateParts(entry.date);
            return (
              <li
                key={entry.sha}
                className="glass rounded-xl px-4 py-3 transition-colors hover:border-brand-400/30"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <time
                    dateTime={entry.date}
                    className="font-mono text-[11px] tabular-nums text-fg-faint"
                  >
                    {month}.{day}
                  </time>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${meta.cls}`}
                  >
                    {meta.label}
                  </span>
                  <span className="min-w-0 flex-[1_1_100%] break-words text-sm leading-relaxed text-fg sm:flex-1">
                    {entry.message}
                  </span>
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    title="在 GitHub 查看该提交"
                    className="font-mono text-[11px] text-fg-faint transition-colors hover:text-brand-300"
                  >
                    {entry.shortSha} ↗
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
