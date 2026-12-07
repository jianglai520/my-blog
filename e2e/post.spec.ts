import { test, expect } from "@playwright/test";

test("文章详情页渲染 Markdown 正文", async ({ page }) => {
  // 从首页动态获取第一篇文章链接，避免依赖固定文章 id（可能被删/slug 变化）
  await page.goto("/");
  const firstLink = page.locator("h3 a").first();
  await expect(firstLink).toBeVisible();
  const href = await firstLink.getAttribute("href");
  expect(href).toMatch(/^\/posts\//);

  await page.goto(href!);
  await expect(page.locator(".markdown-body")).toBeVisible();
  await expect(page.locator("h1").first()).toBeVisible();

  // 评论区存在
  await expect(page.getByText("写评论")).toBeVisible();
  await expect(page.getByLabel("昵称")).toBeVisible();
  await expect(page.getByLabel("内容")).toBeVisible();
});

test("移动端长代码不会撑宽文章页面", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/posts/76");
  await expect(page.locator(".markdown-body pre").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const code = page.locator(".markdown-body pre").first();
  const widths = await code.evaluate((element) => ({
    client: element.clientWidth,
    scroll: element.scrollWidth,
  }));
  expect(widths.scroll).toBeGreaterThan(widths.client);
  await code.evaluate((element) => { element.scrollLeft = 100; });
  expect(await code.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test("更新日志移动端保持页面宽度", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/logs");
  await expect(page.getByRole("heading", { name: "更新日志" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("404 页面正常（不存在的文章）", async ({ page }) => {
  const res = await page.goto("/posts/this-post-does-not-exist-12345");
  expect(res?.status()).toBe(404);
});
