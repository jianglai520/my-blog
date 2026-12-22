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
      className="home-search flex w-full items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="home-search" className="sr-only">
        站内搜索
      </label>
      <div className="home-search-field flex min-w-0 flex-1 items-center border px-3">
        <Search size={15} className="shrink-0 text-fg-faint" aria-hidden="true" />
        <input
          ref={inputRef}
          id="home-search"
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="搜索 Redis、Agent、面试复盘…"
          className="min-w-0 flex-1 bg-transparent px-2.5 py-2.5 text-sm text-fg outline-none placeholder:text-fg-faint"
        />
        <kbd className="hidden shrink-0 rounded border border-ink-700 px-1.5 py-0.5 font-sans text-meta text-fg-faint sm:inline">
          ⌘K
        </kbd>
      </div>
      <button type="submit" className="shrink-0">
        搜索
      </button>
    </form>
  );
}
