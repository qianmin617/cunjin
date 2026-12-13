import { chromium } from "playwright-core";
const BASE = "http://localhost:3210";
const b = await chromium.launch({ channel: "msedge", headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 940 } });
const pages = [["today", "/today"], ["tasks", "/tasks"], ["week", "/week"], ["review", "/review"], ["settings", "/settings"]];
for (const [name, path] of pages) {
  await p.goto(BASE + path, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  if (name === "review") {
    await p.getByRole("button", { name: "哪一类最耗时？" }).click();
    await p.locator('[role="log"]').getByText(/分钟|小时/).first().waitFor({ timeout: 20000 });
    await p.waitForTimeout(400);
  }
  await p.screenshot({ path: `shots/${name}.png`, fullPage: name === "review" });
}
await p.goto(BASE + "/today", { waitUntil: "networkidle" });
await p.evaluate(() => { localStorage.setItem("theme", "dark"); document.documentElement.classList.add("dark"); });
await p.waitForTimeout(500);
await p.screenshot({ path: "shots/today-dark.png" });
await p.evaluate(() => { localStorage.removeItem("theme"); document.documentElement.classList.remove("dark"); });
await p.setViewportSize({ width: 390, height: 844 });
await p.goto(BASE + "/today", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
await p.screenshot({ path: "shots/today-mobile.png" });
await b.close();
console.log("shots ok");
