"use client";

import { useEffect } from "react";

/** 桌面展开、移动折叠；从已渲染的 h2/h3 生成目录。 */
export default function Toc() {
  useEffect(() => {
    const headings = document.querySelectorAll<HTMLElement>(
      ".markdown-body h2, .markdown-body h3"
    );
    const items = Array.from(headings)
      .filter((heading) => heading.id)
      .map((heading) => ({
        id: heading.id,
        text: heading.textContent?.trim() ?? "",
        level: heading.tagName === "H2" ? 2 : 3,
      }))
      .filter((heading) => heading.text);
    if (items.length < 2) return;

    const details = document.createElement("details");
    details.open = window.matchMedia("(min-width: 768px)").matches;
    details.className = "mb-8 rounded-xl border border-ink-700/60 bg-ink-900/50 p-4";

    const summary = document.createElement("summary");
    summary.textContent = `目录 · ${items.length} 节`;
    summary.className = "cursor-pointer font-display text-sm font-semibold text-fg";

    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "文章目录");
    const ul = document.createElement("ul");
    ul.className = "mt-3 space-y-1.5";
    items.forEach((item) => {
      const li = document.createElement("li");
      li.style.paddingLeft = item.level === 3 ? "1rem" : "0";
      const a = document.createElement("a");
      a.href = `#${item.id}`;
      a.textContent = item.text;
      a.className = "block truncate py-1 text-sm text-fg-muted transition-colors hover:text-brand-300";
      a.onclick = (event) => {
        event.preventDefault();
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        document.getElementById(item.id)?.scrollIntoView({
          behavior: reducedMotion ? "instant" : "smooth",
          block: "start",
        });
      };
      li.appendChild(a);
      ul.appendChild(li);
    });

    nav.appendChild(ul);
    details.append(summary, nav);
    const body = document.querySelector(".markdown-body");
    body?.parentNode?.insertBefore(details, body);

    return () => details.remove();
  }, []);

  return null;
}
