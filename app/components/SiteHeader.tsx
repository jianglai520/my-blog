import Link from "next/link";
import SearchBox from "./SearchBox";
import ThemeToggle from "./ThemeToggle";
import MobileNav from "./MobileNav";

const NAV = [
  { href: "/", label: "首页" },
  { href: "/archives", label: "归档" },
  { href: "/projects", label: "项目" },
  { href: "/skills", label: "技能" },
  { href: "/guestbook", label: "留言" },
  { href: "/about", label: "关于" },
];

export default function SiteHeader() {
  return (
    <header className="site-header sticky top-0 z-40 border-b border-ink-700/75 bg-ink-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[60px] max-w-[1120px] items-center justify-between gap-4 px-4 md:px-6">
        <Link
          href="/"
          className="group inline-flex items-center gap-2.5 text-[15px] font-bold tracking-tight text-fg"
        >
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent font-serif text-[15px] font-bold text-accent-fg transition-transform group-hover:scale-105">
            江
          </span>
          <span>jianglai520</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="主导航">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-fg-muted transition-colors hover:bg-ink-800 hover:text-fg"
            >
              {item.label}
            </Link>
          ))}
          <span className="mx-1.5 h-4 w-px bg-ink-700" aria-hidden="true" />
          <SearchBox />
          <ThemeToggle />
        </nav>

        <MobileNav />
      </div>
    </header>
  );
}
