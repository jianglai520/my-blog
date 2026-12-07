"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export default function HomeSearch() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const editing =
        target?.matches("input, textarea, select") || target?.isContentEditable;
      const commandSearch = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (event.altKey || (editing && !commandSearch)) return;

      if ((event.key === "/" && !editing) || commandSearch) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function submit() {
    const query = value.trim();
    if (query) router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  return (
    <form
      role="search"
      className="home-search flex w-full flex-wrap items-center gap-3 rounded-xl bg-ink-950 px-4 py-3 text-white shadow-lg sm:flex-nowrap sm:px-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="home-search" className="shrink-0 font-display text-base font-semibold sm:text-lg">
        今天想读什么？
      </label>
      <div className="order-3 flex w-full min-w-0 items-center rounded-lg bg-white focus-within:ring-2 focus-within:ring-glow-400 sm:order-none sm:w-auto sm:flex-1">
        <Search className="ml-3 shrink-0 text-slate-500" size={17} aria-hidden="true" />
        <input
          ref={inputRef}
          id="home-search"
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="搜索 Redis、Agent、面试…"
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-500"
        />
        <kbd className="mr-3 hidden rounded border border-slate-300 px-1.5 py-0.5 font-sans text-[10px] text-slate-500 sm:inline">
          Ctrl K
        </kbd>
      </div>
      <button
        type="submit"
        className="shrink-0 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
      >
        搜索
      </button>
    </form>
  );
}
