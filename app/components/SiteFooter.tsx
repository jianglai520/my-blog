import Link from "next/link";
import { getSiteSettings } from "@/lib/site";
import { getVisitStats } from "@/lib/visits";
import SiteUptime from "./SiteUptime";

export default async function SiteFooter() {
  const [settings, visits] = await Promise.all([
    getSiteSettings(),
    getVisitStats(),
  ]);

  return (
    <footer className="site-footer mt-16 border-t border-ink-700">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-fg-faint">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            © {new Date().getFullYear()} {settings.author_name} · jianglai520.com
          </span>
          {settings.icp && <span>{settings.icp}</span>}
          <span className="font-mono tabular-nums">访客 {visits.totalUv}</span>
          <SiteUptime />
        </div>
        <nav
          className="flex flex-wrap items-center gap-x-5 gap-y-2"
          aria-label="页脚导航"
        >
          <Link href="/archives" className="transition-colors hover:text-fg">
            归档
          </Link>
          <Link href="/guestbook" className="transition-colors hover:text-fg">
            留言
          </Link>
          <Link href="/logs" className="transition-colors hover:text-fg">
            更新日志
          </Link>
          <Link href="/feed.xml" className="transition-colors hover:text-fg">
            RSS
          </Link>
          {settings.github && (
            <a
              href={settings.github}
              target="_blank"
              rel="noreferrer noopener"
              className="transition-colors hover:text-fg"
            >
              GitHub
            </a>
          )}
        </nav>
      </div>
    </footer>
  );
}
