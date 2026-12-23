import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { Marked } from "marked";
import { markedHighlight } from "marked-highlight";
import hljs from "highlight.js";

const root = process.cwd();
const out = path.join(root, process.env.SITE_OUT || "_site");
const BASE = process.env.SITE_BASE || "/ankits1802/";
const ORIGIN = "https://ankits1802.github.io";
const AUTHOR = "Ankit Kumar";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const human = (d) => `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

function frontMatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: raw };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (v.startsWith("[") && v.endsWith("]")) v = v.slice(1, -1).split(",").map((t) => t.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    if (v === "true") v = true;
    if (v === "false") v = false;
    data[kv[1].toLowerCase()] = v;
  }
  return { data, body: raw.slice(m[0].length) };
}

const resolveAsset = (href) => (/^(https?:|mailto:|#|\/)/.test(href) ? href : `${BASE}blog/${href.replace(/^\.\//, "")}`);

const marked = new Marked(
  markedHighlight({
    emptyLangClass: "hljs",
    langPrefix: "hljs language-",
    highlight(code, lang) {
      const language = hljs.getLanguage(lang) ? lang : "plaintext";
      return hljs.highlight(code, { language }).value;
    },
  }),
  {
    gfm: true,
    renderer: {
      image({ href, title, text }) {
        const t = title ? ` title="${esc(title)}"` : "";
        const img = `<img src="${esc(resolveAsset(href))}" alt="${esc(text)}"${t} loading="lazy">`;
        return title ? `<figure>${img}<figcaption>${esc(title)}</figcaption></figure>` : img;
      },
    },
  },
);

async function loadPosts() {
  const dir = path.join(root, "blog");
  if (!existsSync(dir)) return [];
  const posts = [];
  for (const name of await readdir(dir)) {
    if (!name.endsWith(".md") || name.startsWith("_") || name.toLowerCase() === "readme.md") continue;
    const { data, body } = frontMatter(await readFile(path.join(dir, name), "utf8"));
    if (data.draft === true && process.env.INCLUDE_DRAFTS !== "1") continue;
    const stem = name.replace(/\.md$/, "");
    const dated = stem.match(/^(\d{4}-\d{2}-\d{2})-(.+)$/);
    const date = new Date(`${data.date || (dated && dated[1]) || "1970-01-01"}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) throw new Error(`${name}: date must look like 2026-12-23`);
    if (!data.title) throw new Error(`${name}: add a title in the front matter`);
    const slug = data.slug || (dated ? dated[2] : stem);
    const words = body.split(/\s+/).filter(Boolean).length;
    const tags = Array.isArray(data.tags) ? data.tags : String(data.tags || "").split(",").map((t) => t.trim()).filter(Boolean);
    posts.push({
      slug,
      title: data.title,
      summary: data.summary || "",
      cover: data.cover ? resolveAsset(data.cover) : "",
      date,
      tags,
      minutes: Math.max(1, Math.round(words / 220)),
      html: marked.parse(body),
    });
  }
  posts.sort((a, b) => b.date - a.date || a.title.localeCompare(b.title));
  const seen = new Set();
  for (const p of posts) {
    if (seen.has(p.slug)) throw new Error(`two posts share the slug "${p.slug}"`);
    seen.add(p.slug);
  }
  return posts;
}

function page({ title, description, url, body, image }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#05070f">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:url" content="${ORIGIN}${url}">
<meta property="og:image" content="${image ? (image.startsWith("http") ? image : ORIGIN + image) : `${ORIGIN}${BASE}img/og.jpg`}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${ORIGIN}${url}">
<link rel="icon" href="${BASE}favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/atom+xml" title="${AUTHOR} · Writing" href="${BASE}feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${BASE}styles.css">
</head>
<body>
<header class="top solid">
  <div class="wrap">
    <a class="mark" href="${BASE}">Ankit Kumar</a>
    <nav aria-label="Sections">
      <a href="${BASE}#work">Work</a>
      <a class="wide" href="${BASE}#research">Research</a>
      <a href="${BASE}blog/">Writing</a>
      <a href="${BASE}#contact">Contact</a>
    </nav>
  </div>
</header>
<main>
${body}
</main>
<footer class="foot">
  <div class="wrap">
    <i>Full-time Thinker. Part-time Tinkerer.</i>
    <span>© ${AUTHOR} · <a href="${BASE}feed.xml">Feed</a></span>
  </div>
</footer>
</body>
</html>
`;
}

function postPage(p, newer, older) {
  const pager = newer || older
    ? `<nav class="pager" aria-label="More writing">${older ? `<a href="${BASE}blog/${older.slug}/"><small>Earlier</small><b>${esc(older.title)}</b></a>` : ""}${newer ? `<a class="next" href="${BASE}blog/${newer.slug}/"><small>Later</small><b>${esc(newer.title)}</b></a>` : ""}</nav>`
    : "";
  const body = `<article class="article">
  <div class="wrap">
    <header>
      <p class="kicker"><a href="${BASE}blog/" style="text-decoration:none">Writing</a></p>
      <h1>${esc(p.title)}</h1>
      <p class="byline"><time datetime="${p.date.toISOString().slice(0, 10)}">${human(p.date)}</time><span>${p.minutes} min read</span>${p.tags.map((t) => `<span>#${esc(t)}</span>`).join("")}</p>
      ${p.cover ? `<div class="cover"><img src="${esc(p.cover)}" alt=""></div>` : ""}
    </header>
    <div class="prose">
${p.html}
    </div>
    ${pager}
  </div>
</article>`;
  return page({ title: `${p.title} · ${AUTHOR}`, description: p.summary || p.title, url: `${BASE}blog/${p.slug}/`, body, image: p.cover });
}

function indexPage(posts) {
  const items = posts.map((p) => `<li><a href="${BASE}blog/${p.slug}/"><time datetime="${p.date.toISOString().slice(0, 10)}">${human(p.date)}</time><div><h2>${esc(p.title)}</h2>${p.summary ? `<p>${esc(p.summary)}</p>` : ""}</div></a></li>`).join("\n");
  const body = `<section class="article">
  <div class="wrap">
    <header>
      <p class="kicker">Writing</p>
      <h1>Notes from the work</h1>
      <p class="byline"><span>${posts.length} ${posts.length === 1 ? "post" : "posts"}</span><a href="${BASE}feed.xml">Subscribe by feed</a></p>
    </header>
    <ol class="index-list">
${items}
    </ol>
  </div>
</section>`;
  return page({ title: `Writing · ${AUTHOR}`, description: "Notes from building AI systems, research platforms and 3D museums.", url: `${BASE}blog/`, body });
}

function feed(posts) {
  const updated = (posts[0]?.date || new Date()).toISOString();
  const entries = posts.slice(0, 30).map((p) => `  <entry>
    <title>${esc(p.title)}</title>
    <link href="${ORIGIN}${BASE}blog/${p.slug}/"/>
    <id>${ORIGIN}${BASE}blog/${p.slug}/</id>
    <updated>${p.date.toISOString()}</updated>
    <summary>${esc(p.summary || p.title)}</summary>
    <content type="html">${esc(p.html)}</content>
  </entry>`).join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${AUTHOR} · Writing</title>
  <link href="${ORIGIN}${BASE}blog/"/>
  <link rel="self" href="${ORIGIN}${BASE}feed.xml"/>
  <id>${ORIGIN}${BASE}blog/</id>
  <updated>${updated}</updated>
  <author><name>${AUTHOR}</name></author>
${entries}
</feed>
`;
}

function card(p) {
  return `<a class="post-card reveal" href="blog/${p.slug}/"><time datetime="${p.date.toISOString().slice(0, 10)}">${human(p.date)} · ${p.minutes} min</time><h3>${esc(p.title)}</h3>${p.summary ? `<p>${esc(p.summary)}</p>` : ""}</a>`;
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(path.join(root, "site"), out, { recursive: true });

const posts = await loadPosts();
let home = await readFile(path.join(out, "index.html"), "utf8");
const slot = '<div class="posts" id="posts"></div>';
if (!home.includes(slot)) throw new Error("the home page lost its posts slot");

if (posts.length) {
  if (existsSync(path.join(root, "blog", "images"))) await cp(path.join(root, "blog", "images"), path.join(out, "blog", "images"), { recursive: true });
  for (let i = 0; i < posts.length; i++) {
    const dir = path.join(out, "blog", posts[i].slug);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "index.html"), postPage(posts[i], posts[i - 1], posts[i + 1]));
  }
  await writeFile(path.join(out, "blog", "index.html"), indexPage(posts));
  await writeFile(path.join(out, "feed.xml"), feed(posts));
  home = home
    .replace(slot, `<div class="posts" id="posts">${posts.slice(0, 3).map(card).join("")}</div>`)
    .replace('<section class="section" id="writing" hidden>', '<section class="section" id="writing">')
    .replace('<a href="#writing" id="nav-writing" hidden>', '<a href="#writing" id="nav-writing">');
} else {
  home = home.replace('<link rel="alternate" type="application/atom+xml" title="Ankit Kumar · Writing" href="feed.xml">\n', "");
}
await writeFile(path.join(out, "index.html"), home);
console.log(`built ${out} with ${posts.length} ${posts.length === 1 ? "post" : "posts"}`);
