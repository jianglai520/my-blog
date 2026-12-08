"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** 后台与登录页不上报 */
const SKIP_PREFIXES = ["/admin", "/login"];

/** Asia/Shanghai 的当天日期键，用于客户端「每天只上报一次」 */
function todayKey(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * 全站访客打点：路由变化时上报一次页面路径。
 * - 只上报 pathname，不采集任何个人信息
 * - 服务端按 (日期, 哈希) 去重，刷新不会增加 UV
 * - 客户端也按「每天一次」跳过重复上报：数据库本来也只记首条，
 *   多发的请求纯属函数调用浪费（曾占 /api/visit 约 400 次/天）
 * - 自动化浏览器（navigator.webdriver）与爬虫 UA 由两端共同过滤
 */
export default function VisitTracker() {
  const pathname = usePathname();
  const lastPath = useRef("");

  useEffect(() => {
    if (!pathname) return;
    if (SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return;
    if (typeof navigator !== "undefined" && navigator.webdriver) return;
    // StrictMode 下 effect 会执行两次，这里做一次客户端去重
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;

    // 同一访客同一天只上报一次；localStorage 不可用时退回服务端去重
    const storageKey = `visit-reported-${todayKey()}`;
    try {
      if (localStorage.getItem(storageKey)) return;
    } catch {
      // 隐私模式：忽略
    }

    const body = JSON.stringify({ path: pathname });
    fetch("/api/visit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    })
      .then((res) => {
        if (res.ok) {
          try {
            localStorage.setItem(storageKey, "1");
          } catch {
            // 忽略存储失败
          }
        }
      })
      .catch(() => {
        // 统计失败不影响页面
      });
  }, [pathname]);

  return null;
}
