import { chromium } from "playwright";
import http from "node:http";
import { mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("site");
const out = path.resolve(process.env.FRAMES_DIR || "hero-frames");
const fps = Number(process.env.FPS || 24);
const dpr = Number(process.env.DPR || 1);
const width = 1200;
const height = 430;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".css": "text/css" };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const file = path.join(root, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(4173, "127.0.0.1", resolve));
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
page.on("console", (message) => console.log(`[page] ${message.type()}: ${message.text()}`));
page.on("pageerror", (error) => {
  console.error(`[page error] ${error.message}`);
  process.exitCode = 1;
});
await page.goto(`http://127.0.0.1:4173/index.html?capture=1&dpr=${dpr}`, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__hero?.ready === true, null, { timeout: 120000 });
const loop = await page.evaluate(() => window.__hero.loop);
const frames = Math.round(loop * fps);
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => window.__hero.render(t), (i / frames) * loop);
  await page.screenshot({ path: path.join(out, `f${String(i).padStart(4, "0")}.png`), omitBackground: true, clip: { x: 0, y: 0, width, height } });
}
console.log(`rendered ${frames} frames at ${fps} fps, loop ${loop}s`);

const previews = path.resolve(process.env.PREVIEW_DIR || "site-previews");
await rm(previews, { recursive: true, force: true });
await mkdir(previews, { recursive: true });
for (const [label, size] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
  const view = await browser.newPage({ viewport: size, deviceScaleFactor: 2 });
  view.on("pageerror", (error) => {
    console.error(`[${label} page error] ${error.message}`);
    process.exitCode = 1;
  });
  await view.goto("http://127.0.0.1:4173/index.html", { waitUntil: "networkidle" });
  await view.waitForTimeout(1500);
  const story = await view.evaluate(() => document.getElementById("story").offsetHeight - innerHeight);
  for (const [name, at] of [["0-top", 0], ["1-craft", 0.2], ["2-handover", 0.42], ["3-intelligence", 0.6], ["4-bridge", 0.95]]) {
    await view.evaluate((y) => window.scrollTo(0, y), Math.round(story * at));
    await view.waitForTimeout(1600);
    await view.screenshot({ path: path.join(previews, `${label}-${name}.png`) });
  }
  await view.evaluate(() => document.getElementById("work").scrollIntoView());
  await view.waitForTimeout(800);
  await view.screenshot({ path: path.join(previews, `${label}-5-work.png`) });
  await view.close();
}
await browser.close();
server.close();
