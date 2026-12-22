"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

/** 导航搜索框：输入防抖后跳转 /search?q= */
export default function SearchBox() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleChange(q: string) {
    setValue(q);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const trimmed = q.trim();
      if (trimmed) {
        router.push(`/search?q=${encodeURIComponent(trimmed)}`);
      } else {
        router.push("/");
      }
    }, 400);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
      }}
      className="relative"
      role="search"
    >
      <Search
        size={14}
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-faint"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="搜索或问 AI…"
        aria-label="搜索文章"
        className="h-9 w-36 rounded-[10px] border border-ink-700 bg-ink-900 pl-8 pr-2.5 text-[13px] text-fg placeholder:text-fg-faint transition-all duration-200 focus:w-48 focus:border-ink-600 focus:outline-none"
      />
    </form>
  );
}
