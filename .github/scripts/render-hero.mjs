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
await browser.close();
server.close();
