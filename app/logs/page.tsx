import type { Metadata } from "next";
import Link from "next/link";
import { CHANGELOG_REPO_URL, getSiteChangelog } from "@/lib/changelog";
import LogMonthGroup from "./LogMonthGroup";
import { dateParts } from "./meta";

export const metadata: Metadata = {
  title: "更新日志",
  description: "本站的功能迭代与问题修复记录，按时间倒序展示。",
};

export const revalidate = 86400;

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="glass rounded-xl px-4 py-3 text-center">
      <div className="font-display text-xl font-bold text-fg">{value}</div>
      <div className="mt-0.5 text-xs text-fg-faint">{label}</div>
    </div>
  );
}

export default async function LogsPage() {
  const { entries, source } = await getSiteChangelog();

  // 按年月分组（entries 已按时间倒序）
  const months: { key: string; label: string; items: typeof entries }[] = [];
  for (const entry of entries) {
    const { year, month } = dateParts(entry.date);
    const key = `${year}-${month}`;
    const last = months[months.length - 1];
    if (last?.key === key) {
      last.items.push(entry);
    } else {
      months.push({ key, label: `${year} 年 ${Number(month)} 月`, items: [entry] });
    }
  }

  const latest = entries[0];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link
        href="/"
        className="mb-6 inline-block text-sm text-fg-muted transition-colors hover:text-brand-400"
      >
        ← 返回首页
      </Link>

      <header className="mb-8">
        <h1 className="mb-2 flex items-center gap-3 text-3xl font-bold text-fg">
          <span className="h-6 w-1 rounded bg-gradient-to-b from-glow-400 to-brand-500" />
          更新日志
        </h1>
        <p className="text-sm text-fg-faint">
          每一次改动都算数 · 数据来源于仓库提交记录
        </p>
      </header>

      {entries.length === 0 ? (
        <div className="glass rounded-2xl px-6 py-16 text-center">
          <p className="text-lg text-fg-muted">
            {source === "unavailable" ? "暂时无法获取更新日志" : "还没有记录"}
          </p>
          <p className="mt-2 text-sm text-fg-faint">
            可以前往 GitHub 查看完整提交历史
          </p>
          <a
            href={CHANGELOG_REPO_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-brand-400/40 bg-brand-500/10 px-4 py-2 text-sm text-brand-300 transition-colors hover:bg-brand-500/20"
          >
            github.com/jianglai520/my-blog ↗
          </a>
        </div>
      ) : (
        <>
          <div className="mb-8 grid grid-cols-3 gap-3">
            <Stat value={entries.length} label="次改动" />
            <Stat value={months.length} label="个活跃月份" />
            <Stat value={latest ? dateParts(latest.date).month + "." + dateParts(latest.date).day : "—"} label="最近更新" />
          </div>

          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute bottom-2 left-[9px] top-2 w-[2px] bg-gradient-to-b from-brand-500 via-glow-400 to-transparent opacity-40"
            />

            {months.map((month) => (
              <LogMonthGroup
                key={month.key}
                monthKey={month.key}
                label={month.label}
                items={month.items}
              />
            ))}
          </div>

          <p className="mt-6 text-center font-mono text-[11px] text-fg-faint">
            git log --oneline · 自动同步，1 天缓存
          </p>
        </>
      )}
    </div>
  );
}
