#!/usr/bin/env node
/**
 * 缓存策略护栏。
 *
 * 背景：2026-12 的 Fluid CPU 超额事故，根因是页面与数据层都用了 60 秒缓存，
 * 导致爬虫每访问一次就触发一次 Markdown + Shiki 重渲染（171K 次 ISR 写入）。
 *
 * 规则：
 *   1. app/**\/{page,layout}.tsx 中 `export const revalidate = N` 不得小于 MIN_REVALIDATE；
 *      `false`（永久缓存，靠主动失效）允许。
 *   2. lib 下公开数据缓存 `revalidate: N` 不得小于 MIN_REVALIDATE；
 *      管理端短缓存（如 isAdminCached 30s）在 ALLOWLIST 中显式豁免。
 *
 * 调整阈值时必须同时更新 AGENTS.md 与 README 的缓存约定。
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const MIN_REVALIDATE = 600;
const ALLOWLIST = new Set(["lib/server/supabase.ts"]);

const root = process.cwd();
const errors = [];
let checked = 0;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === "__tests__" || entry === "node_modules") continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

/** 页面 / 布局的 ISR 周期 */
for (const file of walk(path.join(root, "app"))) {
  const rel = path.relative(root, file).replaceAll("\\", "/");
  if (!/\/(page|layout)\.tsx$/.test(rel)) continue;
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(/export\s+const\s+revalidate\s*=\s*(\d+)/g)) {
    checked++;
    const value = Number(match[1]);
    if (value > 0 && value < MIN_REVALIDATE) {
      errors.push(`${rel}: revalidate = ${value}（应 >= ${MIN_REVALIDATE}，或用主动失效 + false）`);
    }
  }
}

/** app 内组件的数据缓存（例如 Markdown 渲染结果） */
for (const file of walk(path.join(root, "app"))) {
  const rel = path.relative(root, file).replaceAll("\\", "/");
  if (!/\.(ts|tsx)$/.test(rel)) continue;
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(/revalidate:\s*(\d+)/g)) {
    checked++;
    const value = Number(match[1]);
    if (value > 0 && value < MIN_REVALIDATE) {
      errors.push(`${rel}: 组件缓存 revalidate: ${value}（应 >= ${MIN_REVALIDATE}）`);
    }
  }
}

/** 数据层 unstable_cache 周期 */
for (const file of walk(path.join(root, "lib"))) {
  const rel = path.relative(root, file).replaceAll("\\", "/");
  if (ALLOWLIST.has(rel)) continue;
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(/revalidate:\s*(\d+)/g)) {
    checked++;
    const value = Number(match[1]);
    if (value > 0 && value < MIN_REVALIDATE) {
      errors.push(`${rel}: unstable_cache revalidate: ${value}（应 >= ${MIN_REVALIDATE}）`);
    }
  }
}

if (errors.length) {
  console.error("❌ 缓存策略检查未通过：");
  for (const error of errors) console.error(`  - ${error}`);
  console.error(
    "\n短周期 ISR 会让爬虫访问变成重复重渲染，直接消耗 Fluid CPU 与 ISR 写入额度。" +
      "\n内容更新请用 revalidatePath / updateTag 主动失效，不要缩短缓存周期。",
  );
  process.exit(1);
}

console.log(`✅ 缓存策略检查通过（${checked} 处配置，阈值 ${MIN_REVALIDATE}s）`);
