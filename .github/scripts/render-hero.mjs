import { chromium } from "playwright";
import http from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const site = path.resolve(process.env.SITE_DIR || "_site");
const assets = path.resolve("assets");
const out = path.resolve(process.env.OUT_DIR || "out");
const frames = path.resolve(process.env.FRAMES_DIR || "hero-frames");
const fps = Number(process.env.FPS || 20);
const dpr = Number(process.env.DPR || 2);
const only = new Set((process.env.ONLY || "hero,og,svg,previews,mockups").split(","));
const width = 1200;
const height = 430;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".css": "text/css", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".xml": "application/xml" };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  let p = decodeURIComponent(url.pathname);
  let base = site;
  if (p.startsWith("/ankits1802/")) p = p.slice("/ankits1802".length);
  else if (p.startsWith("/assets/")) {
    base = assets;
    p = p.slice("/assets".length);
  }
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(base, p);
  if (!file.startsWith(base)) {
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
const origin = "http://127.0.0.1:4173/ankits1802/";
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const watch = (page, label) => {
  page.on("pageerror", (error) => {
    console.error(`[${label} page error] ${error.message}`);
    process.exitCode = 1;
  });
  page.on("console", (m) => m.type() === "error" && console.error(`[${label} console] ${m.text()}`));
};

if (only.has("hero")) {
  await rm(frames, { recursive: true, force: true });
  await mkdir(frames, { recursive: true });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  watch(page, "hero");
  await page.goto(`${origin}index.html?capture=1&dpr=${dpr}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__hero?.ready === true, null, { timeout: 120000 });
  const loop = await page.evaluate(() => window.__hero.loop);
  const count = Math.round(loop * fps);
  for (let i = 0; i < count; i++) {
    await page.evaluate((t) => window.__hero.render(t), (i / count) * loop);
    await page.screenshot({ path: path.join(frames, `f${String(i).padStart(4, "0")}.png`), omitBackground: true, clip: { x: 0, y: 0, width, height } });
  }
  await page.evaluate((t) => window.__hero.render(t), loop);
  await page.screenshot({ path: path.join(out, "seam-end.png"), omitBackground: true, clip: { x: 0, y: 0, width, height } });
  console.log(`rendered ${count} frames at ${fps} fps and ${dpr}x, loop ${loop}s`);
  await page.close();
}

if (only.has("og")) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  watch(page, "og");
  await page.goto(`${origin}index.html?capture=1&og=1&dpr=1`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__hero?.ready === true, null, { timeout: 120000 });
  await page.evaluate(() => window.__hero.render(2.2));
  await page.screenshot({ path: path.join(out, "og.jpg"), type: "jpeg", quality: 90, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await page.close();
}

if (only.has("svg")) {
  const page = await browser.newPage({ viewport: { width: 1240, height: 800 }, deviceScaleFactor: 1 });
  watch(page, "svg");
  for (const name of ["stack", "rag", "journey", "footer"]) {
    await page.setContent(`<body style="margin:0;padding:20px;background:#0d1117"><img id="i" src="http://127.0.0.1:4173/assets/${name}.svg" width="1200"></body>`);
    await page.waitForFunction(() => document.getElementById("i").complete);
    await page.waitForTimeout(4500);
    const box = await page.locator("#i").boundingBox();
    await page.screenshot({ path: path.join(out, `svg-${name}.png`), clip: { x: 0, y: 0, width: 1240, height: Math.ceil(box.height + 40) } });
  }
  await page.close();
}

if (only.has("previews")) {
  for (const [label, size] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }], ["laptop", { width: 1536, height: 640 }]]) {
    const view = await browser.newPage({ viewport: size, deviceScaleFactor: label === "phone" ? 2 : 1 });
    watch(view, label);
    await view.goto(`${origin}index.html`, { waitUntil: "networkidle" });
    await view.waitForTimeout(1500);
    const story = await view.evaluate(() => document.getElementById("story").offsetHeight - innerHeight);
    for (const [name, at] of [["0-top", 0], ["1-morph", 0.3], ["2-build", 0.62], ["3-end", 1]]) {
      await view.evaluate((y) => window.scrollTo(0, y), Math.round(story * at));
      await view.waitForTimeout(1800);
      await view.screenshot({ path: path.join(out, `${label}-${name}.png`) });
    }
    if (label !== "laptop") {
      await view.evaluate(() => document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in")));
      const stops = await view.evaluate(() => {
        const ids = ["work", "open-source", "experience", "research", "recognition", "writing", "contact"];
        const marks = [];
        for (const id of ids) {
          const el = document.getElementById(id);
          if (!el || el.hidden) continue;
          const top = el.getBoundingClientRect().top + scrollY - 68;
          const end = top + el.offsetHeight;
          for (let y = top, n = 0; y < end - 200 && n < 6; y += innerHeight - 120, n++) marks.push([`${id}-${n}`, Math.round(y)]);
        }
        return marks;
      });
      for (const [name, y] of stops) {
        await view.evaluate((v) => window.scrollTo(0, v), y);
        await view.waitForTimeout(350);
        await view.screenshot({ path: path.join(out, `${label}-s-${name}.jpg`), type: "jpeg", quality: 78 });
      }
    }
    await view.close();
  }
  if (existsSync(path.join(site, "blog", "index.html"))) {
    const view = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(view, "blog");
    await view.goto(`${origin}blog/`, { waitUntil: "networkidle" });
    await view.screenshot({ path: path.join(out, "blog-index.png") });
    const first = await view.locator(".index-list a").first().getAttribute("href");
    await view.goto(`http://127.0.0.1:4173${first}`, { waitUntil: "networkidle" });
    await view.screenshot({ path: path.join(out, "blog-post.jpg"), type: "jpeg", quality: 75, fullPage: true });
    await view.close();
  }
}

if (only.has("capture")) {
  const shots = [
    { id: "kalavigyan-home", url: "https://kalavigyan.vercel.app/" },
    { id: "kalavigyan-cite", url: "https://kalavigyan.vercel.app/crafts/Kutch-Ajrakh", click: "button.kv-cite" },
    { id: "kalavigyan-map", url: "https://kalavigyan.vercel.app/map" },
    { id: "field-repository", url: "https://field-repository.vercel.app/" },
    { id: "designer-repository", url: "https://designer-repository.vercel.app/" },
    { id: "bodha", url: "https://www.bodhaai.co/" },
    { id: "bodha-sample", url: "https://www.bodhaai.co/", text: "Try it on a sample note" },
    { id: "autosql", url: "https://ankits1802-autosql.vercel.app/editor" },
    { id: "anandak", url: "https://anandak-assessment.vercel.app/" },
  ];
  const dir = path.join(out, "capture");
  await mkdir(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1.5, colorScheme: "light", reducedMotion: "reduce" });
  for (const shot of shots) {
    const page = await context.newPage();
    try {
      await page.goto(shot.url, { waitUntil: "networkidle", timeout: 90000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(2500);
      if (shot.text) {
        const y = await page.getByText(shot.text, { exact: false }).first().evaluate((el) => el.getBoundingClientRect().top + scrollY - 110);
        await page.evaluate((v) => window.scrollTo(0, v), y);
        await page.waitForTimeout(1500);
      }
      if (shot.click) {
        const chip = page.locator(shot.click).first();
        const y = await chip.evaluate((el) => el.getBoundingClientRect().top + scrollY - 260);
        await page.evaluate((v) => window.scrollTo(0, v), y);
        await page.waitForTimeout(800);
        await chip.click();
        await page.waitForTimeout(1200);
      }
      await page.screenshot({ path: path.join(dir, `${shot.id}.png`) });
      console.log(`captured ${shot.id}`);
    } catch (error) {
      console.error(`capture ${shot.id} failed: ${error.message.split("\n")[0]}`);
    }
    await page.close();
  }
  await context.close();
}

if (only.has("mockups")) {
  const dir = path.join(site, "img", "work");
  const list = existsSync(dir) ? (await readdir(dir)).filter((f) => /\.(webp|jpe?g|png)$/.test(f) && !f.startsWith("gateway-") && f !== "immersive-episteme.webp") : [];
  const mock = path.join(out, "mockups");
  await mkdir(mock, { recursive: true });
  const view = await browser.newPage({ viewport: { width: 840, height: 620 }, deviceScaleFactor: 1.5 });
  watch(view, "mockups");
  const hosts = JSON.parse(process.env.MOCKUP_HOSTS || "{}");
  for (const file of list) {
    const id = file.replace(/\.[^.]+$/, "");
    await view.setContent(`<!doctype html><html><head><link rel="stylesheet" href="${origin}styles.css"><style>html,body{background:transparent!important}body{padding:20px}.frame{box-shadow:0 18px 40px -18px rgba(0,0,0,.7)}</style></head><body><div class="frame" id="f"><div class="bar"><i></i><i></i><i></i><span>${hosts[id] || ""}</span></div><img src="${origin}img/work/${file}"></div></body></html>`, { waitUntil: "networkidle" });
    const box = await view.locator("#f").boundingBox();
    await view.screenshot({ path: path.join(mock, `${id}.png`), omitBackground: true, clip: { x: box.x - 1, y: box.y - 1, width: box.width + 2, height: box.height + 2 } });
  }
  console.log(`framed ${list.length} screenshots`);
  await view.close();
}

await browser.close();
server.close();
