// elysia1111.cv — Zero-dependency single-file Cloudflare Worker
// Binding: D1 -> env.DB ; Secret -> env.ADMIN_PASSWORD
// Tokyo Digital Media Exhibition (JP / 中文 Bilingual · Swiss Hairline Grid · 60fps Canvas)
// All HTML templates with inline JS/regex use String.raw.

const SESSION_COOKIE = "elysia_admin_session";
const SESSION_TTL = 60 * 60 * 24 * 7;
const VERSION = "2026.12.13b";
const LIMIT_POSTS = 200;
const LIMIT_PROJECTS = 200;
const LIMIT_GUESTBOOK = 100;
const CACHE_PUBLIC = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";
const CACHE_PRIVATE = "no-store";

// ---------- Core Utilities ----------
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function safeUrl(str) {
  const s = String(str || "").trim();
  return /^(https?:\/\/|mailto:|\/)/i.test(s) ? s : "";
}
function jsonSafe(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
function stripTags(str) {
  return String(str ?? "").replace(/<[^>]*>/g, "");
}
function clamp(str, n) {
  return String(str ?? "").slice(0, n);
}
function hashStr(s) {
  let h = 2166136261;
  const v = String(s || "");
  for (let i = 0; i < v.length; i++) {
    h ^= v.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------- Bilibili BV & Media Classification ----------
function extractBvid(input) {
  const s = String(input || "");
  const m = s.match(/BV([0-9A-Za-z]{10})/);
  return m ? "BV" + m[1] : "";
}
function isBilibiliVideo(url) {
  return Boolean(extractBvid(url));
}
function isDirectVideoUrl(url) {
  const s = String(url || "").trim();
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(s);
}
function isPlaygroundUrl(url) {
  const s = String(url || "").toLowerCase();
  return /(\/playground|\/game|three|interactive|demo)/.test(s);
}
function projectKind(p) {
  const t = String(p.tech_stack || "").toLowerCase();
  if (isBilibiliVideo(p.demo_url) || isDirectVideoUrl(p.demo_url) || t.includes("视频") || t.includes("動画") || t.includes("video")) return "video";
  if (isPlaygroundUrl(p.demo_url) || t.includes("3d") || t.includes("互动") || t.includes("インタラクティブ") || t.includes("webgl") || t.includes("three")) return "interactive";
  return "web";
}
function classifyWork(p) {
  if (p && p.category && ["3d", "video", "ai", "web"].includes(p.category)) return p.category;
  const t = String((p && p.tech_stack) || "").toLowerCase();
  const title = String((p && p.title) || "").toLowerCase();
  if (isBilibiliVideo(p && p.demo_url) || isDirectVideoUrl(p && p.demo_url) || t.includes("video") || t.includes("動画") || t.includes("视频") || t.includes("cinema")) return "video";
  if (t.includes("aigc") || t.includes("comfyui") || t.includes("diffusion") || t.includes("ai") || t.includes("rag") || title.includes("aigc")) return "ai";
  if (isPlaygroundUrl(p && p.demo_url) || t.includes("3d") || t.includes("webgl") || t.includes("glsl") || t.includes("three") || t.includes("shader") || t.includes("インタラクティブ") || t.includes("互动")) return "3d";
  return "web";
}

// ---------- Procedural Architectural SVG Blueprints ----------
function coverSvg(title, seed, cat) {
  const h = hashStr(String(title || "") + "|" + String(seed || ""));
  const mode = cat || "web";
  const gid = "ex" + (h % 99999);
  const accent = mode === "3d" ? "#38BDF8" : mode === "video" ? "#F472B6" : mode === "ai" ? "#A78BFA" : "#38BDF8";
  const accent2 = mode === "video" ? "#A78BFA" : mode === "ai" ? "#F472B6" : "#38BDF8";
  let grid = "";
  for (let x = 40; x < 640; x += 40) {
    grid += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="360" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>';
  }
  for (let y = 40; y < 360; y += 40) {
    grid += '<line x1="0" y1="' + y + '" x2="640" y2="' + y + '" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>';
  }
  let art = "";
  if (mode === "3d") {
    let lines = "";
    for (let row = 0; row < 8; row++) {
      const baseY = 95 + row * 24;
      let d = "M 60 " + baseY;
      for (let x = 60; x <= 580; x += 20) {
        const amp = Math.sin((x + h + row * 37) * 0.025) * 18 + Math.cos((x - row * 22) * 0.04) * 9;
        d += " L " + x + " " + (baseY + amp).toFixed(1);
      }
      lines += '<path d="' + d + '" fill="none" stroke="' + (row % 2 === 0 ? accent : accent2) + '" stroke-opacity="' + (0.28 + row * 0.08).toFixed(2) + '" stroke-width="1.2"/>';
    }
    art = lines + '<rect x="52" y="52" width="536" height="256" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>';
  } else if (mode === "video") {
    const cx = 320, cy = 180;
    art = '<circle cx="' + cx + '" cy="' + cy + '" r="108" fill="none" stroke="' + accent + '" stroke-opacity="0.45" stroke-width="1.2"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="72" fill="none" stroke="' + accent2 + '" stroke-opacity="0.65" stroke-width="1" stroke-dasharray="4 6"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="28" fill="none" stroke="#F4F5F8" stroke-opacity="0.7" stroke-width="1"/>' +
      '<line x1="90" y1="180" x2="550" y2="180" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>' +
      '<line x1="320" y1="36" x2="320" y2="324" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>' +
      '<rect x="76" y="48" width="488" height="264" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>' +
      '<polygon points="310,166 310,194 336,180" fill="' + accent + '" fill-opacity="0.88"/>';
  } else if (mode === "ai") {
    art = '<rect x="64" y="64" width="150" height="232" fill="none" stroke="' + accent + '" stroke-opacity="0.6" stroke-width="1.2"/>' +
      '<rect x="245" y="64" width="150" height="232" fill="none" stroke="' + accent2 + '" stroke-opacity="0.85" stroke-width="1.4"/>' +
      '<rect x="426" y="64" width="150" height="232" fill="none" stroke="' + accent + '" stroke-opacity="0.6" stroke-width="1.2"/>' +
      '<circle cx="139" cy="150" r="34" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>' +
      '<polygon points="320,104 358,180 320,256 282,180" fill="none" stroke="' + accent2 + '" stroke-width="1.3"/>' +
      '<circle cx="501" cy="150" r="34" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1" stroke-dasharray="3 4"/>' +
      '<line x1="214" y1="180" x2="245" y2="180" stroke="' + accent + '" stroke-width="1.2"/>' +
      '<line x1="395" y1="180" x2="426" y2="180" stroke="' + accent2 + '" stroke-width="1.2"/>';
  } else {
    art = '<rect x="70" y="66" width="500" height="228" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>' +
      '<line x1="70" y1="120" x2="570" y2="120" stroke="' + accent + '" stroke-opacity="0.45" stroke-width="1"/>' +
      '<line x1="240" y1="66" x2="240" y2="294" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>' +
      '<circle cx="155" cy="206" r="38" fill="none" stroke="' + accent + '" stroke-width="1.4"/>' +
      '<circle cx="405" cy="206" r="56" fill="none" stroke="' + accent2 + '" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="5 5"/>' +
      '<line x1="193" y1="206" x2="349" y2="206" stroke="' + accent + '" stroke-width="1.2"/>' +
      '<rect x="387" y="188" width="36" height="36" fill="none" stroke="#F4F5F8" stroke-opacity="0.7" stroke-width="1"/>';
  }
  return '<svg class="gen-cover" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Exhibition Blueprint">' +
    '<defs><radialGradient id="' + gid + '" cx="50%" cy="48%" r="65%"><stop offset="0%" stop-color="' + accent + '" stop-opacity="0.16"/><stop offset="100%" stop-color="#07070A" stop-opacity="1"/></radialGradient></defs>' +
    '<rect width="640" height="360" fill="#07070A"/><rect width="640" height="360" fill="url(#' + gid + ')"/>' + grid + art +
    '<path d="M18 30 L18 18 L30 18 M610 18 L622 18 L622 30 M18 330 L18 342 L30 342 M610 342 L622 342 L622 330" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>' +
    '</svg>';
}

function pillarIconSvg(idx) {
  if (idx === 0) {
    return '<svg viewBox="0 0 40 40" class="pillar-svg" aria-hidden="true"><polygon points="20,4 35,13 35,27 20,36 5,27 5,13" fill="none" stroke="currentColor" stroke-width="1.3"/><line x1="20" y1="4" x2="20" y2="36" stroke="var(--cyan)" stroke-width="1"/><line x1="5" y1="13" x2="35" y2="27" stroke="currentColor" stroke-opacity="0.5" stroke-width="1"/><line x1="35" y1="13" x2="5" y2="27" stroke="currentColor" stroke-opacity="0.5" stroke-width="1"/></svg>';
  }
  if (idx === 1) {
    return '<svg viewBox="0 0 40 40" class="pillar-svg" aria-hidden="true"><rect x="6" y="8" width="12" height="24" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="22" y="8" width="12" height="24" fill="none" stroke="var(--pink)" stroke-width="1.2"/><circle cx="20" cy="20" r="4" fill="none" stroke="currentColor" stroke-width="1.3"/><line x1="12" y1="20" x2="28" y2="20" stroke="var(--cyan)" stroke-width="1" stroke-dasharray="2 2"/></svg>';
  }
  return '<svg viewBox="0 0 40 40" class="pillar-svg" aria-hidden="true"><rect x="4" y="6" width="32" height="28" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 26 L15 19 L22 23 L32 12" fill="none" stroke="var(--cyan)" stroke-width="1.4"/><circle cx="32" cy="12" r="2.2" fill="var(--pink)"/><line x1="4" y1="13" x2="36" y2="13" stroke="currentColor" stroke-opacity="0.35" stroke-width="1"/></svg>';
}

// ---------- Markdown ----------
function estimateReadTime(md) {
  const text = String(md || "");
  const cjk = (text.match(/[\u3040-\u30ff\u4e00-\u9fa5]/g) || []).length;
  const words = (text.replace(/[\u3040-\u30ff\u4e00-\u9fa5]/g, " ").match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(1, Math.ceil(cjk / 350 + words / 200));
}
function slugifyHeading(text) {
  return String(text || "").toLowerCase().replace(/[`*_\[\]()#]/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fa5]+/g, "-").replace(/^-+|-+$/g, "") || "section";
}
function renderMarkdown(md) {
  const src = String(md ?? "").replace(/\r\n/g, "\n");
  const codeBlocks = [];
  const text = src.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const label = lang ? '<span class="code-lang">' + escapeHtml(lang) + '</span>' : "";
    codeBlocks.push('<div class="code-wrap"><pre class="code-block">' + label + '<code>' + escapeHtml(code.trimEnd()) + '</code></pre><button class="copy-btn" type="button" data-copy="' + idx + '" data-i18n="copy_code">COPY</button></div>');
    return "@@CODEBLOCK_" + idx + "@@";
  });
  const lines = text.split("\n");
  const out = [], toc = [];
  let inList = false, headingIndex = 0;
  const inline = (s) => escapeHtml(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^@@CODEBLOCK_\d+@@$/.test(line.trim())) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(line.trim()); continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      if (inList) { out.push("</ul>"); inList = false; }
      const level = h[1].length, content = h[2];
      const id = "h-" + (headingIndex++) + "-" + slugifyHeading(content);
      if (level >= 2) toc.push({ level, id, title: content.replace(/[`*]/g, "") });
      out.push("<h" + level + ' id="' + id + '">' + inline(content) + "</h" + level + ">"); continue;
    }
    if (/^>\s?/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push("<blockquote>" + inline(line.replace(/^>\s?/, "")) + "</blockquote>");
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push("<li>" + inline(line.replace(/^[-*]\s+/, "")) + "</li>");
    } else if (line.trim() === "") {
      if (inList) { out.push("</ul>"); inList = false; }
    } else {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push("<p>" + inline(line) + "</p>");
    }
  }
  if (inList) out.push("</ul>");
  return { html: out.join("\n").replace(/@@CODEBLOCK_(\d+)@@/g, (_, i) => codeBlocks[Number(i)] || ""), toc };
}
function tocHtml(toc) {
  if (!toc.length) return "";
  return '<nav class="toc"><div class="toc-title" data-i18n="toc_title">INDEX</div><ul>' + toc.map((t) => '<li class="toc-lv' + t.level + '"><a href="#' + t.id + '">' + escapeHtml(t.title) + "</a></li>").join("") + "</ul></nav>";
}
function slugify(input) {
  const base = String(input || "").toLowerCase().trim()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fa5-]+/g, "-").replace(/^-+|-+$/g, "");
  return base || "post-" + Date.now();
}

// ---------- Responses ----------
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Worker-Version": VERSION,
      ...extra,
    },
  });
}
function html(body, status = 200, cache = CACHE_PUBLIC) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Worker-Version": VERSION,
    },
  });
}

// ---------- Auth ----------
function getCookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}
async function sha256(str) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)));
}
async function verifyPassword(input, expected) {
  if (!expected) return false;
  const a = await sha256(input), b = await sha256(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function extractToken(request) {
  const auth = request.headers.get("Authorization") || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7);
  return getCookie(request, SESSION_COOKIE);
}
async function isAuthed(request, env) {
  const token = extractToken(request);
  if (!token) return false;
  const row = await env.DB.prepare("SELECT expires_at FROM sessions WHERE token = ?").bind(token).first();
  if (!row) return false;
  if (row.expires_at < Math.floor(Date.now() / 1000)) {
    await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    return false;
  }
  return true;
}
async function createSession(env) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare("INSERT INTO sessions (token, expires_at) VALUES (?, ?)").bind(token, Math.floor(Date.now() / 1000) + SESSION_TTL).run();
  return token;
}

// ---------- Schema Initialization (Idempotent, Never Drops Data) ----------
const schemaCache = new WeakMap();
function ensureSchema(env) {
  const db = env.DB;
  if (!schemaCache.has(db)) {
    schemaCache.set(db, Promise.all([
      db.prepare("CREATE TABLE IF NOT EXISTS guestbook (id INTEGER PRIMARY KEY AUTOINCREMENT, nickname TEXT NOT NULL, message TEXT NOT NULL, website TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))").run(),
      db.prepare("CREATE TABLE IF NOT EXISTS post_likes (post_id INTEGER PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0)").run(),
    ]).catch(() => null));
  }
  return schemaCache.get(db);
}

const jaMigrated = new WeakMap();
function ensureJaDefaults(env) {
  const db = env.DB;
  if (!jaMigrated.has(db)) {
    jaMigrated.set(db, (async () => {
      const marker = await db.prepare("SELECT value FROM site_settings WHERE key = ?").bind("ja_migrated").first();
      if (marker) return;
      await db.batch([
        db.prepare("UPDATE site_settings SET value = ? WHERE key = 'headline' AND value = ?")
          .bind("こんにちは。わたしのデジタル空間へ。", "你好，欢迎来到我的个人空间"),
        db.prepare("UPDATE site_settings SET value = ? WHERE key = 'bio' AND value = ?")
          .bind("ブログ記事と制作実績をまとめています。管理画面からいつでも編集できます。", "这里记录我的博客文章与精选作品。登录 /admin 后台即可随时编辑这段简介。"),
        db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('ja_migrated', '1')"),
      ]);
    })().catch(() => null));
  }
  return jaMigrated.get(db);
}

// ---------- Settings & Curated Exhibition Data ----------
const SETTINGS_KEYS = [
  "site_name", "headline", "bio", "github_url", "email", "avatar_url",
  "skills", "role", "location", "status_text", "now_items", "skill_groups",
  "timeline_items", "toolkit_items", "bio_long", "quotes", "bilibili_url",
  "portfolio_pdf_url", "media_cdn_base"
];
const DEFAULT_HEADLINE = "こんにちは。わたしのデジタル空間へ。";
const DEFAULT_BIO = "ブログ記事と制作実績をまとめています。管理画面からいつでも編集できます。";

const DEFAULT_NOW = [
  { icon: "01", label: "リアルタイム WebGL / GLSL 空間表現の検証", detail: "IN PROGRESS" },
  { icon: "02", label: "2K 多視点 AIGC 映像生成パイプライン構築", detail: "RESEARCH" },
  { icon: "03", label: "ゼロ依存エッジ Web アーキテクチャ設計", detail: "DEPLOYED" },
  { icon: "04", label: "東京デジタルメディア研究ポートフォリオ編纂", detail: "ARCHIVE" },
];
const DEFAULT_SKILLS = [
  { name: "WebGL・リアルタイム 3D", color: "cyan", items: ["Three.js", "WebGL2", "GLSL Shaders", "Particle Systems", "Raymarching", "Procedural Geometry"] },
  { name: "映像表現・モーショングラフィックス", color: "pink", items: ["Cinema Pipeline", "Bilibili AV", "Shader Post-FX", "Kinetic Typography", "Audio-Reactive Visuals"] },
  { name: "生成AI・情報表現", color: "violet", items: ["ComfyUI", "Multi-View 2K", "Relighting", "RAG / Agents", "Data Visualization", "HCI Prototyping"] },
  { name: "Web・クラウドネイティブ", color: "cyan", items: ["TypeScript", "JavaScript ESM", "Cloudflare Workers", "D1 SQLite", "GCS / R2 CDN", "Docker"] },
];
const DEFAULT_TIMELINE = [
  { date: "2026", tag: "EXHIBITION", title: "東京デジタルメディア策展アーカイブ構築", title_zh: "构建东京数字媒体策展作品集架构", desc: "スイスのヘアライン・グリッドとリアルタイム WebGL/Canvas 表現を統合した日英中バイリンガル作品集へ刷新。", desc_zh: "以瑞士极细网格与实时 Canvas/Shader 算法重构个人作品集，打造中日双语数字媒体展馆。" },
  { date: "2025", tag: "RESEARCH", title: "生成式 AI × 2K キャラクター多視点生成研究", title_zh: "生成式 AI 与 2K 多视角角色管线研究", desc: "ComfyUI・制御ネット・再照明シェーダーを組み合わせた一貫性の高い映像・ビジュアル制作基盤を検証。", desc_zh: "结合 ComfyUI、多视角一致性约束与重光照流程，构建面向数字影像的高分辨率生成工作流。" },
  { date: "2024", tag: "SYSTEM", title: "Cloudflare Workers + D1 エッジ基盤開発", title_zh: "Cloudflare Workers + D1 边缘全栈系统上线", desc: "依存パッケージゼロ・単一ファイル ESM 構成で、10ms 以下の超低遅延ポートフォリオ＆CMS を実装。", desc_zh: "采用零 npm 依赖单文件 ESM 架构搭建边缘个人站、Markdown 博客与管理后台，响应延迟低于 10ms。" },
  { date: "NOW", tag: "LAB", title: "インタラクティブ空間とデータ可視化の探求", title_zh: "持续探索实时交互空间与信息可视化", desc: "実空間インスタレーションとウェブ技術が交差する表現言語を東京を拠点に実験中。", desc_zh: "持续推进实时图形算法、空间叙事与轻量化边缘 Web 交互实验。" },
];
const DEFAULT_TOOLKIT = [
  { name: "Cloudflare Workers + D1", desc: "Sub-10ms Edge Runtime & SQLite", url: "https://dash.cloudflare.com", icon: "CF" },
  { name: "Three.js / WebGL2", desc: "Real-time 3D & GLSL Shaders", url: "https://threejs.org", icon: "3D" },
  { name: "ComfyUI", desc: "Modular Diffusion & 2K Pipeline", url: "https://github.com/comfyanonymous/ComfyUI", icon: "AI" },
  { name: "Figma", desc: "Swiss Editorial Grids & Prototyping", url: "https://figma.com", icon: "FG" },
  { name: "VS Code", desc: "Primary Code & Shader Environment", url: "https://code.visualstudio.com", icon: "VS" },
  { name: "Google Cloud Storage", desc: "Tokyo Region Media & PDF Delivery", url: "https://cloud.google.com/storage", icon: "GC" },
];
const DEFAULT_QUOTES = [
  "複雑さはシステムに、静謐な明晰さは体験者に。",
  "光とグリッドのあいだに、技術の詩学が宿る。",
  "構造が美しければ、表現はおのずと軽やかになる。",
];

const CURATED_WORKS = [
  {
    id: -101,
    code: "W-01",
    year: "2026",
    category: "3d",
    title: "《サイバー竹簡》— 空間文字・地形インタラクション",
    title_zh: "《赛博竹简》— 空间文字与声波地形交互装置",
    description: "古代の竹簡が持つ縦書きのリズムを、リアルタイム WebGL 地形メッシュと粒子フィールドへ翻訳した空間メディア作品。",
    description_zh: "将东方竹简的纵排序列韵律转译为实时 3D 地形网格与粒子场，探索东方文献美学与数字媒体的空间对话。",
    tech_stack: "3D, WebGL, GLSL, Canvas 2D, HCI",
    demo_url: "/playground?mode=terrain",
    repo_url: "",
    cover_url: "",
    thesis_ja: "デジタル時代のテキストは平面スクロールに閉じ込められがちです。本研究では、古典的な「竹簡」の折り畳み構造と縦方向の時間軸を、リアルタイム波動地形（Wave Terrain）とポインタの位相干渉によって再構築しました。",
    thesis_zh: "数字时代的文本常被禁锢于单调的平面滚动。本作尝试将古代竹简的编联秩序与纵向时间轴，重构为可随指针位相扰动的实时 3D 波形地形与光栅切片。",
    pipeline_ja: "DPR 上限 2.0 に制御された Canvas/WebGL 透視投影パイプライン上で、18×28 ノードの動的干渉メッシュを 60fps で演算。ポインタ座標から放射状の波紋ベクトルを減衰伝播させ、視覚的な呼吸感を実現しています。",
    pipeline_zh: "在 DPR 限制 <= 2 的实时透视投影管线中，以 60fps 驱动动态干涉网格；通过鼠标矢量注入径向波纹衰减函数，实现零外部引擎依赖的丝滑空间反馈。",
    outcome_ja: "・CPU 負荷を抑えつつデスクトップ 60fps を安定維持\n・ラボ内の「03 WAVE TERRAIN」モードとして即時試遊可能",
    outcome_zh: "・桌面端稳定 60fps 实时运算，移动端自适应降采样\n・已集成至嵌入式数字媒体实验室 03 WAVE TERRAIN 模式",
    sort_order: 1
  },
  {
    id: -102,
    code: "W-02",
    year: "2025",
    category: "video",
    title: "《一平方メートルの星海》— 視聴覚空間シネマ",
    title_zh: "《一平方的星海》— 微观视听空间影像实验",
    description: "わずか一平方メートルの机上空間から広がる宇宙的スケールを、粒子シミュレーションと音響同期映像として編纂した短編映像作品。",
    description_zh: "以方寸桌面的微观光影为原点，结合粒子星云动力学与声画同步剪辑，构筑宏大星海尺度的数字影像短片。",
    tech_stack: "VIDEO, Motion Design, Particle Field, Audio-Reactive",
    demo_url: "",
    repo_url: "",
    cover_url: "",
    thesis_ja: "物理的な制約（一平方メートルの生活空間）の内側に、どれほど広大なデジタル宇宙を展開できるかを問う映像エッセイ。現実の机上撮影とプロシージャル粒子演出を接続しました。",
    thesis_zh: "探讨物理空间受限的“一平方米”之内，如何通过数字影像与粒子秩序展开无限宇宙尺度。将实拍微观光影与程序化星云轨迹无缝缝合。",
    pipeline_ja: "Bilibili 16:9 埋め込みプレーヤーおよび外部高ビットレート MP4 / GCS ストリーミングに即応する映像スロットを採用。カラーグレーディングと粒子発光閾値をシアン／マゼンタ軸で統一しています。",
    pipeline_zh: "支持 Bilibili BV 号自动解析 16:9 嵌入播放与外部高码率 MP4/GCS 视频直链；统一采用青蓝与晶粉双色域辉光校准。",
    outcome_ja: "・Bilibili / 高画質 MP4 双方のケーススタディ再生に対応\n・粒子軌道アルゴリズムを「02 ATTRACTOR」としてインタラクティブ化",
    outcome_zh: "・完整适配案例拆解内嵌播放与独立全屏预览\n・核心星轨吸引子算法已开源复用至实验室 02 ATTRACTOR 模式",
    sort_order: 2
  },
  {
    id: -103,
    code: "W-03",
    year: "2025",
    category: "ai",
    title: "2K キャラクター多視点 AIGC パイプライン",
    title_zh: "2K 角色多视角 AIGC 生成与重光照管线",
    description: "単一コンセプト画から整合性の高い前後左右 2K 正射投影ビューおよび照明バリエーションを自動生成するノードベース制作基盤。",
    description_zh: "从单张概念立绘出发，自动生成高一致性 2K 正交多视角设定图与多光影重照明结果的模块化 AIGC 制作管线。",
    tech_stack: "AI・MEDIA, ComfyUI, Multi-View 2K, Relighting, Python",
    demo_url: "",
    repo_url: "",
    cover_url: "",
    thesis_ja: "3D モデリングや Live2D リギングの前工程において、手作業による三面図作成とライティング検証の工数を劇的に削減しつつ、造形の一貫性を担保する研究プロジェクト。",
    thesis_zh: "针对 3D 建模与 Live2D 绑定前期的三视图绘制瓶颈，设计兼顾几何一致性、纹理细节与 2K 分辨率输出的自动化扩散生成管线。",
    pipeline_ja: "Depth / Normal / OpenPose のマルチ制御信号で骨格を固定し、タイル分割アップスケールと再照明（Relighting）パスを段階的に結合。大型 2K アセットは GCS 外部 CDN 経由で配信する設計です。",
    pipeline_zh: "串联深度/法线/姿态多条件控制、分块高清放大与重光照通道；2K 原画与高码率资产通过外部云存储 CDN 分发，确保边缘前端轻量加载。",
    outcome_ja: "・多視点間の特徴一致率を向上させ、後続 3D/Live2D 工程の試作速度を短縮\n・外部メディア CDN スロットへの接続仕様を確立",
    outcome_zh: "・显著提升跨视角服饰与五官一致性，加速后续建模与 Live2D 试制\n・为本站外部 GCS/R2 媒体挂载位提供标准化资产管线",
    sort_order: 3
  },
  {
    id: -104,
    code: "W-04",
    year: "2026",
    category: "web",
    title: "elysia1111.cv — エッジ策展アーキテクチャ",
    title_zh: "elysia1111.cv — 零依赖边缘策展全栈架构",
    description: "npm 依存ゼロ・単一 ES Module Worker と D1 SQLite のみで構築された、10ms 以下の応答性能を持つ日英中バイリンガル策展プラットフォーム。",
    description_zh: "完全基于单文件零 npm 依赖 ES Module Worker 与 Cloudflare D1 构建的双语数字媒体策展平台与全栈 CMS。",
    tech_stack: "WEB, Cloudflare Workers, D1 SQLite, JavaScript ESM, Canvas",
    demo_url: "https://elysia1111.cv",
    repo_url: "",
    cover_url: "",
    thesis_ja: "重量級のバンドルや外部フレームワークに頼らずとも、Cloudflare エッジワーカー単体で美術館図録レベルのタイポグラフィと 60fps インタラクションが両立できることを実証。",
    thesis_zh: "验证在不引入任何第三方 npm 构建链的前提下，仅凭单文件边缘 Worker 与原生图形 API 即可交付策展级视觉精度与完整 D1 动态内容系统。",
    pipeline_ja: "SSR HTML 生成・D1 CRUD API・セッション認証・Markdown パーサーを 1 ファイルに集約し、単一リクエスト CPU ≤ 10ms と S-Maxage キャッシュ制御を厳守しています。",
    pipeline_zh: "将服务端直出、D1 关系存储、安全鉴权与前端双语交互引擎高度内聚，配合缓存策略与 D1 LIMIT 保护，将单次 CPU 开销稳定控制在极低水平。",
    outcome_ja: "・全スクリプト容量 3MB 上限の 5% 未満という圧倒的軽量設計\n・リアルタイム双方向バイリンガル切替・⌘K パレット・A4 PDF 出力を実装",
    outcome_zh: "・单文件脚本体积远低于 Cloudflare 免费版 3MB 限制\n・内置即时中日切换、⌘K 指令面板与 A4 作品集 PDF 打印预览",
    sort_order: 4
  }
];

function parseList(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM site_settings").all();
  const map = {};
  for (const r of results || []) map[r.key] = r.value;
  return {
    site_name: map.site_name || "elysia1111.cv",
    headline: map.headline || DEFAULT_HEADLINE,
    bio: map.bio || DEFAULT_BIO,
    github_url: map.github_url || "",
    email: map.email || "",
    avatar_url: map.avatar_url || "",
    skills: map.skills || "",
    role: map.role || "",
    location: map.location || "TOKYO // JST+9",
    status_text: map.status_text || "EXHIBITION OPEN // RESEARCHING",
    now_items: parseList(map.now_items, DEFAULT_NOW),
    skill_groups: parseList(map.skill_groups, DEFAULT_SKILLS),
    timeline_items: parseList(map.timeline_items, DEFAULT_TIMELINE),
    toolkit_items: parseList(map.toolkit_items, DEFAULT_TOOLKIT),
    bio_long: map.bio_long || "",
    quotes: parseList(map.quotes, DEFAULT_QUOTES),
    bilibili_url: map.bilibili_url || "",
    portfolio_pdf_url: map.portfolio_pdf_url || "",
    media_cdn_base: map.media_cdn_base || "",
  };
}

function normalizeWork(p, index) {
  const cat = classifyWork(p);
  const bvid = extractBvid(p.demo_url);
  return {
    id: p.id,
    code: p.code || ("W-0" + (index + 1)).slice(-4),
    year: p.year || String(p.created_at || "2026").slice(0, 4) || "2026",
    category: cat,
    kind: projectKind(p),
    bvid,
    is_video_file: isDirectVideoUrl(p.demo_url),
    title: p.title || "",
    title_zh: p.title_zh || p.title || "",
    description: p.description || "",
    description_zh: p.description_zh || p.description || "",
    tech_stack: p.tech_stack || "",
    demo_url: p.demo_url || "",
    repo_url: p.repo_url || "",
    cover_url: p.cover_url || "",
    thesis_ja: p.thesis_ja || p.description || "",
    thesis_zh: p.thesis_zh || p.description_zh || p.description || "",
    pipeline_ja: p.pipeline_ja || ("技術スタック: " + (p.tech_stack || "Web / Creative Coding")),
    pipeline_zh: p.pipeline_zh || ("技术管线: " + (p.tech_stack || "Web / Creative Coding")),
    outcome_ja: p.outcome_ja || "D1 データベース連動作品アーカイブとして登録済み。",
    outcome_zh: p.outcome_zh || "已录入 D1 数据库作品档案，支持实时筛选与详情查看。",
    sort_order: Number(p.sort_order ?? index),
    is_curated: Boolean(p.is_curated),
  };
}

function resolveShowcaseProjects(d1Projects) {
  const list = Array.isArray(d1Projects) ? d1Projects : [];
  if (list.length === 0) {
    return CURATED_WORKS.map((w, i) => normalizeWork({ ...w, is_curated: true }, i));
  }
  const isUntouchedSeed = list.length === 1 && String(list[0].title || "").trim() === "个人博客与作品集系统";
  if (isUntouchedSeed) {
    const seed = list[0];
    const baseFourth = CURATED_WORKS[3];
    const enrichedSeed = {
      ...baseFourth,
      id: seed.id,
      title: baseFourth.title,
      title_zh: baseFourth.title_zh,
      description: baseFourth.description,
      description_zh: baseFourth.description_zh,
      tech_stack: seed.tech_stack || baseFourth.tech_stack,
      demo_url: seed.demo_url || baseFourth.demo_url,
      repo_url: seed.repo_url || baseFourth.repo_url,
      cover_url: seed.cover_url || "",
      year: String(seed.created_at || "2026").slice(0, 4),
    };
    return [
      normalizeWork({ ...CURATED_WORKS[0], is_curated: true }, 0),
      normalizeWork({ ...CURATED_WORKS[1], is_curated: true }, 1),
      normalizeWork({ ...CURATED_WORKS[2], is_curated: true }, 2),
      normalizeWork(enrichedSeed, 3),
    ];
  }
  return list.map((p, i) => normalizeWork(p, i));
}

// ---------- CSS Design System (Swiss 1px Hairline · Dark Obsidian & Museum Paper) ----------
const STYLE = String.raw`
:root{
  color-scheme:dark;
  --bg:#07070A;
  --surface:#0D0E14;
  --surface-2:#13151F;
  --header-bg:rgba(7,7,10,0.84);
  --line:rgba(255,255,255,0.10);
  --line-hi:rgba(255,255,255,0.26);
  --text:#F4F5F8;
  --muted:#9A9EB0;
  --faint:#686D82;
  --cyan:#38BDF8;
  --pink:#F472B6;
  --violet:#A78BFA;
  --ok:#34D399;
  --warn:#FBBF24;
  --danger:#FB7185;
  --mono:ui-monospace,"SFMono-Regular","JetBrains Mono",Menlo,Consolas,monospace;
  --sans:"Inter","Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans SC","Yu Gothic",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  --r:0px;
}
:root[data-theme="light"]{
  color-scheme:light;
  --bg:#F4F3EF;
  --surface:#FFFFFF;
  --surface-2:#ECEAE3;
  --header-bg:rgba(244,243,239,0.88);
  --line:rgba(17,19,26,0.12);
  --line-hi:rgba(17,19,26,0.34);
  --text:#11131A;
  --muted:#4C5162;
  --faint:#7A8094;
  --cyan:#0284C7;
  --pink:#DB2777;
  --violet:#7C3AED;
  --ok:#059669;
  --warn:#D97706;
  --danger:#E11D48;
}
*{box-sizing:border-box;border-radius:var(--r);}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;}
body{
  margin:0;min-height:100vh;
  background:var(--bg);color:var(--text);
  font-family:var(--sans);font-size:15px;line-height:1.68;
  letter-spacing:0.01em;overflow-x:hidden;
  -webkit-font-smoothing:antialiased;
}
a{color:inherit;text-decoration:none;transition:color .18s,border-color .18s,background .18s;}
button,input,textarea,select{font-family:inherit;color:inherit;}
img,svg{max-width:100%;display:block;}
.mono{font-family:var(--mono);}
.c-cyan{color:var(--cyan);}.c-pink{color:var(--pink);}.c-violet{color:var(--violet);}
.shell{width:min(1380px,100%);margin:0 auto;border-left:1px solid var(--line);border-right:1px solid var(--line);background:var(--bg);}
.wrap{width:min(1320px,100% - 36px);margin:0 auto;}

/* Sticky Header */
.site-header{
  position:sticky;top:0;z-index:60;height:60px;
  background:var(--header-bg);
  -webkit-backdrop-filter:blur(14px) saturate(140%);
  backdrop-filter:blur(14px) saturate(140%);
  border-bottom:1px solid var(--line);
}
.nav{
  width:min(1380px,100%);height:100%;margin:0 auto;padding:0 20px;
  display:flex;align-items:center;justify-content:space-between;gap:14px;
  border-left:1px solid var(--line);border-right:1px solid var(--line);
}
.brand-box{display:flex;align-items:center;gap:10px;white-space:nowrap;flex:none;}
.brand{font-family:var(--mono);font-weight:700;font-size:.95rem;letter-spacing:.08em;text-transform:uppercase;}
.brand-sub{font-family:var(--mono);font-size:.66rem;letter-spacing:.12em;color:var(--cyan);padding:2px 6px;border:1px solid var(--line);text-transform:uppercase;}
.nav-links{
  display:flex;align-items:center;gap:2px;min-width:0;overflow-x:auto;
  scrollbar-width:none;-ms-overflow-style:none;
}
.nav-links::-webkit-scrollbar{display:none;}
.nav-links a{
  font-family:var(--mono);font-size:.76rem;letter-spacing:.06em;text-transform:uppercase;
  color:var(--muted);padding:7px 11px;white-space:nowrap;border:1px solid transparent;
}
.nav-links a:hover,.nav-links a.active{color:var(--text);border-color:var(--line);background:var(--surface);}
.nav-controls{display:flex;align-items:center;gap:6px;flex:none;}
.seg{display:inline-flex;border:1px solid var(--line);background:var(--surface);}
.seg-btn{
  border:0;background:transparent;color:var(--muted);padding:6px 9px;cursor:pointer;
  font-family:var(--mono);font-size:.72rem;letter-spacing:.05em;transition:.16s;
}
.seg-btn.on{background:var(--text);color:var(--bg);font-weight:700;}
.ctrl-btn{
  border:1px solid var(--line);background:var(--surface);color:var(--text);
  height:30px;padding:0 10px;cursor:pointer;font-family:var(--mono);font-size:.73rem;
  display:inline-flex;align-items:center;gap:6px;white-space:nowrap;transition:.16s;
}
.ctrl-btn:hover{border-color:var(--line-hi);background:var(--surface-2);}

/* Section Architecture */
.sec{border-bottom:1px solid var(--line);}
.sec-head{
  display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;
  padding:14px 24px;border-bottom:1px solid var(--line);background:var(--surface);
}
.sec-idx{font-family:var(--mono);font-size:.74rem;letter-spacing:.14em;color:var(--cyan);text-transform:uppercase;font-weight:700;}
.sec-sub{font-family:var(--mono);font-size:.72rem;letter-spacing:.08em;color:var(--muted);text-transform:uppercase;}
.sec-title-row{
  display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex-wrap:wrap;
  padding:28px 24px 22px;border-bottom:1px solid var(--line);
}
.sec-title{margin:0;font-size:clamp(1.55rem,3vw,2.45rem);line-height:1.15;letter-spacing:-0.025em;font-weight:700;}
.sec-lead{margin:0;max-width:560px;color:var(--muted);font-size:.92rem;}

/* Architectural Buttons & Tags */
.btn-arch{
  display:inline-flex;align-items:center;gap:9px;padding:11px 18px;
  border:1px solid var(--line-hi);background:var(--surface);color:var(--text);
  font-family:var(--mono);font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;
  cursor:pointer;white-space:nowrap;transition:.18s;
}
.btn-arch:hover{border-color:var(--cyan);color:var(--cyan);background:var(--surface-2);}
.btn-arch.primary{background:var(--text);color:var(--bg);border-color:var(--text);font-weight:700;}
.btn-arch.primary:hover{background:var(--cyan);border-color:var(--cyan);color:#07070A;}
.btn-arch.sm{padding:7px 12px;font-size:.72rem;}
.btn-arch.danger{border-color:var(--danger);color:var(--danger);}
.btn-arch.danger:hover{background:var(--danger);color:#fff;}
.tag{
  display:inline-flex;align-items:center;padding:3px 8px;border:1px solid var(--line);
  background:var(--surface-2);color:var(--muted);font-family:var(--mono);font-size:.7rem;
  letter-spacing:.04em;white-space:nowrap;
}
.tag.cyan{border-color:rgba(56,189,248,.35);color:var(--cyan);}
.tag.pink{border-color:rgba(244,114,182,.35);color:var(--pink);}
.tag.violet{border-color:rgba(167,139,250,.35);color:var(--violet);}
.tags{display:flex;flex-wrap:wrap;gap:6px;}

/* M1 Hero */
.hero{
  position:relative;min-height:calc(100vh - 60px);display:flex;flex-direction:column;justify-content:space-between;
  border-bottom:1px solid var(--line);overflow:hidden;background:var(--bg);
}
#heroCanvas{
  position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block;
}
.hero-grid{
  position:relative;z-index:2;flex:1;
  display:grid;grid-template-columns:minmax(0,1.6fr) minmax(300px,0.78fr);
}
.hero-main{
  padding:clamp(28px,5vw,60px) clamp(20px,3.5vw,44px);
  display:flex;flex-direction:column;justify-content:center;
}
.hero-kicker{
  display:inline-flex;align-items:center;gap:10px;
  font-family:var(--mono);font-size:.75rem;letter-spacing:.14em;color:var(--cyan);
  text-transform:uppercase;margin-bottom:18px;
}
.hero-kicker::before{content:"";width:22px;height:1px;background:var(--cyan);}
.hero-h1{
  margin:0 0 18px;font-size:clamp(2.35rem,5.2vw,4.55rem);line-height:1.08;
  letter-spacing:-0.035em;font-weight:700;word-break:auto-phrase;
}
.hero-h1 .accent{color:var(--cyan);}
.hero-typer{
  font-family:var(--mono);font-size:.86rem;color:var(--muted);margin-bottom:16px;
  display:flex;align-items:center;gap:8px;min-height:1.5em;
}
.hero-typer .tw{color:var(--pink);border-right:2px solid var(--cyan);padding-right:4px;animation:caret 1s step-end infinite;}
@keyframes caret{50%{border-color:transparent;}}
.hero-bio{margin:0 0 28px;max-width:600px;color:var(--muted);font-size:1rem;line-height:1.75;}
.hero-ctas{display:flex;flex-wrap:wrap;gap:10px;}
.hero-placard{
  border-left:1px solid var(--line);background:rgba(13,14,20,0.72);
  -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
  display:flex;flex-direction:column;justify-content:space-between;
}
:root[data-theme="light"] .hero-placard{background:rgba(255,255,255,0.82);}
.placard-top{padding:18px 22px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;}
.placard-rows{flex:1;display:flex;flex-direction:column;}
.p-row{padding:13px 22px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;gap:14px;align-items:baseline;}
.p-row:last-child{border-bottom:0;}
.p-k{font-family:var(--mono);font-size:.69rem;letter-spacing:.1em;color:var(--faint);text-transform:uppercase;white-space:nowrap;}
.p-v{font-family:var(--mono);font-size:.8rem;color:var(--text);text-align:right;overflow-wrap:anywhere;}
.status-dot{display:inline-block;width:7px;height:7px;background:var(--ok);margin-right:7px;vertical-align:middle;}
.placard-foot{padding:14px 22px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-size:.72rem;color:var(--muted);}

/* Telemetry Strip */
.telemetry{
  position:relative;z-index:2;border-top:1px solid var(--line);
  background:var(--surface);display:grid;grid-template-columns:repeat(5,1fr);
}
.tel-cell{
  padding:11px 18px;border-right:1px solid var(--line);
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  font-family:var(--mono);font-size:.75rem;
}
.tel-cell:last-child{border-right:0;}
.tel-k{color:var(--faint);letter-spacing:.08em;text-transform:uppercase;font-size:.68rem;}
.tel-v{color:var(--text);font-weight:700;letter-spacing:.04em;}

/* M2 Three Research Pillars */
.pillars-grid{display:grid;grid-template-columns:repeat(3,1fr);}
.pillar{padding:28px 24px;border-right:1px solid var(--line);display:flex;flex-direction:column;gap:14px;transition:background .2s;}
.pillar:last-child{border-right:0;}
.pillar:hover{background:var(--surface);}
.pillar-top{display:flex;align-items:center;justify-content:space-between;}
.pillar-num{font-family:var(--mono);font-size:1.45rem;font-weight:700;color:var(--cyan);letter-spacing:-0.02em;}
.pillar-svg{width:38px;height:38px;color:var(--text);}
.pillar h3{margin:0;font-size:1.15rem;line-height:1.35;font-weight:700;}
.pillar p{margin:0;color:var(--muted);font-size:.9rem;flex:1;}

/* M3 65/35 Selected Works */
.filter-bar{
  display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  padding:14px 24px;border-bottom:1px solid var(--line);background:var(--bg);
}
.filter-tabs{display:flex;flex-wrap:wrap;gap:6px;}
.f-tab{
  border:1px solid var(--line);background:var(--surface);color:var(--muted);
  padding:7px 13px;font-family:var(--mono);font-size:.73rem;letter-spacing:.06em;
  text-transform:uppercase;cursor:pointer;transition:.16s;
}
.f-tab:hover{border-color:var(--line-hi);color:var(--text);}
.f-tab.active{background:var(--text);color:var(--bg);border-color:var(--text);font-weight:700;}
.work-list{display:flex;flex-direction:column;}
.work-row{
  display:grid;grid-template-columns:minmax(0,1.85fr) minmax(300px,1fr);
  border-bottom:1px solid var(--line);cursor:pointer;transition:background .2s;
}
.work-row:last-child{border-bottom:0;}
.work-row:hover{background:var(--surface);}
.work-row.rev{grid-template-columns:minmax(300px,1fr) minmax(0,1.85fr);}
.work-row.rev .work-visual{order:2;border-right:0;border-left:1px solid var(--line);}
.work-row.rev .work-info{order:1;}
.work-visual{
  position:relative;aspect-ratio:16 / 9;overflow:hidden;
  border-right:1px solid var(--line);background:#07070A;
}
.work-visual img,.work-visual .gen-cover{width:100%;height:100%;object-fit:cover;transition:transform .55s cubic-bezier(.2,.7,.2,1);}
.work-row:hover .work-visual img,.work-row:hover .work-visual .gen-cover{transform:scale(1.035);}
.work-scan{
  position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .28s;
  background:repeating-linear-gradient(0deg,rgba(56,189,248,0.06) 0,rgba(56,189,248,0.06) 1px,transparent 1px,transparent 4px);
}
.work-row:hover .work-scan{opacity:1;}
.work-stamp{
  position:absolute;top:14px;left:14px;z-index:2;
  padding:4px 9px;background:rgba(7,7,10,0.82);border:1px solid rgba(255,255,255,0.22);
  color:#F4F5F8;font-family:var(--mono);font-size:.7rem;letter-spacing:.1em;
}
.work-cat-badge{
  position:absolute;top:14px;right:14px;z-index:2;
  padding:4px 9px;background:rgba(7,7,10,0.85);border:1px solid rgba(56,189,248,0.45);
  color:#38BDF8;font-family:var(--mono);font-size:.69rem;letter-spacing:.08em;text-transform:uppercase;
}
.work-info{padding:26px 26px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;}
.work-meta-top{display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-size:.73rem;color:var(--faint);letter-spacing:.08em;}
.work-title{margin:6px 0 8px;font-size:clamp(1.15rem,1.8vw,1.5rem);line-height:1.3;font-weight:700;}
.work-desc{margin:0;color:var(--muted);font-size:.9rem;line-height:1.65;}
.work-foot{display:flex;flex-direction:column;gap:12px;padding-top:10px;border-top:1px solid var(--line);}
.work-open-link{font-family:var(--mono);font-size:.76rem;color:var(--cyan);letter-spacing:.08em;text-transform:uppercase;display:inline-flex;align-items:center;gap:8px;}

/* M4 Realtime Lab */
.lab-wrap{display:grid;grid-template-columns:minmax(0,1fr) 330px;}
.lab-stage{position:relative;height:min(62vh,540px);background:#050609;overflow:hidden;border-right:1px solid var(--line);}
:root[data-theme="light"] .lab-stage{background:#11131A;}
.lab-stage.lab-fs{position:fixed;inset:0;z-index:95;width:100vw;height:100vh;border:0;}
#pgCanvas{width:100%;height:100%;display:block;touch-action:none;cursor:grab;}
#pgCanvas:active{cursor:grabbing;}
.lab-hud{
  position:absolute;top:14px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:flex-start;
  pointer-events:none;z-index:3;gap:10px;flex-wrap:wrap;
}
.hud-chip{
  background:rgba(7,7,10,0.8);border:1px solid rgba(255,255,255,0.2);color:#F4F5F8;
  padding:5px 10px;font-family:var(--mono);font-size:.7rem;letter-spacing:.08em;
}
.lab-fs-exit{
  display:none;pointer-events:auto;border:1px solid rgba(255,255,255,0.35);background:rgba(7,7,10,0.88);
  color:#fff;padding:6px 12px;font-family:var(--mono);font-size:.72rem;cursor:pointer;
}
.lab-stage.lab-fs .lab-fs-exit{display:inline-flex;}
.lab-console{background:var(--surface);padding:20px 22px;display:flex;flex-direction:column;gap:16px;}
.con-lbl{font-family:var(--mono);font-size:.69rem;letter-spacing:.1em;color:var(--faint);text-transform:uppercase;margin-bottom:7px;display:flex;justify-content:space-between;}
.mode-list{display:flex;flex-direction:column;gap:6px;}
.mode-btn{
  text-align:left;padding:10px 12px;border:1px solid var(--line);background:var(--bg);
  color:var(--muted);font-family:var(--mono);font-size:.76rem;letter-spacing:.05em;cursor:pointer;
  display:flex;justify-content:space-between;align-items:center;transition:.16s;
}
.mode-btn:hover{border-color:var(--line-hi);color:var(--text);}
.mode-btn.on{background:var(--text);color:var(--bg);border-color:var(--text);font-weight:700;}
.range{width:100%;accent-color:var(--cyan);cursor:pointer;}
.pal-row{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}
.pal-btn{
  border:1px solid var(--line);background:var(--bg);color:var(--muted);padding:7px 4px;
  font-family:var(--mono);font-size:.69rem;cursor:pointer;text-align:center;
}
.pal-btn.on{border-color:var(--cyan);color:var(--cyan);background:var(--surface-2);font-weight:700;}
.con-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:auto;}
.lab-note{font-size:.82rem;color:var(--muted);line-height:1.55;padding-top:10px;border-top:1px solid var(--line);}

/* M5 Marquee & 4-Col Matrix */
.marquee{overflow:hidden;border-bottom:1px solid var(--line);background:var(--surface-2);padding:12px 0;}
.marquee-track{display:flex;width:max-content;gap:28px;animation:marquee 32s linear infinite;}
.marquee:hover .marquee-track{animation-play-state:paused;}
.marquee-item{font-family:var(--mono);font-size:.78rem;letter-spacing:.12em;color:var(--muted);white-space:nowrap;text-transform:uppercase;}
.marquee-item b{color:var(--cyan);margin-right:10px;}
@keyframes marquee{0%{transform:translateX(0);}100%{transform:translateX(-50%);}}
@media(prefers-reduced-motion:reduce){.marquee-track{animation:none;flex-wrap:wrap;width:auto;padding:0 20px;}}
.matrix-grid{display:grid;grid-template-columns:repeat(4,1fr);}
.matrix-col{padding:24px 22px;border-right:1px solid var(--line);display:flex;flex-direction:column;gap:14px;}
.matrix-col:last-child{border-right:0;}
.matrix-col h3{margin:0;font-size:.95rem;font-family:var(--mono);letter-spacing:.04em;display:flex;align-items:center;gap:8px;}
.m-dot{width:8px;height:8px;flex:none;background:var(--cyan);}
.m-dot.pink{background:var(--pink);}.m-dot.violet{background:var(--violet);}
.matrix-list{display:flex;flex-direction:column;gap:7px;}
.matrix-item{
  padding:8px 10px;border:1px solid var(--line);background:var(--surface);
  font-family:var(--mono);font-size:.78rem;color:var(--text);display:flex;justify-content:space-between;align-items:center;
}
.matrix-item::after{content:"//";color:var(--faint);font-size:.68rem;}

/* M6 Timeline + A4 Card */
.cv-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(290px,0.85fr);}
.tl-col{padding:28px 26px;border-right:1px solid var(--line);}
.tl-arch{display:flex;flex-direction:column;}
.tl-row{display:grid;grid-template-columns:96px minmax(0,1fr);gap:18px;padding:18px 0;border-bottom:1px solid var(--line);}
.tl-row:last-child{border-bottom:0;}
.tl-year{font-family:var(--mono);font-size:.86rem;font-weight:700;color:var(--cyan);}
.tl-tag{display:inline-block;font-family:var(--mono);font-size:.66rem;letter-spacing:.08em;padding:2px 7px;border:1px solid var(--line);color:var(--pink);margin-bottom:6px;text-transform:uppercase;}
.tl-title{font-weight:700;font-size:1rem;margin-bottom:4px;}
.tl-desc{color:var(--muted);font-size:.88rem;line-height:1.6;}
.a4-col{padding:28px 26px;display:flex;flex-direction:column;justify-content:center;align-items:center;background:var(--surface-2);}
.a4-card{
  width:min(340px,100%);aspect-ratio:210 / 297;background:var(--surface);border:1px solid var(--line-hi);
  padding:24px;display:flex;flex-direction:column;justify-content:space-between;position:relative;cursor:pointer;
  transition:transform .22s,border-color .22s;
}
.a4-card:hover{transform:translateY(-4px);border-color:var(--cyan);}
.a4-crop{position:absolute;width:10px;height:10px;border-color:var(--cyan);border-style:solid;pointer-events:none;}
.a4-crop.tl{top:8px;left:8px;border-width:1px 0 0 1px;}
.a4-crop.tr{top:8px;right:8px;border-width:1px 1px 0 0;}
.a4-crop.bl{bottom:8px;left:8px;border-width:0 0 1px 1px;}
.a4-crop.br{bottom:8px;right:8px;border-width:0 1px 1px 0;}
.a4-title{font-size:1.35rem;font-weight:700;line-height:1.25;letter-spacing:-0.02em;margin:10px 0;}
.a4-lines{border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:12px 0;display:flex;flex-direction:column;gap:7px;font-family:var(--mono);font-size:.73rem;color:var(--muted);}

/* M7 Research Notes */
.notes-toolbar{padding:14px 24px;border-bottom:1px solid var(--line);display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;}
.input-arch{
  background:var(--surface);border:1px solid var(--line);color:var(--text);
  padding:9px 12px;font-size:.9rem;outline:none;transition:border-color .18s;width:100%;
}
.input-arch:focus{border-color:var(--cyan);}
.note-row{
  display:grid;grid-template-columns:130px minmax(0,1fr) auto;gap:18px;align-items:center;
  padding:20px 24px;border-bottom:1px solid var(--line);cursor:pointer;transition:background .18s;
}
.note-row:last-child{border-bottom:0;}
.note-row:hover{background:var(--surface);}
.note-date{font-family:var(--mono);font-size:.76rem;color:var(--faint);}
.note-title{margin:0 0 4px;font-size:1.08rem;font-weight:700;}
.note-sum{margin:0;color:var(--muted);font-size:.88rem;}
.note-act{font-family:var(--mono);font-size:.74rem;color:var(--cyan);white-space:nowrap;}

/* M8 Guestbook & Contact */
.gb-contact-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(300px,0.85fr);}
.gb-col{padding:28px 26px;border-right:1px solid var(--line);}
.contact-col{padding:28px 26px;display:flex;flex-direction:column;gap:18px;background:var(--surface);}
.gb-form{display:grid;gap:10px;margin-bottom:22px;}
.gb-list{display:flex;flex-direction:column;gap:10px;}
.gb-item{padding:14px 16px;border:1px solid var(--line);background:var(--surface);}
.gb-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px;font-family:var(--mono);font-size:.76rem;}
.gb-name{color:var(--cyan);font-weight:700;}
.gb-time{color:var(--faint);}
.gb-msg{color:var(--text);font-size:.9rem;white-space:pre-wrap;overflow-wrap:anywhere;}
.gb-site{margin-top:6px;font-family:var(--mono);font-size:.74rem;color:var(--pink);}
.contact-box{border:1px solid var(--line-hi);background:var(--bg);padding:20px;}
.email-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px;border:1px solid var(--line);background:var(--surface-2);margin:14px 0;flex-wrap:wrap;}
.mount-slot{
  border:1px dashed var(--line-hi);padding:14px 16px;background:var(--bg);
  display:flex;flex-direction:column;gap:6px;
}
.mount-head{display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-size:.71rem;color:var(--violet);letter-spacing:.08em;}
.mount-desc{font-size:.82rem;color:var(--muted);}

/* Modals & Command Palette */
.modal-mask{
  position:fixed;inset:0;z-index:80;background:rgba(5,6,10,0.82);
  -webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);
  display:none;align-items:center;justify-content:center;padding:18px;
}
.modal-mask.open{display:flex;}
.modal{
  background:var(--surface);border:1px solid var(--line-hi);width:min(920px,100%);
  max-height:90vh;overflow:auto;position:relative;
}
.modal-bar{
  position:sticky;top:0;z-index:5;background:var(--surface);border-bottom:1px solid var(--line);
  padding:12px 18px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;
}
.modal-progress{position:sticky;top:0;z-index:6;height:3px;width:0;background:var(--cyan);transition:width .08s linear;}
.modal-body{padding:22px 24px;}
.embed{position:relative;width:100%;padding-top:56.25%;border:1px solid var(--line);background:#000;margin-bottom:14px;}
.embed iframe,.embed video{position:absolute;inset:0;width:100%;height:100%;border:0;}
.case-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;}
.case-block{border:1px solid var(--line);background:var(--bg);padding:16px;}
.case-block h4{margin:0 0 8px;font-family:var(--mono);font-size:.73rem;letter-spacing:.1em;color:var(--cyan);text-transform:uppercase;}
.case-block p{margin:0;font-size:.88rem;color:var(--muted);white-space:pre-line;}

/* A4 Sheet inside Modal */
.cv-sheet{
  background:#FFFFFF;color:#11131A;padding:34px 38px;border:1px solid var(--line);
  font-size:13.5px;line-height:1.65;
}
.cv-sheet-head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #11131A;padding-bottom:14px;margin-bottom:18px;gap:12px;flex-wrap:wrap;}
.cv-sheet h2{margin:0;font-size:1.55rem;letter-spacing:-0.02em;color:#11131A;}
.cv-sheet h3{margin:16px 0 8px;font-family:var(--mono);font-size:.78rem;letter-spacing:.12em;text-transform:uppercase;color:#0284C7;border-bottom:1px solid rgba(17,19,26,0.14);padding-bottom:4px;}
.cv-tbl{width:100%;border-collapse:collapse;font-size:.86rem;}
.cv-tbl th,.cv-tbl td{border-bottom:1px solid rgba(17,19,26,0.12);padding:8px 6px;text-align:left;vertical-align:top;}
.cv-tbl th{font-family:var(--mono);font-size:.72rem;text-transform:uppercase;color:#4C5162;}

/* Command Palette */
.cmdk{
  position:fixed;inset:0;z-index:90;background:rgba(5,6,10,0.78);
  -webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);
  display:none;align-items:flex-start;justify-content:center;padding:12vh 16px 20px;
}
.cmdk.open{display:flex;}
.cmdk-box{width:min(660px,100%);background:var(--surface);border:1px solid var(--line-hi);}
.cmdk-input{
  width:100%;padding:16px 18px;background:var(--bg);border:0;border-bottom:1px solid var(--line);
  color:var(--text);font-family:var(--mono);font-size:.92rem;outline:none;
}
.cmdk-list{max-height:52vh;overflow:auto;}
.cmdk-item{
  display:flex;align-items:center;gap:12px;padding:11px 16px;border-bottom:1px solid var(--line);
  cursor:pointer;font-size:.88rem;
}
.cmdk-item:last-child{border-bottom:0;}
.cmdk-item:hover,.cmdk-item.sel{background:var(--surface-2);color:var(--cyan);}
.cmdk-ic{font-family:var(--mono);font-size:.72rem;color:var(--pink);min-width:34px;}
.cmdk-label{flex:1;}.cmdk-label small{display:block;color:var(--faint);font-family:var(--mono);font-size:.72rem;}
.cmdk-empty{padding:26px;text-align:center;color:var(--muted);font-family:var(--mono);font-size:.84rem;}

/* Markdown & Blog Reader */
.prose{max-width:760px;font-size:1rem;line-height:1.8;}
.prose h1,.prose h2,.prose h3{line-height:1.3;margin:1.5em 0 .55em;scroll-margin-top:84px;}
.prose h2{font-size:1.45rem;padding-bottom:8px;border-bottom:1px solid var(--line);}
.prose p{margin:0 0 1em;}
.prose a{color:var(--cyan);text-decoration:underline;text-underline-offset:3px;}
.prose ul{padding-left:20px;margin:0 0 1em;}
.prose blockquote{border-left:2px solid var(--cyan);margin:1em 0;padding:8px 16px;background:var(--surface-2);color:var(--muted);}
.code-wrap{position:relative;margin:0 0 1.2em;}
.code-block{background:var(--surface-2);border:1px solid var(--line);padding:34px 16px 16px;overflow-x:auto;margin:0;font-family:var(--mono);font-size:.86rem;line-height:1.55;}
.code-lang{position:absolute;top:9px;left:12px;font-family:var(--mono);font-size:.68rem;color:var(--cyan);text-transform:uppercase;}
.copy-btn{
  position:absolute;top:7px;right:7px;border:1px solid var(--line);background:var(--surface);
  color:var(--muted);font-family:var(--mono);font-size:.68rem;padding:3px 9px;cursor:pointer;
}
.copy-btn:hover{border-color:var(--cyan);color:var(--cyan);}
:not(pre)>code{background:var(--surface-2);border:1px solid var(--line);padding:1px 5px;font-family:var(--mono);font-size:.86em;color:var(--pink);}
.article-layout{display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:32px;padding:28px 24px;align-items:start;}
.toc{position:sticky;top:82px;border:1px solid var(--line);background:var(--surface);padding:16px;}
.toc-title{font-family:var(--mono);font-size:.73rem;letter-spacing:.1em;color:var(--cyan);margin-bottom:10px;}
.toc ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:4px;}
.toc a{font-size:.83rem;color:var(--muted);}
.toc a:hover,.toc a.active{color:var(--cyan);}
.toc .toc-lv3{padding-left:12px;}
.progress-bar{position:fixed;top:0;left:0;height:3px;width:0;background:var(--cyan);z-index:95;}
.like-row{display:flex;align-items:center;gap:12px;margin:26px 0 18px;padding:14px 16px;border:1px solid var(--line);background:var(--surface);}
.like-btn{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border:1px solid var(--line-hi);background:var(--bg);color:var(--text);font-family:var(--mono);font-size:.8rem;cursor:pointer;}
.like-btn.liked,.like-btn:hover{border-color:var(--pink);color:var(--pink);}
.prevnext{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:20px;}
.pn{border:1px solid var(--line);background:var(--surface);padding:14px;}
.pn:hover{border-color:var(--cyan);}
.pn .l{font-family:var(--mono);font-size:.7rem;color:var(--faint);}
.pn .t{font-weight:700;margin-top:4px;}

/* Standalone About & Tools */
.tool-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));border-top:1px solid var(--line);}
.tool-card{padding:18px 20px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);display:flex;gap:12px;align-items:flex-start;}
.tool-card:hover{background:var(--surface);}
.tool-ic{width:34px;height:34px;flex:none;border:1px solid var(--line-hi);display:flex;align-items:center;justify-content:center;font-family:var(--mono);font-size:.74rem;color:var(--cyan);}
.tool-card h4{margin:0;font-size:.92rem;}
.tool-card p{margin:4px 0 0;font-size:.8rem;color:var(--muted);}

/* Footer & Toast */
.site-footer{
  width:min(1380px,100%);margin:0 auto;border-left:1px solid var(--line);border-right:1px solid var(--line);
  border-top:1px solid var(--line);padding:18px 24px;display:flex;justify-content:space-between;
  gap:12px;flex-wrap:wrap;font-family:var(--mono);font-size:.74rem;color:var(--faint);
}
.toast{
  position:fixed;bottom:24px;right:24px;z-index:110;background:var(--surface);
  border:1px solid var(--cyan);color:var(--text);padding:11px 16px;
  font-family:var(--mono);font-size:.78rem;opacity:0;transform:translateY(10px);
  pointer-events:none;transition:.2s;max-width:min(360px,calc(100vw - 32px));
}
.toast.show{opacity:1;transform:none;}
.toast.err{border-color:var(--danger);color:var(--danger);}
.empty{padding:28px;text-align:center;color:var(--muted);border:1px dashed var(--line);font-family:var(--mono);font-size:.84rem;}
.hidden{display:none!important;}

/* Admin helpers */
.adm-tabs{display:flex;gap:6px;flex-wrap:wrap;padding:16px 24px;border-bottom:1px solid var(--line);background:var(--surface);}
.adm-panel{padding:24px;border-bottom:1px solid var(--line);}
.adm-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.adm-item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line);}
.adm-item:last-child{border-bottom:0;}
.edit-row{display:grid;gap:8px;padding:14px;border:1px solid var(--line);margin-bottom:10px;background:var(--surface);}
label.fl{display:block;font-family:var(--mono);font-size:.73rem;color:var(--muted);margin:10px 0 4px;text-transform:uppercase;letter-spacing:.05em;}
textarea.code-ed{min-height:160px;font-family:var(--mono);font-size:.85rem;}

/* Responsive */
@media(max-width:1024px){
  .hero-grid,.lab-wrap,.cv-grid,.gb-contact-grid,.article-layout{grid-template-columns:1fr;}
  .hero-placard,.tl-col,.gb-col,.lab-stage{border-left:0;border-right:0;border-top:1px solid var(--line);}
  .lab-stage{border-top:0;border-bottom:1px solid var(--line);height:54vh;}
  .pillars-grid{grid-template-columns:1fr;}
  .pillar{border-right:0;border-bottom:1px solid var(--line);}
  .pillar:last-child{border-bottom:0;}
  .matrix-grid{grid-template-columns:repeat(2,1fr);}
  .matrix-col:nth-child(2n){border-right:0;}
  .matrix-col{border-bottom:1px solid var(--line);}
  .work-row,.work-row.rev{grid-template-columns:1fr;}
  .work-row.rev .work-visual,.work-visual{order:1;border-left:0;border-right:0;border-bottom:1px solid var(--line);}
  .work-row.rev .work-info,.work-info{order:2;}
  .telemetry{grid-template-columns:repeat(3,1fr);}
  .tel-cell{border-bottom:1px solid var(--line);}
}
@media(max-width:960px){
  .site-header{height:auto;}
  .nav{flex-wrap:wrap;height:auto;padding:9px 14px;gap:8px;}
  .brand-box{order:1;}
  .nav-controls{order:2;margin-left:auto;}
  .nav-links{order:3;flex:0 0 100%;width:100%;border-top:1px solid var(--line);padding-top:7px;gap:4px;}
}
@media(max-width:680px){
  .shell,.nav,.site-footer{border-left:0;border-right:0;}
  .nav{padding:9px 12px;gap:7px;}
  .brand{font-size:.86rem;}
  .brand-sub{display:none;}
  .nav-links a{padding:5px 9px;font-size:.71rem;}
  .ctrl-btn{padding:0 8px;font-size:.7rem;}
  .sec-head,.sec-title-row,.filter-bar,.notes-toolbar,.tl-col,.a4-col,.gb-col,.contact-col,.adm-panel{padding-left:16px;padding-right:16px;}
  .work-info{padding:18px 16px;}
  .note-row{grid-template-columns:1fr;gap:6px;padding:16px;}
  .matrix-grid,.case-grid,.adm-row,.prevnext{grid-template-columns:1fr;}
  .matrix-col{border-right:0;}
  .telemetry{grid-template-columns:repeat(2,1fr);}
  .tl-row{grid-template-columns:1fr;gap:4px;}
  .cv-sheet{padding:20px 18px;}
}
@media(max-width:420px){
  .seg-btn{padding:5px 7px;font-size:.68rem;}
  .ctrl-btn{padding:0 7px;font-size:.68rem;height:28px;}
}

/* Print Stylesheet for A4 CV Export */
@media print{
  body{background:#fff!important;color:#11131A!important;}
  .site-header,.site-footer,.shell,#cmdk,#projModal,#postModal,#toast,#heroCanvas{display:none!important;}
  .modal-mask{position:static!important;display:block!important;background:#fff!important;padding:0!important;}
  #projModal,#postModal,#adminConfirmModal{display:none!important;}
  #cvModal.open{display:block!important;}
  #cvModal .modal{border:0!important;max-height:none!important;overflow:visible!important;width:100%!important;}
  #cvModal .modal-bar{display:none!important;}
  .cv-sheet{border:0!important;padding:0!important;}
}
`;

// ---------- Early Synchronous Init (Theme & Language, try/catch safe) ----------
const THEME_INIT = String.raw`(function(){
  try{
    var t=localStorage.getItem('elysia-theme');
    if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);
    var l=localStorage.getItem('elysia-lang');
    if(l==='ja'||l==='zh'){
      document.documentElement.setAttribute('data-lang',l);
      document.documentElement.lang=l==='zh'?'zh-CN':'ja';
    }else{
      document.documentElement.setAttribute('data-lang','ja');
      document.documentElement.lang='ja';
    }
  }catch(e){
    document.documentElement.setAttribute('data-lang','ja');
  }
})();`;

// ---------- M1 Hero 60fps Fluid / Nebula Canvas ----------
const HERO_CANVAS_JS = String.raw`(function(){
  var cv=document.getElementById('heroCanvas');
  if(!cv)return;
  var ctx=cv.getContext('2d');
  if(!ctx)return;
  var W=0,H=0,DPR=1,parts=[],mouse={x:-9999,y:-9999,active:false};
  var running=true,rafId=0,frames=0,fpsLast=performance.now();
  var fpsEl=document.getElementById('telFps');
  var ptrEl=document.getElementById('telPtr');
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize(){
    var rect=cv.parentElement.getBoundingClientRect();
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=Math.max(300,Math.floor(rect.width));
    H=Math.max(300,Math.floor(rect.height));
    cv.width=Math.floor(W*DPR);
    cv.height=Math.floor(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    var count=W<720?48:115;
    parts=[];
    for(var i=0;i<count;i++){
      parts.push({
        x:Math.random()*W,
        y:Math.random()*H,
        vx:(Math.random()-0.5)*0.35,
        vy:(Math.random()-0.5)*0.35,
        r:0.9+Math.random()*1.9,
        hue:i%3===0?0:(i%3===1?1:2),
        ph:Math.random()*6.283
      });
    }
  }
  resize();
  var rt=0;
  window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(resize,160);});

  window.addEventListener('pointermove',function(e){
    var rect=cv.getBoundingClientRect();
    mouse.x=e.clientX-rect.left;
    mouse.y=e.clientY-rect.top;
    mouse.active=mouse.x>=0&&mouse.x<=W&&mouse.y>=0&&mouse.y<=H;
    if(ptrEl){
      var px=String(Math.max(0,Math.round(e.clientX))).padStart(4,'0');
      var py=String(Math.max(0,Math.round(e.clientY))).padStart(4,'0');
      ptrEl.textContent='X:'+px+' Y:'+py;
    }
  },{passive:true});
  window.addEventListener('pointerleave',function(){mouse.active=false;});

  document.addEventListener('visibilitychange',function(){
    running=!document.hidden;
    if(running&&!reduce&&!rafId)rafId=requestAnimationFrame(loop);
  });

  var t=0;
  function palette(){
    var light=document.documentElement.getAttribute('data-theme')==='light';
    return light
      ? ['2,132,199','219,39,119','124,58,237']
      : ['56,189,248','244,114,182','167,139,250'];
  }

  function drawStatic(){
    var cols=palette();
    ctx.clearRect(0,0,W,H);
    for(var i=0;i<parts.length;i++){
      var p=parts[i];
      ctx.beginPath();
      ctx.arc(p.x,p.y,p.r,0,6.2832);
      ctx.fillStyle='rgba('+cols[p.hue]+',0.45)';
      ctx.fill();
    }
  }

  function loop(now){
    rafId=0;
    if(!running)return;
    frames++;
    if(now-fpsLast>=500){
      var fps=Math.min(60,Math.round(frames*1000/(now-fpsLast)));
      if(fpsEl)fpsEl.textContent=fps+' FPS';
      frames=0;fpsLast=now;
    }
    t+=0.008;
    var light=document.documentElement.getAttribute('data-theme')==='light';
    var cols=palette();
    ctx.clearRect(0,0,W,H);

    // Subtle fluid aurora ribbons
    var gx=mouse.active?mouse.x:W*0.66+Math.cos(t*0.7)*W*0.08;
    var gy=mouse.active?mouse.y:H*0.42+Math.sin(t*0.9)*H*0.08;
    var g=ctx.createRadialGradient(gx,gy,0,gx,gy,Math.min(W,H)*0.48);
    g.addColorStop(0,'rgba('+cols[0]+','+(light?'0.10':'0.14')+')');
    g.addColorStop(0.55,'rgba('+cols[1]+','+(light?'0.05':'0.07')+')');
    g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;
    ctx.fillRect(0,0,W,H);

    // Subtle perspective guide lines
    ctx.strokeStyle=light?'rgba(17,19,26,0.04)':'rgba(255,255,255,0.035)';
    ctx.lineWidth=1;
    var step=Math.max(90,Math.floor(W/10));
    for(var x=step;x<W;x+=step){
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();
    }

    for(var i=0;i<parts.length;i++){
      var p=parts[i];
      var ang=Math.sin(p.x*0.003+t)+Math.cos(p.y*0.003-t*0.8);
      p.vx=p.vx*0.96+Math.cos(ang)*0.025;
      p.vy=p.vy*0.96+Math.sin(ang)*0.025;
      if(mouse.active){
        var dx=mouse.x-p.x,dy=mouse.y-p.y;
        var d2=dx*dx+dy*dy;
        if(d2<42000&&d2>9){
          var d=Math.sqrt(d2);
          var pull=(1-d/205)*0.12;
          p.vx+=(dx/d)*pull-(dy/d)*pull*0.35;
          p.vy+=(dy/d)*pull+(dx/d)*pull*0.35;
        }
      }
      p.x+=p.vx;p.y+=p.vy;
      if(p.x<-16)p.x=W+16;if(p.x>W+16)p.x=-16;
      if(p.y<-16)p.y=H+16;if(p.y>H+16)p.y=-16;

      var al=0.32+0.35*Math.sin(t*2+p.ph);
      ctx.beginPath();
      ctx.arc(p.x,p.y,p.r,0,6.2832);
      ctx.fillStyle='rgba('+cols[p.hue]+','+al.toFixed(2)+')';
      ctx.fill();

      if(W>=720){
        for(var j=i+1;j<Math.min(i+8,parts.length);j++){
          var q=parts[j];
          var lx=p.x-q.x,ly=p.y-q.y,ld=lx*lx+ly*ly;
          if(ld<11000){
            var op=(1-Math.sqrt(ld)/105)*(light?0.12:0.16);
            ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);
            ctx.strokeStyle='rgba('+cols[p.hue]+','+op.toFixed(2)+')';
            ctx.lineWidth=0.6;
            ctx.stroke();
          }
        }
      }
    }
    rafId=requestAnimationFrame(loop);
  }

  if(reduce){
    drawStatic();
    if(fpsEl)fpsEl.textContent='REDUCED';
  }else{
    rafId=requestAnimationFrame(loop);
  }
})();`;

// ---------- M4 Realtime Digital Media Lab (3 Modes, DPR<=2, Fullscreen + ESC) ----------
const PLAYGROUND_JS = String.raw`(function(){
  var cv=document.getElementById('pgCanvas');
  if(!cv)return;
  var ctx=cv.getContext('2d');
  if(!ctx)return;
  var stage=cv.parentElement;
  var W=0,H=0,DPR=1;
  var mode='fluid';
  var spParam=(new URLSearchParams(location.search)).get('mode');
  if(spParam==='fluid'||spParam==='attractor'||spParam==='terrain')mode=spParam;
  var speed=1.0,density=180,pal='cyan',paused=false;
  var rotX=0.45,rotY=0.35,dragging=false,lx=0,ly=0;
  var ptr={x:-9999,y:-9999,down:false};
  var parts=[],fpsN=0,fpsT=performance.now();
  var hudMode=document.getElementById('labHudMode');
  var hudFps=document.getElementById('labHudFps');
  var hudCount=document.getElementById('labHudCount');

  var PALS={
    cyan:['56,189,248','167,139,250','244,245,248'],
    magenta:['244,114,182','167,139,250','56,189,248'],
    mono:['244,245,248','154,158,176','104,109,130']
  };

  function seedParts(){
    parts=[];
    for(var i=0;i<density;i++){
      var th=i/density*6.2832*3;
      var rad=0.25+(i%29)/29*0.75;
      parts.push({
        x:Math.random()*W,
        y:Math.random()*H,
        ax:Math.cos(th)*rad,
        ay:(Math.random()-0.5)*0.9,
        az:Math.sin(th)*rad,
        ph:Math.random()*6.2832
      });
    }
    if(hudCount)hudCount.textContent='NODES: '+density;
  }

  function resize(){
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=Math.max(240,cv.clientWidth);
    H=Math.max(220,cv.clientHeight);
    cv.width=Math.floor(W*DPR);
    cv.height=Math.floor(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    if(!parts.length)seedParts();
  }
  resize();
  window.addEventListener('resize',resize);

  cv.addEventListener('pointerdown',function(e){
    dragging=true;ptr.down=true;lx=e.clientX;ly=e.clientY;
    var r=cv.getBoundingClientRect();ptr.x=e.clientX-r.left;ptr.y=e.clientY-r.top;
    if(cv.setPointerCapture)try{cv.setPointerCapture(e.pointerId);}catch(err){}
  });
  window.addEventListener('pointerup',function(){dragging=false;ptr.down=false;});
  window.addEventListener('pointermove',function(e){
    var r=cv.getBoundingClientRect();
    ptr.x=e.clientX-r.left;ptr.y=e.clientY-r.top;
    if(dragging){
      var dx=e.clientX-lx,dy=e.clientY-ly;lx=e.clientX;ly=e.clientY;
      rotY+=dx*0.008;rotX+=dy*0.008;
    }
  },{passive:true});

  function updateHud(){
    var names={fluid:'01 FLUID FIELD',attractor:'02 ATTRACTOR',terrain:'03 WAVE TERRAIN'};
    if(hudMode)hudMode.textContent='MODE: '+(names[mode]||mode);
    document.querySelectorAll('[data-lab-mode]').forEach(function(b){
      b.classList.toggle('on',b.getAttribute('data-lab-mode')===mode);
    });
    document.querySelectorAll('[data-lab-desc]').forEach(function(el){
      el.classList.toggle('hidden',el.getAttribute('data-lab-desc')!==mode);
    });
  }

  function setMode(m){
    mode=m;
    ctx.clearRect(0,0,W,H);
    updateHud();
  }
  updateHud();

  document.querySelectorAll('[data-lab-mode]').forEach(function(b){
    b.addEventListener('click',function(){setMode(b.getAttribute('data-lab-mode'));});
  });
  var spEl=document.getElementById('labSpeed'),spVal=document.getElementById('labSpeedVal');
  if(spEl)spEl.addEventListener('input',function(){
    speed=Number(spEl.value)||1;
    if(spVal)spVal.textContent=speed.toFixed(1)+'x';
  });
  var dnEl=document.getElementById('labDensity'),dnVal=document.getElementById('labDensityVal');
  if(dnEl)dnEl.addEventListener('input',function(){
    density=Number(dnEl.value)||180;
    if(dnVal)dnVal.textContent=String(density);
    seedParts();
  });
  document.querySelectorAll('[data-lab-pal]').forEach(function(b){
    b.addEventListener('click',function(){
      pal=b.getAttribute('data-lab-pal')||'cyan';
      document.querySelectorAll('[data-lab-pal]').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on');
    });
  });
  var pauseBtn=document.getElementById('labPause');
  if(pauseBtn)pauseBtn.addEventListener('click',function(){
    paused=!paused;
    pauseBtn.setAttribute('data-paused',paused?'1':'0');
    window.dispatchEvent(new CustomEvent('labstatechange'));
  });
  var fsBtn=document.getElementById('labFull');
  var fsExit=document.getElementById('labFsExit');
  function enterFs(){
    if(stage.requestFullscreen){
      stage.requestFullscreen().catch(function(){stage.classList.add('lab-fs');resize();});
    }else{
      stage.classList.add('lab-fs');resize();
    }
  }
  function exitFs(){
    stage.classList.remove('lab-fs');
    if(document.fullscreenElement&&document.exitFullscreen){
      document.exitFullscreen().catch(function(){});
    }
    setTimeout(resize,60);
  }
  if(fsBtn)fsBtn.addEventListener('click',function(){
    if(document.fullscreenElement||stage.classList.contains('lab-fs'))exitFs();
    else enterFs();
  });
  if(fsExit)fsExit.addEventListener('click',exitFs);
  document.addEventListener('fullscreenchange',function(){setTimeout(resize,60);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&stage.classList.contains('lab-fs'))exitFs();});

  window.__setLabMode=setMode;

  var t=0;
  function frame(now){
    requestAnimationFrame(frame);
    if(document.hidden)return;
    fpsN++;
    if(now-fpsT>=500){
      if(hudFps)hudFps.textContent=Math.min(60,Math.round(fpsN*1000/(now-fpsT)))+' FPS';
      fpsN=0;fpsT=now;
    }
    if(paused)return;
    t+=0.014*speed;
    var cols=PALS[pal]||PALS.cyan;

    if(mode==='fluid'){
      ctx.fillStyle='rgba(5,6,9,0.14)';
      ctx.fillRect(0,0,W,H);
      for(var i=0;i<parts.length;i++){
        var p=parts[i];
        var angle=Math.sin(p.x*0.008+t)*2.2+Math.cos(p.y*0.008-t*0.8)*2.2;
        var vx=Math.cos(angle)*1.8*speed;
        var vy=Math.sin(angle)*1.8*speed;
        var dx=ptr.x-p.x,dy=ptr.y-p.y,d2=dx*dx+dy*dy;
        if(d2<28000&&d2>4){
          var d=Math.sqrt(d2);
          vx+=(dx/d)*0.8-(dy/d)*1.4;
          vy+=(dy/d)*0.8+(dx/d)*1.4;
        }
        var nx=p.x+vx,ny=p.y+vy;
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(nx,ny);
        ctx.strokeStyle='rgba('+cols[i%3]+',0.68)';
        ctx.lineWidth=1.1;
        ctx.stroke();
        p.x=nx;p.y=ny;
        if(p.x<0||p.x>W||p.y<0||p.y>H){p.x=Math.random()*W;p.y=Math.random()*H;}
      }
    }else if(mode==='attractor'){
      ctx.fillStyle='rgba(5,6,9,0.22)';
      ctx.fillRect(0,0,W,H);
      if(!dragging){rotY+=0.004*speed;rotX+=0.0012*speed;}
      var cy=Math.cos(rotY),sy=Math.sin(rotY),cx=Math.cos(rotX),sx=Math.sin(rotX);
      var R=Math.min(W,H)*0.34;
      var pts=[];
      for(var i=0;i<parts.length;i++){
        var p=parts[i];
        var ang=t*0.8+p.ph;
        var x=p.ax*Math.cos(ang*0.2)-p.az*Math.sin(ang*0.2);
        var z=p.ax*Math.sin(ang*0.2)+p.az*Math.cos(ang*0.2);
        var y=p.ay*0.7+Math.sin(ang+p.ax*3)*0.18;
        var x1=x*cy-z*sy,z1=x*sy+z*cy;
        var y1=y*cx-z1*sx,z2=y*sx+z1*cx;
        var persp=3.0/(3.0-z2);
        var sxp=W/2+x1*persp*R,syp=H/2+y1*persp*R;
        if(ptr.x>0&&ptr.x<W){
          var pdx=ptr.x-sxp,pdy=ptr.y-syp,pd=Math.sqrt(pdx*pdx+pdy*pdy);
          if(pd<140&&pd>1){sxp+=pdx/pd*10;syp+=pdy/pd*10;}
        }
        pts.push({x:sxp,y:syp,z:z2,c:cols[i%3],s:persp});
      }
      pts.sort(function(a,b){return a.z-b.z;});
      for(var i=0;i<pts.length;i++){
        var pt=pts[i],dp=(pt.z+1)/2;
        ctx.beginPath();ctx.arc(pt.x,pt.y,1.1+dp*2.2*pt.s*0.6,0,6.2832);
        ctx.fillStyle='rgba('+pt.c+','+(0.28+dp*0.7).toFixed(2)+')';
        ctx.fill();
        if(i>0&&i%2===0){
          var prev=pts[i-1];
          var d=(pt.x-prev.x)*(pt.x-prev.x)+(pt.y-prev.y)*(pt.y-prev.y);
          if(d<3200){
            ctx.beginPath();ctx.moveTo(pt.x,pt.y);ctx.lineTo(prev.x,prev.y);
            ctx.strokeStyle='rgba('+pt.c+',0.22)';ctx.lineWidth=0.6;ctx.stroke();
          }
        }
      }
    }else{
      ctx.fillStyle='#050609';
      ctx.fillRect(0,0,W,H);
      var rows=18,colsN=Math.max(18,Math.min(34,Math.round(density/9)));
      var grid=[];
      var pxNorm=ptr.x>0&&ptr.x<W?(ptr.x/W-0.5)*2:0;
      var pyNorm=ptr.y>0&&ptr.y<H?(ptr.y/H-0.5)*2:0;
      for(var r=0;r<rows;r++){
        var rowPts=[];
        var zn=(r/rows)*2-0.8;
        for(var c=0;c<colsN;c++){
          var xn=(c/(colsN-1)-0.5)*2.4;
          var dist=Math.sqrt((xn-pxNorm)*(xn-pxNorm)+(zn-pyNorm)*(zn-pyNorm));
          var wave=Math.sin(xn*3.2+t*1.6)*Math.cos(zn*2.8-t)*0.22+Math.sin(dist*6.5-t*2.4)*Math.exp(-dist*1.1)*0.28;
          var persp=2.2/(2.4+zn+1.0);
          var sx=W/2+xn*persp*W*0.42;
          var sy=H*0.62+(zn*0.35-wave)*persp*H*0.52;
          rowPts.push({x:sx,y:sy,w:wave});
        }
        grid.push(rowPts);
      }
      for(var r=0;r<rows;r++){
        ctx.beginPath();
        for(var c=0;c<colsN;c++){
          var pt=grid[r][c];
          if(c===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);
        }
        ctx.strokeStyle='rgba('+cols[r%2]+','+(0.24+(r/rows)*0.65).toFixed(2)+')';
        ctx.lineWidth=1;ctx.stroke();
      }
      for(var c=0;c<colsN;c+=2){
        ctx.beginPath();
        for(var r=0;r<rows;r++){
          var pt=grid[r][c];
          if(r===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);
        }
        ctx.strokeStyle='rgba('+cols[2]+',0.14)';ctx.lineWidth=0.6;ctx.stroke();
      }
    }
  }
  requestAnimationFrame(frame);
})();`;

// ---------- Global Bilingual I18N, Theme, Clipboard, Telemetry, Command Palette ----------
const GLOBAL_JS = String.raw`(function(){
  var DICT={
    ja:{
      nav_works:'制作実績',nav_lab:'ラボ',nav_skills:'技術',nav_cv:'履歴・CV',nav_notes:'研究手記',nav_guestbook:'芳名録',nav_admin:'管理',
      nav_home:'展示トップ',nav_about:'プロフィール',
      hero_kicker:'CATALOG NO. ELY-2026 // 東京デジタルメディア策展アーカイブ',
      hero_h1:'空間演算と生成メディアの<span class="accent">視覚建築</span>。',
      hero_bio:'リアルタイム 3D シェーダー、2K 多視点 AIGC 映像パイプライン、そしてエッジ Web アーキテクチャを横断する制作・研究アーカイブ。',
      cta_works:'[ 01 ] 作品一覧へ →',cta_lab:'[ 02 ] 実験ラボへ',cta_cv:'[ 03 ] ポートフォリオ PDF / CV',
      placard_title:'EXHIBITION PLACARD',placard_code:'VER // '+${JSON.stringify(VERSION)},
      pk_curator:'キュレーター',pk_focus:'研究領域',pk_base:'拠点・タイムゾーン',pk_status:'ステータス',pk_archive:'配信基盤',pk_cmd:'クイック操作',
      pv_focus:'WebGL / GLSL / AIGC / Edge Web',pv_arch:'CF Workers + D1 (Zero-Dep ESM)',pv_cmd:'Ctrl+K / ⌘+K で全文検索',
      tel_jst:'東京 JST',tel_fps:'描画フレーム',tel_ptr:'ポインタ座標',tel_works:'収録作品',tel_notes:'研究手記',
      s01_idx:'01 // RESEARCH AXES',s01_sub:'三大研究・制作の柱',s01_title:'表現と工学が交差する 3 つの実験軸',s01_lead:'数値シミュレーション、生成的映像設計、エッジインフラを単一の美学的グリッドへ統合します。',
      p1_t:'リアルタイム 3D & シェーダー表現',p1_d:'Three.js / WebGL2 / GLSL による粒子物理、地形干渉メッシュ、60fps 空間インタラクションの実装。',
      p2_t:'生成式 AI & 映像制作パイプライン',p2_d:'ComfyUI・多視点制御ネット・再照明シェーダーを用いた 2K キャラクター設定と映像シークエンス生成。',
      p3_t:'HCI・情報可視化 & エッジ Web',p3_d:'Cloudflare Workers + D1 による依存ゼロの超低遅延配信と、スイス・タイポグラフィに基づく情報設計。',
      s02_idx:'02 // SELECTED WORKS',s02_sub:'65/35 ワイドギャラリー',s02_title:'厳選作品アーカイブ',s02_lead:'各作品カードをクリックすると、背景・課題、技術パイプライン、動画／デモ試遊を含む詳細ケーススタディを開きます。',
      s02_all_page:'独立ギャラリーを開く ↗',
      cat_all:'ALL',cat_3d:'3D・WEBGL',cat_video:'VIDEO',cat_ai:'AI・MEDIA',cat_web:'WEB',
      inspect_case:'ケーススタディを開く →',
      cs_bg:'01 // 背景と命題 (THESIS)',cs_pipe:'02 // 技術パイプライン (PIPELINE)',cs_out:'03 // 成果と構成 (OUTCOME)',cs_links:'04 // リンク・環境',
      cs_video_ready:'16:9 プレーヤーまたはフルスクリーンデモを起動できます。',cs_bili_btn:'Bilibili で視聴 ↗',cs_demo_btn:'ライブデモを開く ↗',cs_repo_btn:'ソースリポジトリ ↗',cs_no_video:'現在プロシージャル設計図プレビューを表示中（管理画面から Bilibili BV 番号または MP4 リンクを設定可能）。',
      s03_idx:'03 // DIGITAL MEDIA LAB',s03_sub:'リアルタイム 60FPS 実験室',s03_title:'組み込みインタラクティブ・ラボ',s03_lead:'3 種類の数理ビジュアルアルゴリズムをブラウザ上で直接操作できます。ドラッグで視点回転、スライダーで物理パラメータを調整。',
      s03_full_page:'/playground 単体画面 ↗',
      lab_mode_lbl:'アルゴリズム切替',lab_speed_lbl:'演算速度',lab_density_lbl:'ノード密度',lab_pal_lbl:'カラーパレット',
      lab_pause:'一時停止',lab_resume:'再開',lab_full:'全画面 [ESC]',lab_exit_fs:'全画面を終了 [ESC]',
      lab_d_fluid:'カールノイズ場に沿って粒子が流線を描き、ポインタ周辺の渦度へリアルタイムに反応します。',
      lab_d_attractor:'3D 軌道アトラクタの空間投影。キャンバスをドラッグして視点角度を自在に回転できます。',
      lab_d_terrain:'透視投影された 3D 干渉波形メッシュ。マウス移動に応じて波紋ベクトルが地形上を伝播します。',
      s04_idx:'04 // TECHNICAL STACK',s04_sub:'動的マーキー & 4 列技術マトリクス',s04_title:'技術スタック構成',s04_lead:'リアルタイムグラフィックスからクラウドエッジ配信まで、制作を支える 4 つのコア領域。',
      sk_c1:'01 / WebGL & 3D',sk_c2:'02 / 映像・モーショングラフィックス',sk_c3:'03 / 生成 AI & データ表現',sk_c4:'04 / Web & クラウドネイティブ',
      s05_idx:'05 // TIMELINE & PORTFOLIO CV',s05_sub:'研究経歴・A4 図録プレビュー',s05_title:'研究履歴書 & A4 ポートフォリオ目録',s05_lead:'右側の A4 カタログカードをクリックすると、履歴書サマリーと作品索引の 2 タブ構成プレビューが開き、そのまま PDF 出力できます。',
      a4_badge:'A4 CATALOGUE // 210×297MM',a4_title:'研究履歴書 & 厳選作品ポートフォリオ',a4_sub:'東京デジタルメディア研究提出用・オンライン閲覧および PDF エクスポート対応',a4_open:'A4 プレビュー / PDF 出力を開く →',
      cv_tab_summary:'01 // 研究履歴書サマリー',cv_tab_works:'02 // 作品インデックス目録',cv_print:'印刷 / PDF 保存',cv_gcs:'GCS 東京 PDF ダウンロード ↗',cv_gcs_unset:'GCS PDF 未接続（/admin で設定可能）',
      s06_idx:'06 // RESEARCH NOTES',s06_sub:'D1 記事アーカイブ・リーダー',s06_title:'研究手記・技術ノート',s06_lead:'設計思想やシェーダー検証、エッジ実装の記録。クリックすると進捗バー付きのモーダルリーダーで閲覧できます。',
      notes_ph:'タイトル・概要・タグで絞り込み…',notes_all:'すべて',notes_read:'ノートを読む →',notes_standalone:'独立記事ページを開く ↗',notes_like:'いいね',
      s07_idx:'07 // GUESTBOOK & ACADEMIC CONTACT',s07_sub:'芳名録・研究室連絡窓口',s07_title:'芳名録 & 研究室・教授向けコンタクト',s07_lead:'展示への感想や技術的なコメントをお寄せください。右側からは連絡先メールアドレスのワンクリックコピーが可能です。',
      gb_title:'芳名録にメッセージを残す',gb_nick_ph:'お名前 / ご所属 *',gb_msg_ph:'ご感想・コメント（2〜500 文字）*',gb_web_ph:'Web サイト / ORCID / GitHub（任意）',gb_submit:'メッセージを送信 →',gb_sending:'送信中…',gb_empty:'まだメッセージはありません。最初のひとことをどうぞ。',
      ct_kicker:'ACADEMIC & COLLABORATION INQUIRY',ct_title:'教授・共同研究・制作のご連絡',ct_desc:'研究室訪問、研究計画書・ポートフォリオ PDF のご請求、インタラクティブ展示・共同制作のご相談は以下の窓口よりご連絡ください。',
      ct_copy:'メールをコピー',ct_copied:'メールアドレスをコピーしました',
      mount_cdn_t:'SLOT A // 外部メディア CDN マウント（GCS / R2）',mount_cdn_unset:'2K 画像・高ビットレート MP4・PDF 配信用外部バケット予約領域（/admin で設定可）。Worker 3MB 制限を保護。',
      mount_l2d_t:'SLOT B // LIVE2D / 3D 修了証書ステージ（遅延ロード枠）',mount_l2d_desc:'将来の Live2D Cubism モデルおよび 3D .glb 証明書の遅延マウント用コンテナ（初期 60fps 予算に影響なし）。',
      cmdk_ph:'セクション・作品・記事・コマンドを検索…',cmdk_empty:'一致する項目が見つかりません',
      toc_title:'目次 // INDEX',copy_code:'COPY',copied_code:'COPIED',close:'閉じる [ESC]',
      toast_lang:'表示言語を日本語に切り替えました',toast_theme_dark:'ダーク策展テーマに切り替えました',toast_theme_light:'美術館図録（ライト）テーマに切り替えました',
      toast_gb_ok:'芳名録にメッセージを投稿しました',toast_gb_len:'お名前は 2〜24 文字、本文は 2〜500 文字で入力してください',toast_liked:'いいね済みです',toast_like_ok:'いいねを記録しました'
    },
    zh:{
      nav_works:'精选作品',nav_lab:'实验室',nav_skills:'技术栈',nav_cv:'履历・CV',nav_notes:'研究手记',nav_guestbook:'访客芳名录',nav_admin:'后台',
      nav_home:'策展首页',nav_about:'个人履历',
      hero_kicker:'CATALOG NO. ELY-2026 // 东京数字媒体策展馆双语档案',
      hero_h1:'空间计算与生成媒体的<span class="accent">视觉建筑</span>。',
      hero_bio:'横跨实时 3D 着色器、2K 多视角 AIGC 影像管线与边缘全栈 Web 架构的个人研究与作品策展档案。',
      cta_works:'[ 01 ] 浏览精选作品 →',cta_lab:'[ 02 ] 进入数字实验室',cta_cv:'[ 03 ] 作品集 PDF / CV 预览',
      placard_title:'EXHIBITION PLACARD',placard_code:'VER // '+${JSON.stringify(VERSION)},
      pk_curator:'策展人 / 作者',pk_focus:'研究方向',pk_base:'坐标与时区',pk_status:'当前状态',pk_archive:'运行架构',pk_cmd:'快捷指令',
      pv_focus:'WebGL / GLSL / AIGC / Edge Web',pv_arch:'CF Workers + D1（零依赖单文件）',pv_cmd:'Ctrl+K / ⌘+K 全局检索',
      tel_jst:'东京 JST',tel_fps:'实时帧率',tel_ptr:'指针坐标',tel_works:'收录作品',tel_notes:'研究手记',
      s01_idx:'01 // RESEARCH AXES',s01_sub:'三大研究与创作支柱',s01_title:'美学秩序与数字工程交汇的三条实验轴',s01_lead:'将实时数值模拟、生成式视觉管线与轻量边缘基础设施统一于高对比度瑞士网格中。',
      p1_t:'实时 3D 与着色器表现',p1_d:'基于 Three.js / WebGL2 / GLSL 的粒子流体场、波形干涉地形与 60fps 空间交互体验构建。',
      p2_t:'生成式 AI 与影像管线',p2_d:'结合 ComfyUI、多视角控制与重光照着色，构建 2K 角色设定与数字视听短片工作流。',
      p3_t:'HCI、信息可视化与边缘 Web',p3_d:'基于 Cloudflare Workers + D1 的亚 10ms 零依赖架构与高密度信息排印界面设计。',
      s02_idx:'02 // SELECTED WORKS',s02_sub:'65/35 宽屏交替画廊',s02_title:'精选作品档案',s02_lead:'点击任意作品行可打开完整案例拆解弹窗，查看背景命题、技术路径以及 B 站 / MP4 / 实验室实时预览。',
      s02_all_page:'打开独立作品页 ↗',
      cat_all:'ALL',cat_3d:'3D・WEBGL',cat_video:'VIDEO',cat_ai:'AI・MEDIA',cat_web:'WEB',
      inspect_case:'查看案例拆解 →',
      cs_bg:'01 // 背景与命题 (THESIS)',cs_pipe:'02 // 技术路径 (PIPELINE)',cs_out:'03 // 成果与标签 (OUTCOME)',cs_links:'04 // 预览与外链',
      cs_video_ready:'支持 16:9 嵌入式播放器或独立全屏体验。',cs_bili_btn:'前往 Bilibili 观看 ↗',cs_demo_btn:'打开实时演示 ↗',cs_repo_btn:'查看源码仓库 ↗',cs_no_video:'当前展示程序化工程蓝图（可在 /admin 中绑定 B 站 BV 号或高码率 MP4 视频直链）。',
      s03_idx:'03 // DIGITAL MEDIA LAB',s03_sub:'实时 60FPS 交互实验场',s03_title:'嵌入式数字媒体交互实验室',s03_lead:'在浏览器中直接操控 3 种实时图形算法：拖拽旋转 3D 视角、调节速度/密度与色板，支持一键全屏沉浸。',
      s03_full_page:'/playground 独立实验室 ↗',
      lab_mode_lbl:'算法模式切换',lab_speed_lbl:'演化速率',lab_density_lbl:'粒子/网格密度',lab_pal_lbl:'色彩方案',
      lab_pause:'暂停演化',lab_resume:'继续演化',lab_full:'沉浸全屏 [ESC]',lab_exit_fs:'退出全屏 [ESC]',
      lab_d_fluid:'基于旋度噪声（Curl Noise）的实时流体力场，粒子轨迹随鼠标涡旋产生折射偏移。',
      lab_d_attractor:'3D 轨道吸引子粒子星系，支持拖拽任意旋转视角并响应指针引力场偏移。',
      lab_d_terrain:'透视投影 3D 声波线框地形，指针移动会在网格表面触发衰减式径向干涉波纹。',
      s04_idx:'04 // TECHNICAL STACK',s04_sub:'动态跑马灯 & 4 列技术矩阵',s04_title:'工程与创作技术矩阵',s04_lead:'覆盖实时图形渲染、动态影像后期、生成式 AI 与云原生边缘部署的四维能力结构。',
      sk_c1:'01 / WebGL 与实时 3D',sk_c2:'02 / 动态影像与动画',sk_c3:'03 / 生成式 AI 与数据表达',sk_c4:'04 / Web 与云原生架构',
      s05_idx:'05 // TIMELINE & PORTFOLIO CV',s05_sub:'学术履历 & A4 作品集预览',s05_title:'学术时间轴与 A4 作品集 / CV 图录',s05_lead:'点击右侧 A4 图录卡片可弹出双标签预览弹窗（研究简历摘要 / 作品索引目录），支持一键导出 PDF 或接入东京 GCS 云端直链。',
      a4_badge:'A4 CATALOGUE // 210×297MM',a4_title:'研究简历 & 精选作品集目录',a4_sub:'适配科研申请与策展归档：支持在线双标签预览及浏览器原生 A4 PDF 导出',a4_open:'打开 A4 预览 / 导出 PDF →',
      cv_tab_summary:'01 // 研究简历摘要',cv_tab_works:'02 // 作品索引目录',cv_print:'打印 / 导出 PDF',cv_gcs:'GCS 东京 PDF 直链下载 ↗',cv_gcs_unset:'暂未绑定 GCS PDF（可在 /admin 中配置）',
      s06_idx:'06 // RESEARCH NOTES',s06_sub:'D1 研究手记与阅读器',s06_title:'研究手记 / 技术文章',s06_lead:'记录系统架构、Shader 实验与 AIGC 管线思考；点击文章可开启带顶部阅读进度条与可复制代码块的阅读弹窗。',
      notes_ph:'按标题、摘要或标签检索手记…',notes_all:'全部',notes_read:'阅读全文 →',notes_standalone:'打开独立文章页 ↗',notes_like:'点赞支持',
      s07_idx:'07 // GUESTBOOK & ACADEMIC CONTACT',s07_sub:'访客芳名录与教授联系卡',s07_title:'访客芳名录 & 研究联系窗口',s07_lead:'欢迎留下你的想法、交流建议或致意；右侧支持一键复制联系邮箱，并预留了外部媒体与 3D 证书挂载位。',
      gb_title:'在芳名录留下足迹',gb_nick_ph:'昵称 / 所属机构 *',gb_msg_ph:'留言内容（2–500 字）*',gb_web_ph:'个人主页 / ORCID / GitHub（选填）',gb_submit:'提交留言 →',gb_sending:'提交中…',gb_empty:'暂无访客留言，欢迎留下第一条足迹。',
      ct_kicker:'ACADEMIC & COLLABORATION INQUIRY',ct_title:'教授联系・研究合作・展陈咨询',ct_desc:'如需索取完整研究计划书、高分辨率作品集 PDF，或探讨实验室研究、数字媒体项目合作，欢迎通过下方邮箱联系。',
      ct_copy:'一键复制邮箱',ct_copied:'联系邮箱已复制到剪贴板',
      mount_cdn_t:'SLOT A // 外部媒体 CDN 挂载位（GCS / R2）',mount_cdn_unset:'预留用于挂载 2K 图像、高码率 MP4 与 PDF 作品集直链（可在 /admin 配置），严守 Worker 3MB 体积红线。',
      mount_l2d_t:'SLOT B // LIVE2D / 3D 证书展示挂载位',mount_l2d_desc:'已预留异步懒加载舞台容器，未来可无损挂载 Live2D 角色或 .glb 3D 证书模型而不影响首屏 60fps 性能。',
      cmdk_ph:'搜索页面模块、作品、研究手记或切换语言/主题…',cmdk_empty:'未找到匹配的结果',
      toc_title:'目录 // INDEX',copy_code:'复制',copied_code:'已复制',close:'关闭 [ESC]',
      toast_lang:'已切换为简体中文界面',toast_theme_dark:'已切换为暗夜策展主题',toast_theme_light:'已切换为美术馆纸感亮色主题',
      toast_gb_ok:'留言已发布并同步刷新',toast_gb_len:'昵称需 2–24 字，正文需 2–500 字',toast_liked:'已经点赞过了',toast_like_ok:'感谢你的点赞支持'
    }
  };

  function getLang(){
    return document.documentElement.getAttribute('data-lang')==='zh'?'zh':'ja';
  }
  function getTheme(){
    return document.documentElement.getAttribute('data-theme')==='light'?'light':'dark';
  }
  window.__t=function(k){
    var l=getLang();
    return (DICT[l]&&DICT[l][k])||(DICT.ja[k])||k;
  };

  function applyI18n(){
    var l=getLang();
    document.documentElement.lang=l==='zh'?'zh-CN':'ja';
    document.querySelectorAll('[data-i18n]').forEach(function(el){
      var k=el.getAttribute('data-i18n');
      var v=window.__t(k);
      if(el.getAttribute('data-i18n-html')==='1')el.innerHTML=v;
      else el.textContent=v;
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function(el){
      el.setAttribute('placeholder',window.__t(el.getAttribute('data-i18n-ph')));
    });
    document.querySelectorAll('[data-bi-ja]').forEach(function(el){
      el.textContent=el.getAttribute(l==='zh'?'data-bi-zh':'data-bi-ja')||'';
    });
    var jaBtn=document.getElementById('langJa'),zhBtn=document.getElementById('langZh');
    if(jaBtn)jaBtn.classList.toggle('on',l==='ja');
    if(zhBtn)zhBtn.classList.toggle('on',l==='zh');
    var pb=document.getElementById('labPause');
    if(pb){
      var isP=pb.getAttribute('data-paused')==='1';
      pb.textContent=window.__t(isP?'lab_resume':'lab_pause');
    }
    var thBtn=document.getElementById('themeToggle');
    if(thBtn)thBtn.textContent=getTheme()==='light'?'☀ LIGHT':'◐ DARK';
  }

  window.__setLang=function(l,silent){
    var lang=l==='zh'?'zh':'ja';
    document.documentElement.setAttribute('data-lang',lang);
    try{localStorage.setItem('elysia-lang',lang);}catch(e){}
    applyI18n();
    window.dispatchEvent(new CustomEvent('langchange',{detail:lang}));
    if(!silent)window.__toast(window.__t('toast_lang'));
  };

  window.__applyTheme=function(t,silent){
    var theme=t==='light'?'light':'dark';
    document.documentElement.setAttribute('data-theme',theme);
    try{localStorage.setItem('elysia-theme',theme);}catch(e){}
    var m=document.querySelector('meta[name="theme-color"]');
    if(m)m.setAttribute('content',theme==='light'?'#F4F3EF':'#07070A');
    applyI18n();
    window.dispatchEvent(new CustomEvent('themechange',{detail:theme}));
    if(!silent)window.__toast(window.__t(theme==='light'?'toast_theme_light':'toast_theme_dark'));
  };

  window.__toast=function(msg,isErr){
    var el=document.getElementById('toast');
    if(!el)return;
    el.textContent=String(msg||'');
    el.classList.toggle('err',Boolean(isErr));
    el.classList.add('show');
    clearTimeout(window.__tt);
    window.__tt=setTimeout(function(){el.classList.remove('show');},2400);
  };

  window.__copyText=function(text,toastMsg){
    var s=String(text||'');
    if(!s)return;
    var done=function(){window.__toast(toastMsg||window.__t('copied_code'));};
    var fallback=function(){
      try{
        var ta=document.createElement('textarea');
        ta.value=s;ta.style.position='fixed';ta.style.opacity='0';
        document.body.appendChild(ta);ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      }catch(e){
        window.__toast('Copy failed',true);
      }
    };
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(s).then(done).catch(fallback);
    }else{
      fallback();
    }
  };

  var jaB=document.getElementById('langJa'),zhB=document.getElementById('langZh');
  if(jaB)jaB.addEventListener('click',function(){window.__setLang('ja');});
  if(zhB)zhB.addEventListener('click',function(){window.__setLang('zh');});
  var thB=document.getElementById('themeToggle');
  if(thB)thB.addEventListener('click',function(){
    window.__applyTheme(getTheme()==='dark'?'light':'dark');
  });
  window.addEventListener('labstatechange',applyI18n);

  // Live Tokyo JST Clock
  var jstEl=document.getElementById('telClock');
  if(jstEl){
    (function tickClock(){
      try{
        var fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
        jstEl.textContent=fmt.format(new Date())+' JST';
      }catch(e){
        var d=new Date(Date.now()+9*3600000);
        var p=function(n){return (n<10?'0':'')+n;};
        jstEl.textContent=p(d.getUTCHours())+':'+p(d.getUTCMinutes())+':'+p(d.getUTCSeconds())+' JST';
      }
      setTimeout(tickClock,1000);
    })();
  }

  // Hero Typer
  var tw=document.querySelector('.hero-typer .tw');
  if(tw){
    var rList=[];
    try{rList=JSON.parse(tw.getAttribute('data-roles')||'[]');}catch(e){}
    if(rList.length){
      var ri=0,ci=0,del=false;
      (function typeTick(){
        var w=String(rList[ri]||'');
        if(!w)return;
        if(!del){ci++;if(ci>w.length){del=true;setTimeout(typeTick,1500);return;}}
        else{ci--;if(ci<0){del=false;ri=(ri+1)%rList.length;ci=0;}}
        tw.textContent=w.slice(0,ci);
        setTimeout(typeTick,del?40:78);
      })();
    }
  }

  // Copy code buttons
  document.addEventListener('click',function(e){
    var b=e.target.closest('.copy-btn');
    if(b){
      var pre=b.parentElement.querySelector('code');
      if(!pre)return;
      window.__copyText(pre.textContent||'',window.__t('copied_code'));
      b.textContent=window.__t('copied_code');
      setTimeout(function(){b.textContent=window.__t('copy_code');},1500);
    }
  });

  // Standalone blog scroll progress + TOC
  var rp=document.getElementById('readProgress');
  if(rp){
    var upd=function(){
      var h=document.documentElement.scrollHeight-window.innerHeight;
      rp.style.width=(h>0?Math.min(100,Math.max(0,window.scrollY/h*100)):0)+'%';
    };
    window.addEventListener('scroll',upd,{passive:true});upd();
  }
  var tocLinks=document.querySelectorAll('.toc a');
  if(tocLinks.length&&'IntersectionObserver' in window){
    var heads=document.querySelectorAll('.prose h2[id],.prose h3[id]');
    var to=new IntersectionObserver(function(es){
      es.forEach(function(x){
        if(x.isIntersecting){
          tocLinks.forEach(function(a){a.classList.toggle('active',a.getAttribute('href')==='#'+x.target.id);});
        }
      });
    },{rootMargin:'-15% 0px -75% 0px'});
    heads.forEach(function(h){to.observe(h);});
  }

  // Email Copy Trigger
  var copyEmailBtn=document.getElementById('copyEmailBtn');
  if(copyEmailBtn){
    copyEmailBtn.addEventListener('click',function(){
      var em=copyEmailBtn.getAttribute('data-email')||'contact@elysia1111.cv';
      window.__copyText(em,window.__t('ct_copied')+': '+em);
    });
  }

  // Command Palette (Ctrl+K / Cmd+K)
  var cmdk=document.getElementById('cmdk');
  var cmdBtn=document.getElementById('cmdkBtn');
  if(cmdk){
    var input=document.getElementById('cmdkInput'),listEl=document.getElementById('cmdkList');
    var rawItems=[];
    try{rawItems=JSON.parse(document.getElementById('cmdkData').textContent||'[]');}catch(e){}
    var sel=0,shown=[];
    function escCmd(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
    function renderCmd(){
      var lang=getLang();
      var q=(input.value||'').toLowerCase().trim();
      shown=rawItems.filter(function(it){
        var txt=((it.label||'')+' '+(it.label_zh||'')+' '+(it.sub||'')+' '+(it.sub_zh||'')).toLowerCase();
        return !q||txt.indexOf(q)>=0;
      }).slice(0,14);
      if(!shown.length){
        listEl.innerHTML='<div class="cmdk-empty">'+escCmd(window.__t('cmdk_empty'))+'</div>';
        return;
      }
      listEl.innerHTML=shown.map(function(it,i){
        var lb=lang==='zh'?(it.label_zh||it.label):(it.label||it.label_zh);
        var sb=lang==='zh'?(it.sub_zh||it.sub):(it.sub||it.sub_zh);
        return '<div class="cmdk-item'+(i===sel?' sel':'')+'" data-i="'+i+'"><span class="cmdk-ic">'+escCmd(it.icon)+'</span><span class="cmdk-label">'+escCmd(lb)+'<small>'+escCmd(sb||'')+'</small></span></div>';
      }).join('');
    }
    function openCmd(){cmdk.classList.add('open');input.value='';sel=0;renderCmd();setTimeout(function(){input.focus();},20);}
    function closeCmd(){cmdk.classList.remove('open');}
    function execCmd(i){
      var it=shown[i];if(!it)return;
      closeCmd();
      if(it.act==='theme'){window.__applyTheme(getTheme()==='dark'?'light':'dark');return;}
      if(it.act==='lang'){window.__setLang(getLang()==='ja'?'zh':'ja');return;}
      if(it.act==='cv'){if(window.__openCvModal)window.__openCvModal();else location.href='/#cv';return;}
      if(it.act==='email'){window.__copyText(it.val||'contact@elysia1111.cv',window.__t('ct_copied'));return;}
      if(it.act==='work'&&window.__openWorkById){window.__openWorkById(it.val);return;}
      if(it.act==='post'&&window.__openPostById){window.__openPostById(it.val);return;}
      if(it.href){
        if(it.href.charAt(0)==='#'&&document.querySelector(it.href)){
          document.querySelector(it.href).scrollIntoView({behavior:'smooth'});
        }else{
          location.href=it.href;
        }
      }
    }
    if(cmdBtn)cmdBtn.addEventListener('click',openCmd);
    document.addEventListener('keydown',function(e){
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();
        cmdk.classList.contains('open')?closeCmd():openCmd();
      }else if(e.key==='Escape'){
        if(cmdk.classList.contains('open'))closeCmd();
        document.querySelectorAll('.modal-mask.open').forEach(function(m){m.classList.remove('open');});
      }
    });
    cmdk.addEventListener('click',function(e){if(e.target===cmdk)closeCmd();});
    input.addEventListener('input',function(){sel=0;renderCmd();});
    input.addEventListener('keydown',function(e){
      if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(sel+1,Math.max(0,shown.length-1));renderCmd();}
      else if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(sel-1,0);renderCmd();}
      else if(e.key==='Enter'){e.preventDefault();execCmd(sel);}
    });
    listEl.addEventListener('click',function(e){
      var item=e.target.closest('.cmdk-item');
      if(item)execCmd(Number(item.getAttribute('data-i')));
    });
  }

  applyI18n();
})();`;

// ---------- M3 Case-Study Modal & Work Gallery Interactivity ----------
const PROJ_MODAL_JS = String.raw`(function(){
  var dataEl=document.getElementById('worksData');
  var listEl=document.getElementById('worksList');
  var modal=document.getElementById('projModal');
  if(!dataEl)return;
  var WORKS=[];
  try{WORKS=JSON.parse(dataEl.textContent||'[]');}catch(e){}
  var activeCat='all';

  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function bvid(s){var m=String(s||'').match(/BV([0-9A-Za-z]{10})/);return m?'BV'+m[1]:'';}
  function isVidFile(s){return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(String(s||'').trim());}
  function svgFallback(title,id,cat){
    var h=2166136261,s=String(title||'')+'|'+id;
    for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
    h=h>>>0;
    var ac=cat==='video'?'#F472B6':(cat==='ai'?'#A78BFA':'#38BDF8');
    var ac2=cat==='video'?'#A78BFA':(cat==='ai'?'#F472B6':'#38BDF8');
    var grid='';
    for(var x=40;x<640;x+=40)grid+='<line x1="'+x+'" y1="0" x2="'+x+'" y2="360" stroke="rgba(255,255,255,0.045)"/>';
    for(var y=40;y<360;y+=40)grid+='<line x1="0" y1="'+y+'" x2="640" y2="'+y+'" stroke="rgba(255,255,255,0.045)"/>';
    var art='';
    if(cat==='3d'){
      for(var row=0;row<9;row++){
        var by=82+row*24,d='M 56 '+by;
        for(var px=56;px<=584;px+=22){
          var amp=Math.sin((px+h+row*37)*0.025)*16+Math.cos((px-row*22)*0.04)*8;
          d+=' L '+px+' '+(by+amp).toFixed(1);
        }
        art+='<path d="'+d+'" fill="none" stroke="'+(row%2===0?ac:ac2)+'" stroke-opacity="'+(0.26+row*0.08).toFixed(2)+'" stroke-width="1.2"/>';
      }
      art+='<rect x="48" y="48" width="544" height="264" fill="none" stroke="rgba(255,255,255,0.16)"/>';
    }else if(cat==='video'){
      art='<circle cx="320" cy="180" r="108" fill="none" stroke="'+ac+'" stroke-opacity="0.48" stroke-width="1.3"/>'
        +'<circle cx="320" cy="180" r="70" fill="none" stroke="'+ac2+'" stroke-opacity="0.65" stroke-dasharray="4 6"/>'
        +'<circle cx="320" cy="180" r="28" fill="none" stroke="rgba(255,255,255,0.75)"/>'
        +'<line x1="80" y1="180" x2="560" y2="180" stroke="rgba(255,255,255,0.2)"/>'
        +'<line x1="320" y1="36" x2="320" y2="324" stroke="rgba(255,255,255,0.2)"/>'
        +'<polygon points="311,166 311,194 337,180" fill="'+ac+'"/>';
    }else if(cat==='ai'){
      art='<rect x="64" y="64" width="150" height="232" fill="none" stroke="'+ac+'" stroke-opacity="0.6" stroke-width="1.2"/>'
        +'<rect x="245" y="64" width="150" height="232" fill="none" stroke="'+ac2+'" stroke-opacity="0.88" stroke-width="1.4"/>'
        +'<rect x="426" y="64" width="150" height="232" fill="none" stroke="'+ac+'" stroke-opacity="0.6" stroke-width="1.2"/>'
        +'<circle cx="139" cy="152" r="34" fill="none" stroke="rgba(255,255,255,0.38)"/>'
        +'<polygon points="320,104 358,180 320,256 282,180" fill="none" stroke="'+ac2+'" stroke-width="1.3"/>'
        +'<circle cx="501" cy="152" r="34" fill="none" stroke="rgba(255,255,255,0.38)" stroke-dasharray="3 4"/>'
        +'<line x1="214" y1="180" x2="245" y2="180" stroke="'+ac+'"/><line x1="395" y1="180" x2="426" y2="180" stroke="'+ac2+'"/>';
    }else{
      art='<rect x="70" y="66" width="500" height="228" fill="none" stroke="rgba(255,255,255,0.18)"/>'
        +'<line x1="70" y1="120" x2="570" y2="120" stroke="'+ac+'" stroke-opacity="0.45"/>'
        +'<line x1="240" y1="66" x2="240" y2="294" stroke="rgba(255,255,255,0.15)"/>'
        +'<circle cx="155" cy="206" r="38" fill="none" stroke="'+ac+'" stroke-width="1.4"/>'
        +'<circle cx="405" cy="206" r="56" fill="none" stroke="'+ac2+'" stroke-opacity="0.58" stroke-dasharray="5 5"/>'
        +'<line x1="193" y1="206" x2="349" y2="206" stroke="'+ac+'" stroke-width="1.2"/>'
        +'<rect x="387" y="188" width="36" height="36" fill="none" stroke="rgba(255,255,255,0.7)"/>';
    }
    var gid='sg'+(h%99999);
    return '<svg class="gen-cover" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="'+gid+'" cx="50%" cy="48%" r="65%"><stop offset="0%" stop-color="'+ac+'" stop-opacity="0.18"/><stop offset="100%" stop-color="#07070A" stop-opacity="1"/></radialGradient></defs><rect width="640" height="360" fill="#07070A"/><rect width="640" height="360" fill="url(#'+gid+')"/>'+grid+art+'<path d="M18 30 L18 18 L30 18 M610 18 L622 18 L622 30 M18 330 L18 342 L30 342 M610 342 L622 342 L622 330" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/></svg>';
  }

  function renderGallery(){
    if(!listEl)return;
    var lang=document.documentElement.getAttribute('data-lang')==='zh'?'zh':'ja';
    var qEl=document.getElementById('projSearch');
    var q=qEl?qEl.value.toLowerCase().trim():'';
    var items=WORKS.filter(function(w){
      var catOk=activeCat==='all'||w.category===activeCat;
      var hay=(w.title+' '+w.title_zh+' '+w.description+' '+w.description_zh+' '+w.tech_stack).toLowerCase();
      return catOk&&(!q||hay.indexOf(q)>=0);
    });
    var cntEl=document.getElementById('worksMatchCount');
    if(cntEl)cntEl.textContent=String(items.length).padStart(2,'0')+' / '+String(WORKS.length).padStart(2,'0');
    if(!items.length){
      listEl.innerHTML='<div class="empty" style="margin:24px;">'+window.__t('cmdk_empty')+'</div>';
      return;
    }
    listEl.innerHTML=items.map(function(w,i){
      var ttl=lang==='zh'?(w.title_zh||w.title):w.title;
      var dsc=lang==='zh'?(w.description_zh||w.description):w.description;
      var tags=String(w.tech_stack||'').split(',').map(function(t){return t.trim();}).filter(Boolean).slice(0,4).map(function(t){return '<span class="tag">'+esc(t)+'</span>';}).join('');
      var catLbl=w.category==='3d'?'3D・WEBGL':(w.category==='video'?'VIDEO':(w.category==='ai'?'AI・MEDIA':'WEB'));
      var vis=w.cover_url
        ?'<img src="'+esc(w.cover_url)+'" alt="'+esc(ttl)+'" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';"/><div style="display:none;width:100%;height:100%">'+svgFallback(ttl,w.id,w.category)+'</div>'
        :svgFallback(ttl,w.id,w.category);
      return '<article class="work-row'+(i%2===1?' rev':'')+'" data-open-work="'+w.id+'">'
        +'<div class="work-visual">'+vis+'<div class="work-scan"></div><span class="work-stamp">'+esc(w.code||('W-0'+(i+1)))+' // '+esc(w.year||'2026')+'</span><span class="work-cat-badge">'+catLbl+'</span></div>'
        +'<div class="work-info">'
          +'<div><div class="work-meta-top"><span>INDEX '+String(i+1).padStart(2,'0')+' / '+String(items.length).padStart(2,'0')+'</span><span>'+catLbl+'</span></div>'
          +'<h3 class="work-title">'+esc(ttl)+'</h3>'
          +'<p class="work-desc">'+esc(dsc)+'</p></div>'
          +'<div class="work-foot"><div class="tags">'+tags+'</div><span class="work-open-link">'+window.__t('inspect_case')+'</span></div>'
        +'</div></article>';
    }).join('');
  }

  function openWorkModal(id){
    var w=WORKS.filter(function(x){return String(x.id)===String(id);})[0];
    if(!w||!modal)return;
    var lang=document.documentElement.getAttribute('data-lang')==='zh'?'zh':'ja';
    var ttl=lang==='zh'?(w.title_zh||w.title):w.title;
    var thesis=lang==='zh'?(w.thesis_zh||w.description_zh||w.description):(w.thesis_ja||w.description);
    var pipe=lang==='zh'?(w.pipeline_zh||w.tech_stack):(w.pipeline_ja||w.tech_stack);
    var outc=lang==='zh'?(w.outcome_zh||w.description_zh):(w.outcome_ja||w.description);
    var bv=bvid(w.demo_url);
    var media='';
    if(bv){
      media='<div class="embed"><iframe src="https://player.bilibili.com/player.html?bvid='+bv+'&autoplay=0&high_quality=1&danmaku=0" scrolling="no" frameborder="0" allowfullscreen="true"></iframe></div>';
    }else if(isVidFile(w.demo_url)){
      media='<div class="embed"><video controls playsinline preload="metadata" src="'+esc(w.demo_url)+'"></video></div>';
    }else if(w.cover_url){
      media='<div style="aspect-ratio:16/9;overflow:hidden;border:1px solid var(--line);margin-bottom:14px;"><img src="'+esc(w.cover_url)+'" alt="'+esc(ttl)+'" style="width:100%;height:100%;object-fit:cover;"/></div>';
    }else{
      media='<div style="aspect-ratio:16/9;overflow:hidden;border:1px solid var(--line);margin-bottom:14px;">'+svgFallback(ttl,w.id,w.category)+'</div>';
    }

    var btns=[];
    if(bv)btns.push('<a class="btn-arch primary sm" href="https://www.bilibili.com/video/'+bv+'" target="_blank" rel="noopener">'+window.__t('cs_bili_btn')+'</a>');
    if(w.demo_url&&!bv)btns.push('<a class="btn-arch primary sm" href="'+esc(w.demo_url)+'"'+(w.demo_url.charAt(0)==='/'?'':' target="_blank" rel="noopener"')+'>'+window.__t('cs_demo_btn')+'</a>');
    if(w.repo_url)btns.push('<a class="btn-arch sm" href="'+esc(w.repo_url)+'" target="_blank" rel="noopener">'+window.__t('cs_repo_btn')+'</a>');
    var tags=String(w.tech_stack||'').split(',').map(function(t){return t.trim();}).filter(Boolean).map(function(t){return '<span class="tag cyan">'+esc(t)+'</span>';}).join('');

    document.getElementById('mdBarTitle').textContent=(w.code||'WORK')+' // '+ttl;
    document.getElementById('mdBody').innerHTML=media
      +'<p style="font-family:var(--mono);font-size:.74rem;color:var(--faint);margin:0 0 12px;">'+(bv||w.demo_url?window.__t('cs_video_ready'):window.__t('cs_no_video'))+'</p>'
      +'<h2 style="margin:0 0 8px;font-size:1.5rem;">'+esc(ttl)+'</h2>'
      +'<div class="case-grid">'
        +'<div class="case-block"><h4>'+window.__t('cs_bg')+'</h4><p>'+esc(thesis)+'</p></div>'
        +'<div class="case-block"><h4>'+window.__t('cs_pipe')+'</h4><p>'+esc(pipe)+'</p></div>'
        +'<div class="case-block"><h4>'+window.__t('cs_out')+'</h4><p>'+esc(outc)+'</p></div>'
        +'<div class="case-block"><h4>'+window.__t('cs_links')+'</h4><div class="tags" style="margin-bottom:12px;">'+tags+'</div><div style="display:flex;gap:8px;flex-wrap:wrap;">'+(btns.join('')||'<span class="tag">ARCHIVE RECORD</span>')+'</div></div>'
      +'</div>';
    modal.classList.add('open');
  }

  window.__openWorkById=openWorkModal;
  document.querySelectorAll('[data-cat]').forEach(function(btn){
    btn.addEventListener('click',function(){
      activeCat=btn.getAttribute('data-cat')||'all';
      document.querySelectorAll('[data-cat]').forEach(function(x){x.classList.remove('active');});
      btn.classList.add('active');
      renderGallery();
    });
  });
  var searchEl=document.getElementById('projSearch');
  if(searchEl)searchEl.addEventListener('input',renderGallery);
  if(listEl)listEl.addEventListener('click',function(e){
    var row=e.target.closest('[data-open-work]');
    if(row&&!e.target.closest('a'))openWorkModal(row.getAttribute('data-open-work'));
  });
  if(modal){
    modal.addEventListener('click',function(e){if(e.target===modal||e.target.closest('[data-close-modal]'))modal.classList.remove('open');});
  }
  window.addEventListener('langchange',renderGallery);
  renderGallery();
})();`;

// ---------- M6 A4 CV / Portfolio Preview Modal ----------
const CV_MODAL_JS = String.raw`(function(){
  var modal=document.getElementById('cvModal');
  if(!modal)return;
  var openBtns=document.querySelectorAll('[data-open-cv]');
  var tabBtns=modal.querySelectorAll('[data-cv-tab]');
  var tab1=document.getElementById('cvTabSummary');
  var tab2=document.getElementById('cvTabWorks');
  var printBtn=document.getElementById('cvPrintBtn');

  function showTab(n){
    tabBtns.forEach(function(b){b.classList.toggle('primary',b.getAttribute('data-cv-tab')===n);});
    if(tab1)tab1.classList.toggle('hidden',n!=='summary');
    if(tab2)tab2.classList.toggle('hidden',n!=='works');
  }

  window.__openCvModal=function(){
    showTab('summary');
    modal.classList.add('open');
  };
  openBtns.forEach(function(b){b.addEventListener('click',window.__openCvModal);});
  tabBtns.forEach(function(b){
    b.addEventListener('click',function(){showTab(b.getAttribute('data-cv-tab'));});
  });
  if(printBtn)printBtn.addEventListener('click',function(){window.print();});
  modal.addEventListener('click',function(e){
    if(e.target===modal||e.target.closest('[data-close-modal]'))modal.classList.remove('open');
  });
})();`;

// ---------- M7 Research Notes Index & Reader Modal ----------
const NOTES_MODAL_JS = String.raw`(function(){
  var dataEl=document.getElementById('homePostsData');
  var listEl=document.getElementById('notesList');
  var modal=document.getElementById('postModal');
  if(!dataEl||!listEl)return;
  var POSTS=[];
  try{POSTS=JSON.parse(dataEl.textContent||'[]');}catch(e){}
  var activeTag='';
  var searchEl=document.getElementById('notesSearch');

  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function renderNotes(){
    var q=searchEl?searchEl.value.toLowerCase().trim():'';
    var list=POSTS.filter(function(p){
      var tOk=!activeTag||String(p.tags||'').split(',').map(function(x){return x.trim();}).indexOf(activeTag)>=0;
      var hay=(p.title+' '+p.summary+' '+p.tags).toLowerCase();
      return tOk&&(!q||hay.indexOf(q)>=0);
    });
    if(!list.length){
      listEl.innerHTML='<div class="empty" style="margin:24px;">'+window.__t('cmdk_empty')+'</div>';
      return;
    }
    listEl.innerHTML=list.map(function(p){
      var tags=String(p.tags||'').split(',').map(function(x){return x.trim();}).filter(Boolean).map(function(x){return '<span class="tag">'+esc(x)+'</span>';}).join('');
      return '<article class="note-row" data-open-post="'+p.id+'">'
        +'<div class="note-date">'+esc(String(p.created_at||'').slice(0,10))+'<br/>'+p.read+' MIN READ</div>'
        +'<div><h3 class="note-title">'+esc(p.title)+'</h3><p class="note-sum">'+esc(p.summary)+'</p>'+(tags?'<div class="tags" style="margin-top:8px;">'+tags+'</div>':'')+'</div>'
        +'<div class="note-act">♥ <span id="homeLike-'+p.id+'">'+p.likes+'</span> &nbsp; '+window.__t('notes_read')+'</div>'
        +'</article>';
    }).join('');
  }

  function openPostModal(id){
    var p=POSTS.filter(function(x){return String(x.id)===String(id);})[0];
    if(!p||!modal)return;
    document.getElementById('pmTitle').textContent=p.title;
    document.getElementById('pmMeta').textContent=String(p.created_at||'').slice(0,10)+' · '+p.read+' MIN READ'+(p.tags?' · '+p.tags:'');
    document.getElementById('pmSlugLink').setAttribute('href','/blog/'+encodeURIComponent(p.slug));
    document.getElementById('pmBody').innerHTML=p.html||'';
    var likeBtn=document.getElementById('pmLikeBtn');
    var likeCnt=document.getElementById('pmLikeCount');
    likeCnt.textContent=String(p.likes||0);
    var liked=false;
    try{liked=localStorage.getItem('liked-post-'+p.id)==='1';}catch(e){}
    likeBtn.classList.toggle('liked',liked);
    likeBtn.onclick=function(){
      if(liked){window.__toast(window.__t('toast_liked'));return;}
      fetch('/api/posts/'+p.id+'/like',{method:'POST'})
        .then(function(r){return r.json();})
        .then(function(d){
          if(d.ok){
            liked=true;
            try{localStorage.setItem('liked-post-'+p.id,'1');}catch(e){}
            p.likes=d.count;
            likeCnt.textContent=String(d.count);
            var hl=document.getElementById('homeLike-'+p.id);
            if(hl)hl.textContent=String(d.count);
            likeBtn.classList.add('liked');
            window.__toast(window.__t('toast_like_ok'));
          }else{
            window.__toast(d.error||'Error',true);
          }
        })
        .catch(function(){window.__toast('Network error',true);});
    };
    var scroller=modal.querySelector('.modal');
    var bar=document.getElementById('pmProgress');
    if(scroller&&bar){
      bar.style.width='0%';
      scroller.onscroll=function(){
        var h=scroller.scrollHeight-scroller.clientHeight;
        bar.style.width=(h>0?Math.min(100,scroller.scrollTop/h*100):100)+'%';
      };
    }
    modal.classList.add('open');
  }

  window.__openPostById=openPostModal;
  document.querySelectorAll('[data-note-tag]').forEach(function(b){
    b.addEventListener('click',function(){
      activeTag=b.getAttribute('data-note-tag')||'';
      document.querySelectorAll('[data-note-tag]').forEach(function(x){x.classList.remove('active');});
      b.classList.add('active');
      renderNotes();
    });
  });
  if(searchEl)searchEl.addEventListener('input',renderNotes);
  listEl.addEventListener('click',function(e){
    var row=e.target.closest('[data-open-post]');
    if(row&&!e.target.closest('a'))openPostModal(row.getAttribute('data-open-post'));
  });
  if(modal){
    modal.addEventListener('click',function(e){if(e.target===modal||e.target.closest('[data-close-modal]'))modal.classList.remove('open');});
  }
  window.addEventListener('langchange',renderNotes);
  renderNotes();
})();`;

// ---------- M8 Live D1 Guestbook Submission + Instant Refresh ----------
const GUESTBOOK_JS = String.raw`(function(){
  var form=document.getElementById('gbForm');
  var listEl=document.getElementById('gbList');
  if(!form||!listEl)return;
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function renderMsgs(msgs){
    if(!msgs||!msgs.length){
      listEl.innerHTML='<div class="empty" data-i18n="gb_empty">'+window.__t('gb_empty')+'</div>';
      return;
    }
    listEl.innerHTML=msgs.slice(0,20).map(function(m){
      var site=(m.website&&/^https?:\/\//i.test(m.website))
        ?'<div class="gb-site"><a href="'+esc(m.website)+'" target="_blank" rel="noopener">'+esc(m.website)+' ↗</a></div>':'';
      return '<div class="gb-item"><div class="gb-head"><span class="gb-name">'+esc(m.nickname)+'</span><span class="gb-time">'+esc(String(m.created_at||'').replace('T',' ').slice(0,16))+'</span></div><div class="gb-msg">'+esc(m.message)+'</div>'+site+'</div>';
    }).join('');
  }
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var nick=document.getElementById('gbNick').value.trim();
    var msg=document.getElementById('gbMsg').value.trim();
    var web=document.getElementById('gbWeb').value.trim();
    if(nick.length<2||nick.length>24||msg.length<2||msg.length>500){
      window.__toast(window.__t('toast_gb_len'),true);
      return;
    }
    var btn=form.querySelector('button[type="submit"]');
    var oldTxt=btn.textContent;
    btn.disabled=true;btn.textContent=window.__t('gb_sending');
    fetch('/api/guestbook',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({nickname:nick,message:msg,website:web})
    }).then(function(r){
      return r.json().then(function(d){return {s:r.status,d:d};});
    }).then(function(res){
      if(res.s===201){
        form.reset();
        window.__toast(window.__t('toast_gb_ok'));
        return fetch('/api/guestbook').then(function(r){return r.json();}).then(function(g){renderMsgs(g.messages||[]);});
      }else{
        window.__toast(res.d.error||'Error',true);
      }
    }).catch(function(){
      window.__toast('Network error',true);
    }).finally(function(){
      btn.disabled=false;btn.textContent=oldTxt;
    });
  });
})();`;

// ---------- Command Palette Data Builder & Layout Shell ----------
function cmdPanel(settings, posts, works, isHome) {
  const items = [
    { icon: "00", label: "展示トップ", label_zh: "策展首页", sub: "Hero & Telemetry", sub_zh: "首屏与遥测状态", href: isHome ? "#hero" : "/" },
    { icon: "01", label: "研究の柱", label_zh: "三大研究支柱", sub: "Research Axes", sub_zh: "研究与创作方向", href: isHome ? "#pillars" : "/#pillars" },
    { icon: "02", label: "制作実績・作品", label_zh: "精选作品画廊", sub: "65/35 Exhibition", sub_zh: "作品集与案例拆解", href: isHome ? "#works" : "/projects" },
    { icon: "03", label: "デジタルラボ", label_zh: "数字媒体实验室", sub: "Fluid / Attractor / Terrain", sub_zh: "三模式实时图形算法", href: isHome ? "#lab" : "/playground" },
    { icon: "04", label: "技術スタック", label_zh: "技术栈矩阵", sub: "Marquee & 4-Col Matrix", sub_zh: "跑马灯与 4 列矩阵", href: isHome ? "#skills" : "/#skills" },
    { icon: "05", label: "経歴 & A4 CV プレビュー", label_zh: "履历时间轴 & A4 CV 预览", sub: "Open PDF / CV Modal", sub_zh: "打开双标签简历弹窗", act: isHome ? "cv" : "", href: isHome ? "" : "/about" },
    { icon: "06", label: "研究手記・ブログ", label_zh: "研究手记与博客", sub: "D1 Articles", sub_zh: "技术文章归档", href: isHome ? "#notes" : "/blog" },
    { icon: "07", label: "芳名録・連絡先", label_zh: "访客芳名录与联系", sub: "Guestbook & Contact", sub_zh: "留言板与教授联系卡", href: isHome ? "#guestbook" : "/guestbook" },
    { icon: "ADM", label: "管理画面 (/admin)", label_zh: "管理后台 (/admin)", sub: "D1 CMS Console", sub_zh: "博客、作品与站点设置", href: "/admin" },
    { icon: "JP/中", label: "言語を切り替え (JP ↔ 中文)", label_zh: "切换语言 (中文 ↔ JP)", sub: "Instant Bilingual Switch", sub_zh: "全局双语即时切换", act: "lang" },
    { icon: "◐", label: "テーマを切り替え (Dark / Light)", label_zh: "切换暗色 / 亮色纸感主题", sub: "Obsidian / Museum Paper", sub_zh: "黑曜石暗色 / 美术馆图录白", act: "act_theme_placeholder" },
    { icon: "✉", label: "連絡先メールをコピー", label_zh: "一键复制联系邮箱", sub: settings.email || "contact@elysia1111.cv", sub_zh: settings.email || "contact@elysia1111.cv", act: "email", val: settings.email || "contact@elysia1111.cv" },
  ];
  items[10].act = "theme";
  for (const w of (works || []).slice(0, 20)) {
    items.push({
      icon: w.code || "WRK",
      label: w.title,
      label_zh: w.title_zh || w.title,
      sub: "WORK // " + String(w.category || "WEB").toUpperCase(),
      sub_zh: "作品 // " + String(w.category || "WEB").toUpperCase(),
      act: isHome ? "work" : "",
      val: String(w.id),
      href: isHome ? "" : "/projects",
    });
  }
  for (const p of (posts || []).slice(0, 20)) {
    items.push({
      icon: "LOG",
      label: p.title,
      label_zh: p.title,
      sub: "NOTE // " + (p.created_at || "").slice(0, 10),
      sub_zh: "手记 // " + (p.created_at || "").slice(0, 10),
      act: isHome ? "post" : "",
      val: String(p.id),
      href: "/blog/" + encodeURIComponent(p.slug),
    });
  }
  return String.raw`<div class="cmdk" id="cmdk">
  <div class="cmdk-box">
    <input class="cmdk-input" id="cmdkInput" data-i18n-ph="cmdk_ph" placeholder="セクション・作品・記事・コマンドを検索…" autocomplete="off" />
    <div class="cmdk-list" id="cmdkList"></div>
  </div>
</div>
<script type="application/json" id="cmdkData">${jsonSafe(items)}</script>`;
}

function layout(title, settings, body, active = "", extra = {}) {
  const isHome = active === "home";
  const nav = isHome
    ? [
      '<a href="#works" data-i18n="nav_works">制作実績</a>',
      '<a href="#lab" data-i18n="nav_lab">ラボ</a>',
      '<a href="#skills" data-i18n="nav_skills">技術</a>',
      '<a href="#cv" data-i18n="nav_cv">履歴・CV</a>',
      '<a href="#notes" data-i18n="nav_notes">研究手記</a>',
      '<a href="#guestbook" data-i18n="nav_guestbook">芳名録</a>',
      '<a href="/admin" data-i18n="nav_admin">管理</a>',
    ].join("")
    : [
      '<a href="/" class="' + (active === "home" ? "active" : "") + '" data-i18n="nav_home">展示トップ</a>',
      '<a href="/projects" class="' + (active === "projects" ? "active" : "") + '" data-i18n="nav_works">制作実績</a>',
      '<a href="/playground" class="' + (active === "playground" ? "active" : "") + '" data-i18n="nav_lab">ラボ</a>',
      '<a href="/blog" class="' + (active === "blog" ? "active" : "") + '" data-i18n="nav_notes">研究手記</a>',
      '<a href="/about" class="' + (active === "about" ? "active" : "") + '" data-i18n="nav_about">プロフィール</a>',
      '<a href="/guestbook" class="' + (active === "guestbook" ? "active" : "") + '" data-i18n="nav_guestbook">芳名録</a>',
      '<a href="/admin" class="' + (active === "admin" ? "active" : "") + '" data-i18n="nav_admin">管理</a>',
    ].join("");

  return String.raw`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#07070A" />
<link rel="icon" href="/favicon.ico" type="image/svg+xml" />
<title>${escapeHtml(title)} · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>${STYLE}</style>
</head>
<body>
${extra.progress ? '<div class="progress-bar" id="readProgress"></div>' : ""}
<header class="site-header">
  <div class="nav">
    <a class="brand-box" href="/">
      <span class="brand">${escapeHtml(settings.site_name)}</span>
      <span class="brand-sub">TOKYO // ARCHIVE</span>
    </a>
    <nav class="nav-links" aria-label="Primary Navigation">${nav}</nav>
    <div class="nav-controls">
      <div class="seg" role="group" aria-label="Language Switch">
        <button type="button" class="seg-btn on" id="langJa">JP</button>
        <button type="button" class="seg-btn" id="langZh">中文</button>
      </div>
      <button type="button" class="ctrl-btn" id="themeToggle" aria-label="Toggle Theme">◐ DARK</button>
      <button type="button" class="ctrl-btn" id="cmdkBtn" aria-label="Open Command Palette">⌘K</button>
    </div>
  </div>
</header>
<main class="shell">${body}</main>
<footer class="site-footer">
  <span>© ${new Date().getFullYear()} ${escapeHtml(settings.site_name)} // TOKYO DIGITAL MEDIA EXHIBITION</span>
  <span>CLOUDFLARE WORKERS + D1 · v${VERSION}</span>
</footer>
<div class="toast" id="toast"></div>
${extra.cmdk || ""}
<script>${GLOBAL_JS}</script>
${extra.extraScript || ""}
</body>
</html>`;
}

// ---------- M6 A4 CV / Portfolio Preview Modal Markup ----------
function renderCvModal(settings, works) {
  const pdfUrl = safeUrl(settings.portfolio_pdf_url);
  const email = settings.email || "contact@elysia1111.cv";
  const tlRows = (settings.timeline_items || DEFAULT_TIMELINE).map((it) =>
    "<tr><td style=\"width:88px;font-family:monospace;font-weight:700;\">" + escapeHtml(it.date || "") + "</td>" +
    "<td><strong data-bi-ja=\"" + escapeHtml(it.title || "") + "\" data-bi-zh=\"" + escapeHtml(it.title_zh || it.title || "") + "\">" + escapeHtml(it.title || "") + "</strong>" +
    "<div style=\"color:#4C5162;font-size:12.5px;margin-top:2px;\" data-bi-ja=\"" + escapeHtml(it.desc || "") + "\" data-bi-zh=\"" + escapeHtml(it.desc_zh || it.desc || "") + "\">" + escapeHtml(it.desc || "") + "</div></td></tr>"
  ).join("");
  const workRows = (works || []).map((w, i) =>
    "<tr><td style=\"font-family:monospace;font-weight:700;\">" + escapeHtml(w.code || ("W-0" + (i + 1))) + "</td>" +
    "<td style=\"font-family:monospace;\">" + escapeHtml(w.year || "2026") + "</td>" +
    "<td style=\"font-family:monospace;text-transform:uppercase;\">" + escapeHtml(w.category || "web") + "</td>" +
    "<td><strong data-bi-ja=\"" + escapeHtml(w.title || "") + "\" data-bi-zh=\"" + escapeHtml(w.title_zh || w.title || "") + "\">" + escapeHtml(w.title || "") + "</strong>" +
    "<div style=\"color:#4C5162;font-size:12px;margin-top:2px;\">" + escapeHtml(w.tech_stack || "") + "</div></td></tr>"
  ).join("");

  return String.raw`<div class="modal-mask" id="cvModal">
  <div class="modal">
    <div class="modal-bar">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn-arch primary sm" data-cv-tab="summary" data-i18n="cv_tab_summary">01 // 研究履歴書サマリー</button>
        <button type="button" class="btn-arch sm" data-cv-tab="works" data-i18n="cv_tab_works">02 // 作品インデックス目録</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="btn-arch sm" id="cvPrintBtn" data-i18n="cv_print">印刷 / PDF 保存</button>
        ${pdfUrl ? '<a class="btn-arch sm primary" href="' + escapeHtml(pdfUrl) + '" target="_blank" rel="noopener" data-i18n="cv_gcs">GCS 東京 PDF ダウンロード ↗</a>' : '<span class="tag" data-i18n="cv_gcs_unset">GCS PDF 未接続（/admin で設定可能）</span>'}
        <button type="button" class="btn-arch sm" data-close-modal="1" data-i18n="close">閉じる [ESC]</button>
      </div>
    </div>
    <div class="modal-body" style="background:var(--surface-2);">
      <div class="cv-sheet" id="cvSheet">
        <div class="cv-sheet-head">
          <div>
            <div style="font-family:monospace;font-size:11px;letter-spacing:.14em;color:#0284C7;">PORTFOLIO &amp; RESEARCH CURRICULUM VITAE // TOKYO EDITION</div>
            <h2>${escapeHtml(settings.site_name)} — ${escapeHtml(settings.role || "Digital Media Researcher & Creative Technologist")}</h2>
          </div>
          <div style="font-family:monospace;font-size:11px;text-align:right;color:#4C5162;">
            ${escapeHtml(settings.location || "TOKYO // JST+9")}<br/>${escapeHtml(email)}
          </div>
        </div>
        <div id="cvTabSummary">
          <h3 data-bi-ja="01 // 研究ステートメント" data-bi-zh="01 // 研究陈述与方向">01 // 研究ステートメント</h3>
          <p data-bi-ja="リアルタイム 3D グラフィックス（WebGL / GLSL）、生成式 AI を活用した 2K 多視点ビジュアル生成、およびエッジ Web アーキテクチャの交差点におけるインタラクティブ表現を研究・制作しています。" data-bi-zh="专注于实时 3D 图形着色器（WebGL / GLSL）、生成式 AI 2K 多视角影像管线，以及超轻量边缘 Web 策展架构之间的交互设计研究与工程实践。">リアルタイム 3D グラフィックス（WebGL / GLSL）、生成式 AI を活用した 2K 多視点ビジュアル生成、およびエッジ Web アーキテクチャの交差点におけるインタラクティブ表現を研究・制作しています。</p>
          <h3 data-bi-ja="02 // 経歴・研究マイルストーン" data-bi-zh="02 // 学术与工程履历节点">02 // 経歴・研究マイルストーン</h3>
          <table class="cv-tbl"><tbody>${tlRows}</tbody></table>
          <h3 data-bi-ja="03 // コア技術領域" data-bi-zh="03 // 核心技术矩阵">03 // コア技術領域</h3>
          <p style="font-family:monospace;font-size:12px;">Three.js / WebGL2 / GLSL Shaders · ComfyUI / Multi-View 2K / Relighting · TypeScript / ESM / Cloudflare Workers + D1 · GCS / Docker / Python</p>
        </div>
        <div id="cvTabWorks" class="hidden">
          <h3 data-bi-ja="厳選作品インデックス目録" data-bi-zh="精选作品索引目录">厳選作品インデックス目録</h3>
          <table class="cv-tbl">
            <thead><tr><th>CODE</th><th>YEAR</th><th>TYPE</th><th data-bi-ja="作品タイトル・技術構成" data-bi-zh="作品名称与技术构成">作品タイトル・技術構成</th></tr></thead>
            <tbody>${workRows}</tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>`;
}

// ---------- M4 Shared Lab Section Markup ----------
function renderLabBlock() {
  return String.raw`<div class="lab-wrap">
  <div class="lab-stage">
    <canvas id="pgCanvas" aria-label="Interactive Digital Media Lab Canvas"></canvas>
    <div class="lab-hud">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <span class="hud-chip" id="labHudMode">MODE: 01 FLUID FIELD</span>
        <span class="hud-chip" id="labHudFps">60 FPS</span>
        <span class="hud-chip" id="labHudCount">NODES: 180</span>
      </div>
      <button type="button" class="lab-fs-exit" id="labFsExit" data-i18n="lab_exit_fs">全画面を終了 [ESC]</button>
    </div>
  </div>
  <aside class="lab-console">
    <div>
      <div class="con-lbl"><span data-i18n="lab_mode_lbl">アルゴリズム切替</span><span>3 MODES</span></div>
      <div class="mode-list">
        <button type="button" class="mode-btn on" data-lab-mode="fluid"><span>01 FLUID FIELD</span><span>CURL</span></button>
        <button type="button" class="mode-btn" data-lab-mode="attractor"><span>02 ATTRACTOR</span><span>3D ORBIT</span></button>
        <button type="button" class="mode-btn" data-lab-mode="terrain"><span>03 WAVE TERRAIN</span><span>MESH</span></button>
      </div>
    </div>
    <div>
      <div class="con-lbl"><span data-i18n="lab_speed_lbl">演算速度</span><span id="labSpeedVal">1.0x</span></div>
      <input class="range" id="labSpeed" type="range" min="0.2" max="2.8" step="0.1" value="1.0" />
    </div>
    <div>
      <div class="con-lbl"><span data-i18n="lab_density_lbl">ノード密度</span><span id="labDensityVal">180</span></div>
      <input class="range" id="labDensity" type="range" min="60" max="320" step="10" value="180" />
    </div>
    <div>
      <div class="con-lbl"><span data-i18n="lab_pal_lbl">カラーパレット</span><span>SPECTRUM</span></div>
      <div class="pal-row">
        <button type="button" class="pal-btn on" data-lab-pal="cyan">CYAN</button>
        <button type="button" class="pal-btn" data-lab-pal="magenta">MAGENTA</button>
        <button type="button" class="pal-btn" data-lab-pal="mono">MONO</button>
      </div>
    </div>
    <div class="lab-note">
      <div data-lab-desc="fluid" data-i18n="lab_d_fluid">カールノイズ場に沿って粒子が流線を描き、ポインタ周辺の渦度へリアルタイムに反応します。</div>
      <div data-lab-desc="attractor" class="hidden" data-i18n="lab_d_attractor">3D 軌道アトラクタの空間投影。キャンバスをドラッグして視点角度を自在に回転できます。</div>
      <div data-lab-desc="terrain" class="hidden" data-i18n="lab_d_terrain">透視投影された 3D 干渉波形メッシュ。マウス移動に応じて波紋ベクトルが地形上を伝播します。</div>
    </div>
    <div class="con-actions">
      <button type="button" class="btn-arch sm" id="labPause" data-paused="0" data-i18n="lab_pause">一時停止</button>
      <button type="button" class="btn-arch sm primary" id="labFull" data-i18n="lab_full">全画面 [ESC]</button>
    </div>
  </aside>
</div>`;
}

// ---------- Home Page (All 8 Exhibition Modules) ----------
function renderHome(settings, data) {
  const { posts, rawProjects, messages, likesMap, stats } = data;
  const works = resolveShowcaseProjects(rawProjects);
  const customHeadline = settings.headline && settings.headline !== DEFAULT_HEADLINE;
  const customBio = settings.bio && settings.bio !== DEFAULT_BIO;
  const roles = [settings.role || "Digital Media Researcher", "WebGL / GLSL Engineer", "AIGC Pipeline Architect", "Edge Web Builder"];
  const emailDisplay = settings.email || "contact@elysia1111.cv";

  const m1Hero = String.raw`<section class="hero" id="hero">
  <canvas id="heroCanvas" aria-hidden="true"></canvas>
  <div class="hero-grid">
    <div class="hero-main">
      <div class="hero-kicker" data-i18n="hero_kicker">CATALOG NO. ELY-2026 // 東京デジタルメディア策展アーカイブ</div>
      ${customHeadline
    ? '<h1 class="hero-h1">' + escapeHtml(settings.headline) + '</h1>'
    : '<h1 class="hero-h1" data-i18n="hero_h1" data-i18n-html="1">空間演算と生成メディアの<span class="accent">視覚建築</span>。</h1>'}
      <div class="hero-typer"><span class="mono">ROLE //</span><span class="tw" data-roles="${escapeHtml(JSON.stringify(roles))}">${escapeHtml(roles[0])}</span></div>
      ${customBio
    ? '<p class="hero-bio">' + escapeHtml(settings.bio) + '</p>'
    : '<p class="hero-bio" data-i18n="hero_bio">リアルタイム 3D シェーダー、2K 多視点 AIGC 映像パイプライン、そしてエッジ Web アーキテクチャを横断する制作・研究アーカイブ。</p>'}
      <div class="hero-ctas">
        <a href="#works" class="btn-arch primary" data-i18n="cta_works">[ 01 ] 作品一覧へ →</a>
        <a href="#lab" class="btn-arch" data-i18n="cta_lab">[ 02 ] 実験ラボへ</a>
        <button type="button" class="btn-arch" data-open-cv="1" data-i18n="cta_cv">[ 03 ] ポートフォリオ PDF / CV</button>
      </div>
    </div>
    <aside class="hero-placard" aria-label="Exhibition Metadata">
      <div class="placard-top">
        <span class="sec-idx" data-i18n="placard_title">EXHIBITION PLACARD</span>
        <span class="mono" style="font-size:.72rem;color:var(--faint);" data-i18n="placard_code">VER // ${VERSION}</span>
      </div>
      <div class="placard-rows">
        <div class="p-row"><span class="p-k" data-i18n="pk_curator">キュレーター</span><span class="p-v">${escapeHtml(settings.site_name)}</span></div>
        <div class="p-row"><span class="p-k" data-i18n="pk_focus">研究領域</span><span class="p-v" data-i18n="pv_focus">WebGL / GLSL / AIGC / Edge Web</span></div>
        <div class="p-row"><span class="p-k" data-i18n="pk_base">拠点・タイムゾーン</span><span class="p-v">${escapeHtml(settings.location || "TOKYO // JST+9")}</span></div>
        <div class="p-row"><span class="p-k" data-i18n="pk_status">ステータス</span><span class="p-v"><span class="status-dot"></span>${escapeHtml(settings.status_text || "EXHIBITION OPEN")}</span></div>
        <div class="p-row"><span class="p-k" data-i18n="pk_archive">配信基盤</span><span class="p-v" data-i18n="pv_arch">CF Workers + D1 (Zero-Dep ESM)</span></div>
        <div class="p-row"><span class="p-k" data-i18n="pk_cmd">クイック操作</span><span class="p-v c-cyan" data-i18n="pv_cmd">Ctrl+K / ⌘+K で全文検索</span></div>
      </div>
      <div class="placard-foot">
        <span>D1 LIVE SYNC</span>
        <span>${String(works.length).padStart(2, "0")} WORKS · ${String(stats.posts).padStart(2, "0")} NOTES</span>
      </div>
    </aside>
  </div>
  <div class="telemetry">
    <div class="tel-cell"><span class="tel-k" data-i18n="tel_jst">東京 JST</span><span class="tel-v" id="telClock">--:--:-- JST</span></div>
    <div class="tel-cell"><span class="tel-k" data-i18n="tel_fps">描画フレーム</span><span class="tel-v c-cyan" id="telFps">60 FPS</span></div>
    <div class="tel-cell"><span class="tel-k" data-i18n="tel_ptr">ポインタ座標</span><span class="tel-v" id="telPtr">X:0000 Y:0000</span></div>
    <div class="tel-cell"><span class="tel-k" data-i18n="tel_works">収録作品</span><span class="tel-v c-pink">${String(works.length).padStart(2, "0")} ARCHIVED</span></div>
    <div class="tel-cell"><span class="tel-k" data-i18n="tel_notes">研究手記</span><span class="tel-v">${String(stats.posts).padStart(2, "0")} PUBLISHED</span></div>
  </div>
</section>`;

  const m2Pillars = String.raw`<section class="sec" id="pillars">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s01_idx">01 // RESEARCH AXES</span>
    <span class="sec-sub" data-i18n="s01_sub">三大研究・制作の柱</span>
  </div>
  <div class="sec-title-row">
    <h2 class="sec-title" data-i18n="s01_title">表現と工学が交差する 3 つの実験軸</h2>
    <p class="sec-lead" data-i18n="s01_lead">数値シミュレーション、生成的映像設計、エッジインフラを単一の美学的グリッドへ統合します。</p>
  </div>
  <div class="pillars-grid">
    <article class="pillar">
      <div class="pillar-top"><span class="pillar-num">01</span>${pillarIconSvg(0)}</div>
      <h3 data-i18n="p1_t">リアルタイム 3D &amp; シェーダー表現</h3>
      <p data-i18n="p1_d">Three.js / WebGL2 / GLSL による粒子物理、地形干渉メッシュ、60fps 空間インタラクションの実装。</p>
      <div class="tags"><span class="tag cyan">Three.js</span><span class="tag">WebGL2</span><span class="tag">GLSL</span><span class="tag">60FPS Canvas</span></div>
    </article>
    <article class="pillar">
      <div class="pillar-top"><span class="pillar-num">02</span>${pillarIconSvg(1)}</div>
      <h3 data-i18n="p2_t">生成式 AI &amp; 映像制作パイプライン</h3>
      <p data-i18n="p2_d">ComfyUI・多視点制御ネット・再照明シェーダーを用いた 2K キャラクター設定と映像シークエンス生成。</p>
      <div class="tags"><span class="tag pink">ComfyUI</span><span class="tag">Multi-View 2K</span><span class="tag">Relighting</span><span class="tag">Cinema AV</span></div>
    </article>
    <article class="pillar">
      <div class="pillar-top"><span class="pillar-num">03</span>${pillarIconSvg(2)}</div>
      <h3 data-i18n="p3_t">HCI・情報可視化 &amp; エッジ Web</h3>
      <p data-i18n="p3_d">Cloudflare Workers + D1 による依存ゼロの超低遅延配信と、スイス・タイポグラフィに基づく情報設計。</p>
      <div class="tags"><span class="tag violet">CF Workers</span><span class="tag">D1 SQLite</span><span class="tag">Swiss Grid</span><span class="tag">Zero-Dep ESM</span></div>
    </article>
  </div>
</section>`;

  const m3Works = String.raw`<section class="sec" id="works">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s02_idx">02 // SELECTED WORKS</span>
    <span class="sec-sub" data-i18n="s02_sub">65/35 ワイドギャラリー</span>
  </div>
  <div class="sec-title-row">
    <div>
      <h2 class="sec-title" data-i18n="s02_title">厳選作品アーカイブ</h2>
      <p class="sec-lead" style="margin-top:8px;" data-i18n="s02_lead">各作品カードをクリックすると、背景・課題、技術パイプライン、動画／デモ試遊を含む詳細ケーススタディを開きます。</p>
    </div>
    <a class="btn-arch sm" href="/projects" data-i18n="s02_all_page">独立ギャラリーを開く ↗</a>
  </div>
  <div class="filter-bar">
    <div class="filter-tabs" role="tablist">
      <button type="button" class="f-tab active" data-cat="all" data-i18n="cat_all">ALL</button>
      <button type="button" class="f-tab" data-cat="3d" data-i18n="cat_3d">3D・WEBGL</button>
      <button type="button" class="f-tab" data-cat="video" data-i18n="cat_video">VIDEO</button>
      <button type="button" class="f-tab" data-cat="ai" data-i18n="cat_ai">AI・MEDIA</button>
      <button type="button" class="f-tab" data-cat="web" data-i18n="cat_web">WEB</button>
    </div>
    <span class="mono" style="font-size:.75rem;color:var(--faint);" id="worksMatchCount">04 / 04</span>
  </div>
  <div class="work-list" id="worksList"></div>
  <script type="application/json" id="worksData">${jsonSafe(works)}</script>
</section>
<div class="modal-mask" id="projModal">
  <div class="modal">
    <div class="modal-bar">
      <span class="sec-idx" id="mdBarTitle">CASE STUDY</span>
      <button type="button" class="btn-arch sm" data-close-modal="1" data-i18n="close">閉じる [ESC]</button>
    </div>
    <div class="modal-body" id="mdBody"></div>
  </div>
</div>`;

  const m4Lab = String.raw`<section class="sec" id="lab">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s03_idx">03 // DIGITAL MEDIA LAB</span>
    <span class="sec-sub" data-i18n="s03_sub">リアルタイム 60FPS 実験室</span>
  </div>
  <div class="sec-title-row">
    <div>
      <h2 class="sec-title" data-i18n="s03_title">組み込みインタラクティブ・ラボ</h2>
      <p class="sec-lead" style="margin-top:8px;" data-i18n="s03_lead">3 種類の数理ビジュアルアルゴリズムをブラウザ上で直接操作できます。ドラッグで視点回転、スライダーで物理パラメータを調整。</p>
    </div>
    <a class="btn-arch sm" href="/playground" data-i18n="s03_full_page">/playground 単体画面 ↗</a>
  </div>
  ${renderLabBlock()}
</section>`;

  const marqueeItems = [
    ["01", "THREE.JS / WEBGL2"], ["02", "GLSL FRAGMENT SHADERS"], ["03", "COMFYUI / DIFFUSION"],
    ["04", "2K MULTI-VIEW AIGC"], ["05", "CLOUDFLARE WORKERS"], ["06", "D1 EDGE SQLITE"],
    ["07", "SWISS EDITORIAL GRID"], ["08", "AUDIO-REACTIVE MOTION"], ["09", "TYPESCRIPT ESM"], ["10", "GCS TOKYO CDN"]
  ];
  const marqueeDoubled = [...marqueeItems, ...marqueeItems].map(([n, t]) =>
    '<span class="marquee-item"><b>' + n + "</b>" + escapeHtml(t) + "</span>"
  ).join("");
  const sg = (settings.skill_groups && settings.skill_groups.length >= 4) ? settings.skill_groups : DEFAULT_SKILLS;
  const colTitles = ["sk_c1", "sk_c2", "sk_c3", "sk_c4"];
  const colDots = ["", "pink", "violet", ""];
  const matrixCols = sg.slice(0, 4).map((g, idx) =>
    '<div class="matrix-col"><h3><span class="m-dot ' + colDots[idx] + '"></span><span data-i18n="' + colTitles[idx] + '">' + escapeHtml(g.name || "") + "</span></h3>" +
    '<div class="matrix-list">' + (g.items || []).slice(0, 6).map((item) => '<div class="matrix-item">' + escapeHtml(item) + "</div>").join("") + "</div></div>"
  ).join("");

  const m5Skills = String.raw`<section class="sec" id="skills">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s04_idx">04 // TECHNICAL STACK</span>
    <span class="sec-sub" data-i18n="s04_sub">動的マーキー &amp; 4 列技術マトリクス</span>
  </div>
  <div class="sec-title-row">
    <h2 class="sec-title" data-i18n="s04_title">技術スタック構成</h2>
    <p class="sec-lead" data-i18n="s04_lead">リアルタイムグラフィックスからクラウドエッジ配信まで、制作を支える 4 つのコア領域。</p>
  </div>
  <div class="marquee"><div class="marquee-track">${marqueeDoubled}</div></div>
  <div class="matrix-grid">${matrixCols}</div>
</section>`;

  const tlHtml = (settings.timeline_items && settings.timeline_items.length ? settings.timeline_items : DEFAULT_TIMELINE).map((it) =>
    '<div class="tl-row"><div class="tl-year">' + escapeHtml(it.date || "") + "</div><div>" +
    (it.tag ? '<span class="tl-tag">' + escapeHtml(it.tag) + "</span>" : "") +
    '<div class="tl-title" data-bi-ja="' + escapeHtml(it.title || "") + '" data-bi-zh="' + escapeHtml(it.title_zh || it.title || "") + '">' + escapeHtml(it.title || "") + "</div>" +
    '<div class="tl-desc" data-bi-ja="' + escapeHtml(it.desc || "") + '" data-bi-zh="' + escapeHtml(it.desc_zh || it.desc || "") + '">' + escapeHtml(it.desc || "") + "</div></div></div>"
  ).join("");

  const m6Cv = String.raw`<section class="sec" id="cv">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s05_idx">05 // TIMELINE &amp; PORTFOLIO CV</span>
    <span class="sec-sub" data-i18n="s05_sub">研究経歴・A4 図録プレビュー</span>
  </div>
  <div class="sec-title-row">
    <h2 class="sec-title" data-i18n="s05_title">研究履歴書 &amp; A4 ポートフォリオ目録</h2>
    <p class="sec-lead" data-i18n="s05_lead">右側の A4 カタログカードをクリックすると、履歴書サマリーと作品索引の 2 タブ構成プレビューが開き、そのまま PDF 出力できます。</p>
  </div>
  <div class="cv-grid">
    <div class="tl-col"><div class="tl-arch">${tlHtml}</div></div>
    <div class="a4-col">
      <div class="a4-card" data-open-cv="1" role="button" tabindex="0">
        <span class="a4-crop tl"></span><span class="a4-crop tr"></span><span class="a4-crop bl"></span><span class="a4-crop br"></span>
        <div>
          <span class="tag cyan" data-i18n="a4_badge">A4 CATALOGUE // 210×297MM</span>
          <h3 class="a4-title" data-i18n="a4_title">研究履歴書 &amp; 厳選作品ポートフォリオ</h3>
          <p style="font-size:.84rem;color:var(--muted);margin:8px 0 0;" data-i18n="a4_sub">東京デジタルメディア研究提出用・オンライン閲覧および PDF エクスポート対応</p>
        </div>
        <div class="a4-lines">
          <span>01 // RESEARCH STATEMENT</span>
          <span>02 // ACADEMIC TIMELINE</span>
          <span>03 // ${String(works.length).padStart(2, "0")} SELECTED WORKS INDEX</span>
          <span>04 // GCS TOKYO PDF HOOK</span>
        </div>
        <div class="work-open-link" data-i18n="a4_open">A4 プレビュー / PDF 出力を開く →</div>
      </div>
    </div>
  </div>
</section>${renderCvModal(settings, works)}`;

  const allTags = [...new Set((posts || []).flatMap((p) => String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean)))];
  const clientPosts = (posts || []).map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    summary: p.summary,
    tags: p.tags,
    created_at: p.created_at,
    read: estimateReadTime(p.content),
    likes: likesMap[p.id] || 0,
    html: renderMarkdown(p.content).html,
  }));
  const tagChips = allTags.map((t) => '<button type="button" class="f-tab" data-note-tag="' + escapeHtml(t) + '">' + escapeHtml(t) + "</button>").join("");

  const m7Notes = String.raw`<section class="sec" id="notes">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s06_idx">06 // RESEARCH NOTES</span>
    <span class="sec-sub" data-i18n="s06_sub">D1 記事アーカイブ・リーダー</span>
  </div>
  <div class="sec-title-row">
    <div>
      <h2 class="sec-title" data-i18n="s06_title">研究手記・技術ノート</h2>
      <p class="sec-lead" style="margin-top:8px;" data-i18n="s06_lead">設計思想やシェーダー検証、エッジ実装の記録。クリックすると進捗バー付きのモーダルリーダーで閲覧できます。</p>
    </div>
    <a class="btn-arch sm" href="/blog" data-i18n="notes_standalone">独立記事ページを開く ↗</a>
  </div>
  <div class="notes-toolbar">
    <div class="filter-tabs">
      <button type="button" class="f-tab active" data-note-tag="" data-i18n="notes_all">すべて</button>
      ${tagChips}
    </div>
    <input class="input-arch" id="notesSearch" style="max-width:300px;" data-i18n-ph="notes_ph" placeholder="タイトル・概要・タグで絞り込み…" />
  </div>
  <div id="notesList"></div>
  <script type="application/json" id="homePostsData">${jsonSafe(clientPosts)}</script>
</section>
<div class="modal-mask" id="postModal">
  <div class="modal">
    <div class="modal-progress" id="pmProgress"></div>
    <div class="modal-bar">
      <span class="sec-idx" id="pmMeta">NOTE</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="like-btn" id="pmLikeBtn">♥ <span data-i18n="notes_like">いいね</span> <b id="pmLikeCount">0</b></button>
        <a class="btn-arch sm" id="pmSlugLink" href="/blog" data-i18n="notes_standalone">独立記事ページを開く ↗</a>
        <button type="button" class="btn-arch sm" data-close-modal="1" data-i18n="close">閉じる [ESC]</button>
      </div>
    </div>
    <div class="modal-body">
      <article class="prose" style="max-width:none;">
        <h1 id="pmTitle" style="margin-top:0;"></h1>
        <div id="pmBody"></div>
      </article>
    </div>
  </div>
</div>`;

  const gbItems = (messages || []).length
    ? messages.slice(0, 12).map((m) => {
      const site = safeUrl(m.website) ? '<div class="gb-site"><a href="' + escapeHtml(m.website) + '" target="_blank" rel="noopener">' + escapeHtml(m.website) + " ↗</a></div>" : "";
      return '<div class="gb-item"><div class="gb-head"><span class="gb-name">' + escapeHtml(m.nickname) + '</span><span class="gb-time">' + escapeHtml(String(m.created_at || "").replace("T", " ").slice(0, 16)) + '</span></div><div class="gb-msg">' + escapeHtml(m.message) + "</div>" + site + "</div>";
    }).join("")
    : '<div class="empty" data-i18n="gb_empty">まだメッセージはありません。最初のひとことをどうぞ。</div>';

  const socialLinks = [
    safeUrl(settings.github_url) ? '<a class="btn-arch sm" href="' + escapeHtml(settings.github_url) + '" target="_blank" rel="noopener">GitHub ↗</a>' : "",
    safeUrl(settings.bilibili_url) ? '<a class="btn-arch sm" href="' + escapeHtml(settings.bilibili_url) + '" target="_blank" rel="noopener">Bilibili ↗</a>' : "",
    '<a class="btn-arch sm" href="/about" data-i18n="nav_about">プロフィール ↗</a>',
  ].filter(Boolean).join("");

  const cdnStatus = safeUrl(settings.media_cdn_base)
    ? '<a class="c-cyan mono" style="font-size:.78rem;word-break:break-all;" href="' + escapeHtml(settings.media_cdn_base) + '" target="_blank" rel="noopener">' + escapeHtml(settings.media_cdn_base) + " ↗</a>"
    : '<span class="mount-desc" data-i18n="mount_cdn_unset">2K 画像・高ビットレート MP4・PDF 配信用外部バケット予約領域（/admin で設定可）。Worker 3MB 制限を保護。</span>';

  const m8GbContact = String.raw`<section class="sec" id="guestbook">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s07_idx">07 // GUESTBOOK &amp; ACADEMIC CONTACT</span>
    <span class="sec-sub" data-i18n="s07_sub">芳名録・研究室連絡窓口</span>
  </div>
  <div class="sec-title-row">
    <h2 class="sec-title" data-i18n="s07_title">芳名録 &amp; 研究室・教授向けコンタクト</h2>
    <p class="sec-lead" data-i18n="s07_lead">展示への感想や技術的なコメントをお寄せください。右側からは連絡先メールアドレスのワンクリックコピーが可能です。</p>
  </div>
  <div class="gb-contact-grid">
    <div class="gb-col">
      <h3 class="mono" style="margin:0 0 12px;font-size:.86rem;letter-spacing:.08em;color:var(--cyan);" data-i18n="gb_title">芳名録にメッセージを残す</h3>
      <form class="gb-form" id="gbForm">
        <input class="input-arch" id="gbNick" data-i18n-ph="gb_nick_ph" placeholder="お名前 / ご所属 *" maxlength="24" required />
        <textarea class="input-arch" id="gbMsg" data-i18n-ph="gb_msg_ph" placeholder="ご感想・コメント（2〜500 文字）*" maxlength="500" style="min-height:96px;resize:vertical;" required></textarea>
        <input class="input-arch" id="gbWeb" data-i18n-ph="gb_web_ph" placeholder="Web サイト / ORCID / GitHub（任意）" maxlength="120" />
        <div><button class="btn-arch primary" type="submit" data-i18n="gb_submit">メッセージを送信 →</button></div>
      </form>
      <div class="gb-list" id="gbList">${gbItems}</div>
    </div>
    <div class="contact-col" id="contact">
      <div class="contact-box">
        <div class="sec-idx" data-i18n="ct_kicker">ACADEMIC &amp; COLLABORATION INQUIRY</div>
        <h3 style="margin:10px 0 8px;font-size:1.2rem;" data-i18n="ct_title">教授・共同研究・制作のご連絡</h3>
        <p style="margin:0;color:var(--muted);font-size:.88rem;" data-i18n="ct_desc">研究室訪問、研究計画書・ポートフォリオ PDF のご請求、インタラクティブ展示・共同制作のご相談は以下の窓口よりご連絡ください。</p>
        <div class="email-bar">
          <span class="mono" style="font-size:.86rem;font-weight:700;">${escapeHtml(emailDisplay)}</span>
          <button type="button" class="btn-arch primary sm" id="copyEmailBtn" data-email="${escapeHtml(emailDisplay)}" data-i18n="ct_copy">メールをコピー</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">${socialLinks}</div>
      </div>

      <div class="mount-slot" data-mount="media-cdn">
        <div class="mount-head"><span data-i18n="mount_cdn_t">SLOT A // 外部メディア CDN マウント（GCS / R2）</span><span>CDN HOOK</span></div>
        ${cdnStatus}
      </div>

      <div class="mount-slot" id="live2dMount" data-mount="live2d-3d-stage">
        <div class="mount-head"><span data-i18n="mount_l2d_t">SLOT B // LIVE2D / 3D 修了証書ステージ（遅延ロード枠）</span><span>STANDBY</span></div>
        <div class="mount-desc" data-i18n="mount_l2d_desc">将来の Live2D Cubism モデルおよび 3D .glb 証明書の遅延マウント用コンテナ（初期 60fps 予算に影響なし）。</div>
      </div>
    </div>
  </div>
</section>`;

  const body = m1Hero + m2Pillars + m3Works + m4Lab + m5Skills + m6Cv + m7Notes + m8GbContact;
  const scripts = "<script>" + HERO_CANVAS_JS + "</script>" +
    "<script>" + PROJ_MODAL_JS + "</script>" +
    "<script>" + PLAYGROUND_JS + "</script>" +
    "<script>" + CV_MODAL_JS + "</script>" +
    "<script>" + NOTES_MODAL_JS + "</script>" +
    "<script>" + GUESTBOOK_JS + "</script>";

  return layout("TOKYO EXHIBITION", settings, body, "home", {
    cmdk: cmdPanel(settings, posts, works, true),
    extraScript: scripts,
  });
}

// ---------- Standalone Sub-Pages (Unified Swiss Tokyo Design Language) ----------
function renderProjects(settings, d1Projects) {
  const works = resolveShowcaseProjects(d1Projects);
  const body = String.raw`<section class="sec">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s02_idx">02 // SELECTED WORKS</span>
    <span class="sec-sub" data-i18n="s02_sub">65/35 ワイドギャラリー</span>
  </div>
  <div class="sec-title-row">
    <h1 class="sec-title" data-i18n="s02_title">厳選作品アーカイブ</h1>
    <p class="sec-lead" data-i18n="s02_lead">各作品カードをクリックすると、背景・課題、技術パイプライン、動画／デモ試遊を含む詳細ケーススタディを開きます。</p>
  </div>
  <div class="filter-bar">
    <div class="filter-tabs">
      <button type="button" class="f-tab active" data-cat="all" data-i18n="cat_all">ALL</button>
      <button type="button" class="f-tab" data-cat="3d" data-i18n="cat_3d">3D・WEBGL</button>
      <button type="button" class="f-tab" data-cat="video" data-i18n="cat_video">VIDEO</button>
      <button type="button" class="f-tab" data-cat="ai" data-i18n="cat_ai">AI・MEDIA</button>
      <button type="button" class="f-tab" data-cat="web" data-i18n="cat_web">WEB</button>
    </div>
    <div style="display:flex;gap:12px;align-items:center;flex:1;justify-content:flex-end;">
      <input class="input-arch" id="projSearch" style="max-width:290px;" placeholder="Filter works / 検索…" />
      <span class="mono" style="font-size:.75rem;color:var(--faint);" id="worksMatchCount">04 / 04</span>
    </div>
  </div>
  <div class="work-list" id="worksList"></div>
  <script type="application/json" id="worksData">${jsonSafe(works)}</script>
</section>
<div class="modal-mask" id="projModal">
  <div class="modal">
    <div class="modal-bar">
      <span class="sec-idx" id="mdBarTitle">CASE STUDY</span>
      <button type="button" class="btn-arch sm" data-close-modal="1" data-i18n="close">閉じる [ESC]</button>
    </div>
    <div class="modal-body" id="mdBody"></div>
  </div>
</div>`;
  return layout("制作実績", settings, body, "projects", {
    cmdk: cmdPanel(settings, [], works, false),
    extraScript: "<script>" + PROJ_MODAL_JS + "</script>",
  });
}

function renderPlayground(settings) {
  const body = String.raw`<section class="sec">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s03_idx">03 // DIGITAL MEDIA LAB</span>
    <span class="sec-sub" data-i18n="s03_sub">リアルタイム 60FPS 実験室</span>
  </div>
  <div class="sec-title-row">
    <h1 class="sec-title" data-i18n="s03_title">組み込みインタラクティブ・ラボ</h1>
    <p class="sec-lead" data-i18n="s03_lead">3 種類の数理ビジュアルアルゴリズムをブラウザ上で直接操作できます。ドラッグで視点回転、スライダーで物理パラメータを調整。</p>
  </div>
  ${renderLabBlock()}
</section>`;
  return layout("ラボ", settings, body, "playground", {
    cmdk: cmdPanel(settings, [], [], false),
    extraScript: "<script>" + PLAYGROUND_JS + "</script>",
  });
}

function renderBlog(settings, posts) {
  const tags = [...new Set((posts || []).flatMap((p) => String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean)))];
  const clientPosts = (posts || []).map((p) => ({
    id: p.id, title: p.title, slug: p.slug, summary: p.summary, tags: p.tags,
    created_at: p.created_at, read: estimateReadTime(p.content),
  }));
  const tagBtns = tags.map((t) => '<button type="button" class="f-tab" data-tag="' + escapeHtml(t) + '">' + escapeHtml(t) + "</button>").join("");
  const body = String.raw`<section class="sec">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s06_idx">06 // RESEARCH NOTES</span>
    <span class="sec-sub" data-i18n="s06_sub">D1 記事アーカイブ</span>
  </div>
  <div class="sec-title-row">
    <h1 class="sec-title" data-i18n="s06_title">研究手記・技術ノート</h1>
    <p class="sec-lead" data-i18n="s06_lead">設計思想やシェーダー検証、エッジ実装の記録。</p>
  </div>
  <div class="notes-toolbar">
    <div class="filter-tabs" id="tagBar">
      <button type="button" class="f-tab active" data-tag="" data-i18n="notes_all">すべて</button>
      ${tagBtns}
    </div>
    <input class="input-arch" id="searchInput" style="max-width:300px;" data-i18n-ph="notes_ph" placeholder="タイトル・概要・タグで絞り込み…" />
  </div>
  <div id="postList"></div>
  <script type="application/json" id="postsData">${jsonSafe(clientPosts)}</script>
</section>
<script>
(function(){
  var ALL=JSON.parse(document.getElementById('postsData').textContent||'[]');
  var TAG='';
  var inp=document.getElementById('searchInput');
  var out=document.getElementById('postList');
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  function render(){
    var q=(inp?inp.value:'').toLowerCase().trim();
    var list=ALL.filter(function(p){
      var ok=!TAG||String(p.tags||'').split(',').map(function(x){return x.trim();}).indexOf(TAG)>=0;
      var hay=(p.title+' '+p.summary+' '+p.tags).toLowerCase();
      return ok&&(!q||hay.indexOf(q)>=0);
    });
    out.innerHTML=list.map(function(p){
      return '<a class="note-row" href="/blog/'+encodeURIComponent(p.slug)+'">'
        +'<div class="note-date">'+esc(String(p.created_at||'').slice(0,10))+'<br/>'+p.read+' MIN</div>'
        +'<div><h3 class="note-title">'+esc(p.title)+'</h3><p class="note-sum">'+esc(p.summary)+'</p></div>'
        +'<div class="note-act">READ →</div></a>';
    }).join('')||'<div class="empty" style="margin:24px;">No notes matched.</div>';
  }
  document.getElementById('tagBar').addEventListener('click',function(e){
    var b=e.target.closest('[data-tag]');if(!b)return;
    TAG=b.getAttribute('data-tag')||'';
    document.querySelectorAll('#tagBar .f-tab').forEach(function(x){x.classList.remove('active');});
    b.classList.add('active');render();
  });
  if(inp)inp.addEventListener('input',render);
  render();
})();
</script>`;
  return layout("研究手記", settings, body, "blog", { cmdk: cmdPanel(settings, posts, [], false) });
}

function renderBlogDetail(settings, post, likeCount, prevPost, nextPost) {
  const rendered = renderMarkdown(post.content);
  const read = estimateReadTime(post.content);
  const pn = '<div class="prevnext">' +
    (prevPost ? '<a class="pn" href="/blog/' + encodeURIComponent(prevPost.slug) + '"><div class="l">← PREV</div><div class="t">' + escapeHtml(prevPost.title) + "</div></a>" : "<div></div>") +
    (nextPost ? '<a class="pn" href="/blog/' + encodeURIComponent(nextPost.slug) + '"><div class="l">NEXT →</div><div class="t">' + escapeHtml(nextPost.title) + "</div></a>" : "<div></div>") +
    "</div>";
  const body = String.raw`<section class="sec">
  <div class="sec-head">
    <a class="sec-idx" href="/blog">← BACK TO RESEARCH NOTES</a>
    <span class="sec-sub">${escapeHtml((post.created_at || "").slice(0, 10))} · ${read} MIN READ</span>
  </div>
  <div class="article-layout">
    <article class="prose">
      <div class="tags" style="margin-bottom:12px;">${post.tags ? String(post.tags).split(",").map((t) => '<span class="tag cyan">' + escapeHtml(t.trim()) + "</span>").join("") : ""}</div>
      <h1 style="margin:0 0 12px;font-size:clamp(1.7rem,3.4vw,2.5rem);line-height:1.2;">${escapeHtml(post.title)}</h1>
      ${post.summary ? '<p style="color:var(--muted);font-size:1.04rem;border-left:2px solid var(--cyan);padding-left:14px;">' + escapeHtml(post.summary) + "</p>" : ""}
      <div id="postBody">${rendered.html}</div>
      <div class="like-row">
        <button class="like-btn" id="likeBtn" type="button" data-id="${post.id}">♥ <span data-i18n="notes_like">いいね</span> <b id="likeCount">${likeCount}</b></button>
      </div>
      ${pn}
    </article>
    ${tocHtml(rendered.toc)}
  </div>
</section>
<script>
(function(){
  var btn=document.getElementById('likeBtn');if(!btn)return;
  var liked=false;try{liked=localStorage.getItem('liked-post-${post.id}')==='1';}catch(e){}
  if(liked)btn.classList.add('liked');
  btn.addEventListener('click',function(){
    if(liked){window.__toast(window.__t('toast_liked'));return;}
    fetch('/api/posts/${post.id}/like',{method:'POST'}).then(function(r){return r.json();}).then(function(d){
      if(d.ok){liked=true;try{localStorage.setItem('liked-post-${post.id}','1');}catch(e){}
        btn.classList.add('liked');document.getElementById('likeCount').textContent=d.count;window.__toast(window.__t('toast_like_ok'));
      }else{window.__toast(d.error||'Error',true);}
    }).catch(function(){window.__toast('Network error',true);});
  });
})();
</script>`;
  return layout(post.title, settings, body, "blog", { progress: true, cmdk: cmdPanel(settings, [post], [], false) });
}

function renderAbout(settings, d1Projects) {
  const works = resolveShowcaseProjects(d1Projects);
  const tl = (settings.timeline_items || DEFAULT_TIMELINE).map((it) =>
    '<div class="tl-row"><div class="tl-year">' + escapeHtml(it.date || "") + '</div><div>' +
    (it.tag ? '<span class="tl-tag">' + escapeHtml(it.tag) + "</span>" : "") +
    '<div class="tl-title" data-bi-ja="' + escapeHtml(it.title || "") + '" data-bi-zh="' + escapeHtml(it.title_zh || it.title || "") + '">' + escapeHtml(it.title || "") + "</div>" +
    '<div class="tl-desc" data-bi-ja="' + escapeHtml(it.desc || "") + '" data-bi-zh="' + escapeHtml(it.desc_zh || it.desc || "") + '">' + escapeHtml(it.desc || "") + "</div></div></div>"
  ).join("");
  const tools = (settings.toolkit_items || DEFAULT_TOOLKIT).map((it) =>
    '<a class="tool-card" href="' + escapeHtml(safeUrl(it.url) || "#") + '" target="_blank" rel="noopener"><div class="tool-ic">' + escapeHtml(it.icon || "IO") + '</div><div><h4>' + escapeHtml(it.name || "") + '</h4><p>' + escapeHtml(it.desc || "") + "</p></div></a>"
  ).join("");
  const body = String.raw`<section class="sec">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s05_idx">05 // TIMELINE &amp; PORTFOLIO CV</span>
    <span class="sec-sub">${escapeHtml(settings.location || "TOKYO // JST+9")}</span>
  </div>
  <div class="sec-title-row">
    <div>
      <h1 class="sec-title">${escapeHtml(settings.role || "Digital Media Researcher & Creative Technologist")}</h1>
      <p class="sec-lead" style="margin-top:8px;">${escapeHtml(settings.bio)}</p>
      ${settings.bio_long ? '<p class="sec-lead" style="margin-top:8px;">' + escapeHtml(settings.bio_long) + "</p>" : ""}
    </div>
    <button type="button" class="btn-arch primary" data-open-cv="1" data-i18n="a4_open">A4 プレビュー / PDF 出力を開く →</button>
  </div>
  <div class="cv-grid">
    <div class="tl-col"><div class="tl-arch">${tl}</div></div>
    <div class="a4-col">
      <div class="a4-card" data-open-cv="1" role="button" tabindex="0">
        <span class="a4-crop tl"></span><span class="a4-crop tr"></span><span class="a4-crop bl"></span><span class="a4-crop br"></span>
        <div><span class="tag cyan" data-i18n="a4_badge">A4 CATALOGUE // 210×297MM</span><h3 class="a4-title" data-i18n="a4_title">研究履歴書 &amp; 厳選作品ポートフォリオ</h3></div>
        <div class="a4-lines"><span>01 // RESEARCH CV</span><span>02 // ${String(works.length).padStart(2, "0")} WORKS INDEX</span></div>
        <div class="work-open-link" data-i18n="a4_open">A4 プレビュー / PDF 出力を開く →</div>
      </div>
    </div>
  </div>
</section>
<section class="sec">
  <div class="sec-head"><span class="sec-idx">TOOLKIT &amp; ENVIRONMENT</span><span class="sec-sub">DAILY STACK</span></div>
  <div class="tool-grid">${tools}</div>
</section>${renderCvModal(settings, works)}`;
  return layout("プロフィール", settings, body, "about", {
    cmdk: cmdPanel(settings, [], works, false),
    extraScript: "<script>" + CV_MODAL_JS + "</script>",
  });
}

function renderGuestbook(settings, messages) {
  const list = (messages || []).map((m) => {
    const site = safeUrl(m.website) ? '<div class="gb-site"><a href="' + escapeHtml(m.website) + '" target="_blank" rel="noopener">' + escapeHtml(m.website) + " ↗</a></div>" : "";
    return '<div class="gb-item"><div class="gb-head"><span class="gb-name">' + escapeHtml(m.nickname) + '</span><span class="gb-time">' + escapeHtml(String(m.created_at || "").replace("T", " ").slice(0, 16)) + '</span></div><div class="gb-msg">' + escapeHtml(m.message) + "</div>" + site + "</div>";
  }).join("");
  const emailDisplay = settings.email || "contact@elysia1111.cv";
  const body = String.raw`<section class="sec">
  <div class="sec-head">
    <span class="sec-idx" data-i18n="s07_idx">07 // GUESTBOOK &amp; CONTACT</span>
    <span class="sec-sub" data-i18n="s07_sub">芳名録・連絡窓口</span>
  </div>
  <div class="sec-title-row">
    <h1 class="sec-title" data-i18n="s07_title">芳名録 &amp; 研究室・教授向けコンタクト</h1>
    <p class="sec-lead" data-i18n="s07_lead">展示への感想や技術的なコメントをお寄せください。</p>
  </div>
  <div class="gb-contact-grid">
    <div class="gb-col">
      <form class="gb-form" id="gbForm">
        <input class="input-arch" id="gbNick" data-i18n-ph="gb_nick_ph" placeholder="お名前 / ご所属 *" maxlength="24" required />
        <textarea class="input-arch" id="gbMsg" data-i18n-ph="gb_msg_ph" placeholder="ご感想・コメント（2〜500 文字）*" maxlength="500" style="min-height:105px;resize:vertical;" required></textarea>
        <input class="input-arch" id="gbWeb" data-i18n-ph="gb_web_ph" placeholder="Web サイト / ORCID / GitHub（任意）" maxlength="120" />
        <div><button class="btn-arch primary" type="submit" data-i18n="gb_submit">メッセージを送信 →</button></div>
      </form>
      <div class="gb-list" id="gbList">${list || '<div class="empty" data-i18n="gb_empty">まだメッセージはありません。</div>'}</div>
    </div>
    <div class="contact-col">
      <div class="contact-box">
        <div class="sec-idx" data-i18n="ct_kicker">ACADEMIC &amp; COLLABORATION INQUIRY</div>
        <h3 style="margin:10px 0 8px;" data-i18n="ct_title">教授・共同研究・制作のご連絡</h3>
        <div class="email-bar">
          <span class="mono" style="font-size:.86rem;font-weight:700;">${escapeHtml(emailDisplay)}</span>
          <button type="button" class="btn-arch primary sm" id="copyEmailBtn" data-email="${escapeHtml(emailDisplay)}" data-i18n="ct_copy">メールをコピー</button>
        </div>
      </div>
    </div>
  </div>
</section>`;
  return layout("芳名録", settings, body, "guestbook", {
    cmdk: cmdPanel(settings, [], [], false),
    extraScript: "<script>" + GUESTBOOK_JS + "</script>",
  });
}

// ---------- /admin CMS Console (Zero alert/confirm/prompt, Full API Parity) ----------
function renderAdmin(settings) {
  return String.raw`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<link rel="icon" href="/favicon.ico" type="image/svg+xml" />
<title>ADMIN // ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>${STYLE}</style>
</head>
<body>
<header class="site-header">
  <div class="nav">
    <a class="brand-box" href="/">
      <span class="brand">${escapeHtml(settings.site_name)}</span>
      <span class="brand-sub">ADMIN CONSOLE</span>
    </a>
    <div class="nav-controls">
      <a class="ctrl-btn" href="/">← SITE</a>
      <div class="seg"><button type="button" class="seg-btn on" id="langJa">JP</button><button type="button" class="seg-btn" id="langZh">中文</button></div>
      <button type="button" class="ctrl-btn" id="themeToggle">◐ DARK</button>
      <button type="button" class="ctrl-btn hidden" id="logoutBtn" onclick="logout()">LOGOUT</button>
    </div>
  </div>
</header>
<main class="shell">
  <div id="loginBox" style="max-width:460px;margin:70px auto;border:1px solid var(--line-hi);background:var(--surface);padding:28px;">
    <div class="sec-idx" style="margin-bottom:8px;">AUTHENTICATION REQUIRED</div>
    <h1 style="margin:0 0 14px;font-size:1.5rem;">ADMIN LOGIN</h1>
    <label class="fl">PASSWORD (env.ADMIN_PASSWORD)</label>
    <input class="input-arch" id="pwdInput" type="password" placeholder="Enter ADMIN_PASSWORD" onkeydown="if(event.key==='Enter')login()" />
    <div style="margin-top:14px;"><button type="button" class="btn-arch primary" onclick="login()">LOGIN →</button></div>
    <p id="loginMsg" class="mono" style="color:var(--danger);font-size:.8rem;margin:10px 0 0;"></p>
  </div>

  <div id="appBox" class="hidden">
    <div class="adm-tabs">
      <button type="button" class="btn-arch primary sm" data-adm-tab="posts" onclick="showTab('posts')">POSTS / 記事</button>
      <button type="button" class="btn-arch sm" data-adm-tab="projects" onclick="showTab('projects')">WORKS / 作品</button>
      <button type="button" class="btn-arch sm" data-adm-tab="guestbook" onclick="showTab('guestbook')">GUESTBOOK / 芳名録</button>
      <button type="button" class="btn-arch sm" data-adm-tab="profile" onclick="showTab('profile')">PROFILE / 履歴</button>
      <button type="button" class="btn-arch sm" data-adm-tab="settings" onclick="showTab('settings')">SETTINGS / 設定</button>
    </div>

    <section id="tab-posts">
      <div class="adm-panel">
        <h3 id="postFormTitle" class="mono" style="margin-top:0;">NEW POST</h3>
        <input type="hidden" id="postId" />
        <div class="adm-row">
          <div><label class="fl">Title</label><input class="input-arch" id="postTitle" /></div>
          <div><label class="fl">Slug (auto if blank)</label><input class="input-arch" id="postSlug" /></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">Tags (comma separated)</label><input class="input-arch" id="postTags" /></div>
          <div><label class="fl">Status</label><select class="input-arch" id="postPub"><option value="1">Published</option><option value="0">Draft</option></select></div>
        </div>
        <label class="fl">Summary</label><input class="input-arch" id="postSummary" />
        <label class="fl">Content (Markdown)</label><textarea class="input-arch code-ed" id="postContent" oninput="renderPreview()"></textarea>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button type="button" class="btn-arch primary sm" onclick="savePost()">SAVE POST</button>
          <button type="button" class="btn-arch sm" onclick="resetPostForm()">RESET</button>
          <button type="button" class="btn-arch sm" onclick="togglePreview()">TOGGLE PREVIEW</button>
        </div>
        <div id="previewBox" class="hidden" style="margin-top:14px;border:1px solid var(--line);padding:16px;background:var(--surface);">
          <div class="mono" style="font-size:.7rem;color:var(--cyan);margin-bottom:8px;">PREVIEW</div>
          <div id="previewContent" class="prose"></div>
        </div>
      </div>
      <div class="adm-panel"><h3 class="mono" style="margin-top:0;">ALL POSTS</h3><div id="postList"></div></div>
    </section>

    <section id="tab-projects" class="hidden">
      <div class="adm-panel">
        <h3 id="projFormTitle" class="mono" style="margin-top:0;">NEW WORK</h3>
        <input type="hidden" id="projId" />
        <div class="adm-row">
          <div><label class="fl">Project Title</label><input class="input-arch" id="projTitle" /></div>
          <div><label class="fl">Tech Stack (e.g. 3D, WebGL, VIDEO, AIGC)</label><input class="input-arch" id="projTech" /></div>
        </div>
        <label class="fl">Description</label><input class="input-arch" id="projDesc" />
        <label class="fl">Demo / Video URL (Bilibili BV, .mp4/GCS link, or /playground)</label><input class="input-arch" id="projDemo" placeholder="https://... or BV1..." />
        <div class="adm-row">
          <div><label class="fl">Repo URL</label><input class="input-arch" id="projRepo" /></div>
          <div><label class="fl">Cover URL (auto procedural SVG if blank)</label><input class="input-arch" id="projCover" /></div>
        </div>
        <label class="fl">Sort Order</label><input class="input-arch" id="projOrder" type="number" value="0" />
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button type="button" class="btn-arch primary sm" onclick="saveProject()">SAVE WORK</button>
          <button type="button" class="btn-arch sm" onclick="resetProjForm()">RESET</button>
        </div>
      </div>
      <div class="adm-panel"><h3 class="mono" style="margin-top:0;">ALL WORKS</h3><div id="projList"></div></div>
    </section>

    <section id="tab-guestbook" class="hidden">
      <div class="adm-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 class="mono" style="margin:0;">GUESTBOOK MODERATION</h3>
          <button type="button" class="btn-arch sm" onclick="loadGuestbook()">REFRESH</button>
        </div>
        <div id="gbAdminList"></div>
      </div>
    </section>

    <section id="tab-profile" class="hidden">
      <div class="adm-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h3 class="mono" style="margin:0;">PROFILE &amp; TIMELINE</h3>
          <button type="button" class="btn-arch sm" onclick="loadProfile()">RELOAD</button>
        </div>
        <label class="fl">Status Text</label><input class="input-arch" id="pfStatus" />
        <label class="fl">Extended Bio</label><textarea class="input-arch" id="pfBioLong" style="min-height:70px;"></textarea>
        <label class="fl">Quotes (one per line)</label><textarea class="input-arch" id="pfQuotes" style="min-height:80px;"></textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;"><span class="mono" style="font-size:.8rem;">NOW ITEMS</span><button type="button" class="btn-arch sm" onclick="addRow('nowWrap',rowNow)">+ ADD</button></div>
        <div id="nowWrap" style="margin-top:8px;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;"><span class="mono" style="font-size:.8rem;">SKILL GROUPS</span><button type="button" class="btn-arch sm" onclick="addRow('skillWrap',rowSkill)">+ ADD</button></div>
        <div id="skillWrap" style="margin-top:8px;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;"><span class="mono" style="font-size:.8rem;">TIMELINE ITEMS</span><button type="button" class="btn-arch sm" onclick="addRow('tlWrap',rowTl)">+ ADD</button></div>
        <div id="tlWrap" style="margin-top:8px;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;"><span class="mono" style="font-size:.8rem;">TOOLKIT ITEMS</span><button type="button" class="btn-arch sm" onclick="addRow('toolWrap',rowTool)">+ ADD</button></div>
        <div id="toolWrap" style="margin-top:8px;"></div>
        <div style="margin-top:16px;"><button type="button" class="btn-arch primary" onclick="saveProfile()">SAVE PROFILE</button></div>
      </div>
    </section>

    <section id="tab-settings" class="hidden">
      <div class="adm-panel">
        <h3 class="mono" style="margin-top:0;">SITE SETTINGS &amp; EXTERNAL GCS HOOKS</h3>
        <div class="adm-row">
          <div><label class="fl">Site Name</label><input class="input-arch" id="setSiteName" /></div>
          <div><label class="fl">Headline</label><input class="input-arch" id="setHeadline" /></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">Role / Title</label><input class="input-arch" id="setRole" /></div>
          <div><label class="fl">Location</label><input class="input-arch" id="setLocation" /></div>
        </div>
        <label class="fl">Bio</label><textarea class="input-arch" id="setBio" style="min-height:80px;"></textarea>
        <label class="fl">Skills Summary</label><input class="input-arch" id="setSkills" />
        <div class="adm-row">
          <div><label class="fl">Avatar URL</label><input class="input-arch" id="setAvatar" /></div>
          <div><label class="fl">GitHub URL</label><input class="input-arch" id="setGithub" /></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">Bilibili URL</label><input class="input-arch" id="setBili" /></div>
          <div><label class="fl">Contact Email</label><input class="input-arch" id="setEmail" /></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">Portfolio PDF URL (GCS Tokyo)</label><input class="input-arch" id="setPdfUrl" placeholder="https://storage.googleapis.com/..." /></div>
          <div><label class="fl">External Media CDN Base URL</label><input class="input-arch" id="setCdnBase" placeholder="https://storage.googleapis.com/..." /></div>
        </div>
        <div style="margin-top:16px;"><button type="button" class="btn-arch primary" onclick="saveSettings()">SAVE SETTINGS</button></div>
      </div>
    </section>
  </div>
</main>

<div class="modal-mask" id="adminConfirmModal">
  <div class="modal" style="max-width:420px;">
    <div class="modal-bar"><span class="sec-idx">CONFIRM ACTION</span></div>
    <div class="modal-body">
      <p id="admConfirmText" style="margin:0 0 18px;"></p>
      <div style="display:flex;gap:10px;justify-content:flex-end;">
        <button type="button" class="btn-arch sm" id="admConfirmNo">CANCEL</button>
        <button type="button" class="btn-arch danger sm" id="admConfirmYes">DELETE</button>
      </div>
    </div>
  </div>
</div>

<div class="toast" id="toast"></div>
<script>${GLOBAL_JS}</script>
<script>
var postsCache=[],projectsCache=[],profile={now_items:[],skill_groups:[],timeline_items:[],toolkit_items:[]};
function adminAsk(msg){
  return new Promise(function(resolve){
    var m=document.getElementById('adminConfirmModal');
    document.getElementById('admConfirmText').textContent=msg;
    m.classList.add('open');
    var y=document.getElementById('admConfirmYes'),n=document.getElementById('admConfirmNo');
    function done(v){m.classList.remove('open');y.onclick=null;n.onclick=null;resolve(v);}
    y.onclick=function(){done(true);};
    n.onclick=function(){done(false);};
  });
}
async function apiReq(url,opts){
  opts=opts||{};
  opts.headers=Object.assign({'Content-Type':'application/json'},opts.headers||{});
  var res=await fetch(url,opts);
  var d=await res.json().catch(function(){return{};});
  if(!res.ok)throw new Error(d.error||'Request failed');
  return d;
}
async function init(){try{var me=await apiReq('/api/auth/me');if(me.authenticated)showApp();}catch(e){}}
async function login(){
  try{
    await apiReq('/api/auth/login',{method:'POST',body:JSON.stringify({password:document.getElementById('pwdInput').value})});
    showApp();
  }catch(e){document.getElementById('loginMsg').textContent=e.message;}
}
async function logout(){await apiReq('/api/auth/logout',{method:'POST'});location.reload();}
async function showApp(){
  document.getElementById('loginBox').classList.add('hidden');
  document.getElementById('appBox').classList.remove('hidden');
  document.getElementById('logoutBtn').classList.remove('hidden');
  await Promise.all([loadPosts(),loadProjects(),loadGuestbook(),loadSettings(),loadProfile()]);
}
function showTab(n){
  ['posts','projects','guestbook','profile','settings'].forEach(function(t){
    document.getElementById('tab-'+t).classList.toggle('hidden',t!==n);
  });
  document.querySelectorAll('[data-adm-tab]').forEach(function(b){
    b.classList.toggle('primary',b.getAttribute('data-adm-tab')===n);
  });
}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function mdPreview(md){
  var t=String(md||'').replace(/\r\n/g,'\n');var bs=[];
  t=t.replace(/\x60\x60\x60([a-zA-Z0-9_-]*)\n([\s\S]*?)\x60\x60\x60/g,function(_,l,c){bs.push('<pre class="code-block">'+esc(c.trimEnd())+'</pre>');return '@@C'+(bs.length-1)+'@@';});
  var inl=function(s){return esc(s).replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');};
  var o=[];
  t.split('\n').forEach(function(line){
    if(/^@@C\d+@@$/.test(line.trim())){o.push(line.trim());return;}
    var h=line.match(/^(#{1,3})\s+(.*)$/);if(h){o.push('<h'+h[1].length+'>'+inl(h[2])+'</h'+h[1].length+'>');return;}
    if(/^>\s?/.test(line)){o.push('<blockquote>'+inl(line.replace(/^>\s?/,''))+'</blockquote>');return;}
    if(/^[-*]\s+/.test(line)){o.push('<li>'+inl(line.replace(/^[-*]\s+/,''))+'</li>');return;}
    if(line.trim())o.push('<p>'+inl(line)+'</p>');
  });
  return o.join('\n').replace(/@@C(\d+)@@/g,function(_,i){return bs[Number(i)]||'';});
}
function togglePreview(){document.getElementById('previewBox').classList.toggle('hidden');}
function renderPreview(){document.getElementById('previewContent').innerHTML=mdPreview(document.getElementById('postContent').value);}
async function loadPosts(){
  var d=await apiReq('/api/posts?all=1');postsCache=d.posts||[];
  document.getElementById('postList').innerHTML=postsCache.map(function(p){
    return '<div class="adm-item"><div><strong>'+esc(p.title)+'</strong> <span class="tag">'+(p.published?'LIVE':'DRAFT')+'</span><div class="mono" style="font-size:.74rem;color:var(--faint);">/'+esc(p.slug)+'</div></div><div style="display:flex;gap:8px;"><button type="button" class="btn-arch sm" onclick="editPost('+p.id+')">EDIT</button><button type="button" class="btn-arch danger sm" onclick="deletePost('+p.id+')">DEL</button></div></div>';
  }).join('')||'<div class="empty">No posts yet</div>';
}
function editPost(id){
  var p=postsCache.find(function(x){return x.id===id;});if(!p)return;
  document.getElementById('postFormTitle').textContent='EDIT POST #'+id;
  var m={postId:p.id,postTitle:p.title,postSlug:p.slug,postTags:p.tags,postSummary:p.summary,postContent:p.content};
  Object.keys(m).forEach(function(k){document.getElementById(k).value=m[k];});
  document.getElementById('postPub').value=String(p.published);renderPreview();window.scrollTo({top:0,behavior:'smooth'});
}
function resetPostForm(){
  document.getElementById('postFormTitle').textContent='NEW POST';
  ['postId','postTitle','postSlug','postTags','postSummary','postContent'].forEach(function(id){document.getElementById(id).value='';});
  document.getElementById('postPub').value='1';document.getElementById('previewContent').innerHTML='';
}
async function savePost(){
  var id=document.getElementById('postId').value;
  var p={title:document.getElementById('postTitle').value,slug:document.getElementById('postSlug').value,tags:document.getElementById('postTags').value,published:Number(document.getElementById('postPub').value),summary:document.getElementById('postSummary').value,content:document.getElementById('postContent').value};
  try{
    await apiReq(id?'/api/posts/'+id:'/api/posts',{method:id?'PUT':'POST',body:JSON.stringify(p)});
    resetPostForm();await loadPosts();window.__toast('Post saved');
  }catch(e){window.__toast(e.message,true);}
}
async function deletePost(id){if(!(await adminAsk('Delete post #'+id+'?')))return;await apiReq('/api/posts/'+id,{method:'DELETE'});await loadPosts();window.__toast('Post deleted');}
async function loadProjects(){
  var d=await apiReq('/api/projects');projectsCache=d.projects||[];
  document.getElementById('projList').innerHTML=projectsCache.map(function(p){
    return '<div class="adm-item"><div><strong>'+esc(p.title)+'</strong><div class="mono" style="font-size:.74rem;color:var(--faint);">'+esc(p.tech_stack||'')+' · ORDER '+p.sort_order+'</div></div><div style="display:flex;gap:8px;"><button type="button" class="btn-arch sm" onclick="editProject('+p.id+')">EDIT</button><button type="button" class="btn-arch danger sm" onclick="deleteProject('+p.id+')">DEL</button></div></div>';
  }).join('')||'<div class="empty">No works yet</div>';
}
function editProject(id){
  var p=projectsCache.find(function(x){return x.id===id;});if(!p)return;
  document.getElementById('projFormTitle').textContent='EDIT WORK #'+id;
  var m={projId:p.id,projTitle:p.title,projTech:p.tech_stack,projDesc:p.description,projDemo:p.demo_url,projRepo:p.repo_url,projCover:p.cover_url,projOrder:p.sort_order};
  Object.keys(m).forEach(function(k){document.getElementById(k).value=m[k];});
  window.scrollTo({top:0,behavior:'smooth'});
}
function resetProjForm(){
  document.getElementById('projFormTitle').textContent='NEW WORK';
  ['projId','projTitle','projTech','projDesc','projDemo','projRepo','projCover'].forEach(function(id){document.getElementById(id).value='';});
  document.getElementById('projOrder').value='0';
}
async function saveProject(){
  var id=document.getElementById('projId').value;
  var p={title:document.getElementById('projTitle').value,tech_stack:document.getElementById('projTech').value,description:document.getElementById('projDesc').value,demo_url:document.getElementById('projDemo').value,repo_url:document.getElementById('projRepo').value,cover_url:document.getElementById('projCover').value,sort_order:Number(document.getElementById('projOrder').value||0)};
  try{
    await apiReq(id?'/api/projects/'+id:'/api/projects',{method:id?'PUT':'POST',body:JSON.stringify(p)});
    resetProjForm();await loadProjects();window.__toast('Work saved');
  }catch(e){window.__toast(e.message,true);}
}
async function deleteProject(id){if(!(await adminAsk('Delete work #'+id+'?')))return;await apiReq('/api/projects/'+id,{method:'DELETE'});await loadProjects();window.__toast('Work deleted');}
async function loadGuestbook(){
  var d=await apiReq('/api/guestbook');
  document.getElementById('gbAdminList').innerHTML=(d.messages||[]).map(function(m){
    return '<div class="adm-item"><div><strong>'+esc(m.nickname)+'</strong> <span class="mono" style="font-size:.72rem;color:var(--faint);">'+esc(String(m.created_at||'').slice(0,16))+'</span><div style="font-size:.88rem;color:var(--muted);">'+esc(m.message)+'</div></div><button type="button" class="btn-arch danger sm" onclick="delMsg('+m.id+')">DEL</button></div>';
  }).join('')||'<div class="empty">No guestbook messages</div>';
}
async function delMsg(id){if(!(await adminAsk('Delete guestbook message #'+id+'?')))return;await apiReq('/api/guestbook/'+id,{method:'DELETE'});await loadGuestbook();window.__toast('Message deleted');}
function rowNow(){return '<div class="edit-row"><div class="adm-row"><div><label class="fl">Icon</label><input class="input-arch f-icon" value="01"/></div><div><label class="fl">Label</label><input class="input-arch f-label"/></div></div><label class="fl">Detail</label><input class="input-arch f-detail"/><div><button type="button" class="btn-arch danger sm" onclick="this.closest(\'.edit-row\').remove()">REMOVE</button></div></div>';}
function rowSkill(){return '<div class="edit-row"><div class="adm-row"><div><label class="fl">Group Name</label><input class="input-arch f-name"/></div><div><label class="fl">Color</label><input class="input-arch f-color" value="cyan"/></div></div><label class="fl">Items (comma separated)</label><input class="input-arch f-items"/><div><button type="button" class="btn-arch danger sm" onclick="this.closest(\'.edit-row\').remove()">REMOVE</button></div></div>';}
function rowTl(){return '<div class="edit-row"><div class="adm-row"><div><label class="fl">Date</label><input class="input-arch f-date"/></div><div><label class="fl">Tag</label><input class="input-arch f-tag"/></div></div><label class="fl">Title</label><input class="input-arch f-title"/><label class="fl">Description</label><input class="input-arch f-desc"/><div><button type="button" class="btn-arch danger sm" onclick="this.closest(\'.edit-row\').remove()">REMOVE</button></div></div>';}
function rowTool(){return '<div class="edit-row"><div class="adm-row"><div><label class="fl">Icon</label><input class="input-arch f-icon" value="IO"/></div><div><label class="fl">Name</label><input class="input-arch f-name"/></div></div><label class="fl">Description</label><input class="input-arch f-desc"/><label class="fl">URL</label><input class="input-arch f-url"/><div><button type="button" class="btn-arch danger sm" onclick="this.closest(\'.edit-row\').remove()">REMOVE</button></div></div>';}
function addRow(wrapId,fn){document.getElementById(wrapId).insertAdjacentHTML('beforeend',fn());}
function fillRows(wrapId,items,fn,mapper){
  var w=document.getElementById(wrapId);w.innerHTML='';
  (items||[]).forEach(function(it){
    w.insertAdjacentHTML('beforeend',fn());
    var row=w.lastElementChild;
    Object.keys(mapper).forEach(function(k){var el=row.querySelector('.'+k);if(el)el.value=it[mapper[k]]==null?'':it[mapper[k]];});
  });
}
function readRows(wrapId,mapper){
  return Array.from(document.querySelectorAll('#'+wrapId+' .edit-row')).map(function(row){
    var o={};Object.keys(mapper).forEach(function(k){var el=row.querySelector('.'+k);o[mapper[k]]=el?el.value:'';});return o;
  });
}
async function loadProfile(){
  var s=await apiReq('/api/settings');
  document.getElementById('pfStatus').value=s.status_text||'';
  document.getElementById('pfBioLong').value=s.bio_long||'';
  document.getElementById('pfQuotes').value=(s.quotes||[]).join('\n');
  profile={now_items:s.now_items,skill_groups:s.skill_groups,timeline_items:s.timeline_items,toolkit_items:s.toolkit_items};
  fillRows('nowWrap',profile.now_items,rowNow,{'f-icon':'icon','f-label':'label','f-detail':'detail'});
  fillRows('skillWrap',profile.skill_groups,rowSkill,{'f-name':'name','f-color':'color','f-items':'items'});
  Array.from(document.querySelectorAll('#skillWrap .f-items')).forEach(function(el,i){var g=profile.skill_groups[i];if(g&&Array.isArray(g.items))el.value=g.items.join(',');});
  fillRows('tlWrap',profile.timeline_items,rowTl,{'f-date':'date','f-tag':'tag','f-title':'title','f-desc':'desc'});
  fillRows('toolWrap',profile.toolkit_items,rowTool,{'f-icon':'icon','f-name':'name','f-desc':'desc','f-url':'url'});
}
async function saveProfile(){
  var now=readRows('nowWrap',{'f-icon':'icon','f-label':'label','f-detail':'detail'}).filter(function(x){return x.label;});
  var skills=readRows('skillWrap',{'f-name':'name','f-color':'color','f-items':'items'}).filter(function(x){return x.name;}).map(function(x){return {name:x.name,color:x.color||'cyan',items:String(x.items||'').split(',').map(function(s){return s.trim();}).filter(Boolean)};});
  var tl=readRows('tlWrap',{'f-date':'date','f-tag':'tag','f-title':'title','f-desc':'desc'}).filter(function(x){return x.title;});
  var tools=readRows('toolWrap',{'f-icon':'icon','f-name':'name','f-desc':'desc','f-url':'url'}).filter(function(x){return x.name;});
  var quotes=String(document.getElementById('pfQuotes').value||'').split('\n').map(function(s){return s.trim();}).filter(Boolean);
  await apiReq('/api/settings',{method:'PUT',body:JSON.stringify({status_text:document.getElementById('pfStatus').value,bio_long:document.getElementById('pfBioLong').value,quotes:JSON.stringify(quotes),now_items:JSON.stringify(now),skill_groups:JSON.stringify(skills),timeline_items:JSON.stringify(tl),toolkit_items:JSON.stringify(tools)})});
  window.__toast('Profile saved');
}
async function loadSettings(){
  var s=await apiReq('/api/settings');
  var map={setSiteName:'site_name',setHeadline:'headline',setRole:'role',setLocation:'location',setBio:'bio',setSkills:'skills',setAvatar:'avatar_url',setGithub:'github_url',setBili:'bilibili_url',setEmail:'email',setPdfUrl:'portfolio_pdf_url',setCdnBase:'media_cdn_base'};
  Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el)el.value=s[map[id]]||'';});
}
async function saveSettings(){
  var s={site_name:document.getElementById('setSiteName').value,headline:document.getElementById('setHeadline').value,role:document.getElementById('setRole').value,location:document.getElementById('setLocation').value,bio:document.getElementById('setBio').value,skills:document.getElementById('setSkills').value,avatar_url:document.getElementById('setAvatar').value,github_url:document.getElementById('setGithub').value,bilibili_url:document.getElementById('setBili').value,email:document.getElementById('setEmail').value,portfolio_pdf_url:document.getElementById('setPdfUrl').value,media_cdn_base:document.getElementById('setCdnBase').value};
  await apiReq('/api/settings',{method:'PUT',body:JSON.stringify(s)});
  window.__toast('Settings saved');
}
init();
</script>
</body>
</html>`;
}

// ---------- Router ----------
async function routeRequest(request, env, method) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/favicon.ico" && method === "GET") {
    const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#07070A"/><polygon points="16,4 28,16 16,28 4,16" fill="none" stroke="#38BDF8" stroke-width="2"/><rect x="13" y="13" width="6" height="6" fill="#F472B6"/></svg>';
    return new Response(icon, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "X-Worker-Version": VERSION,
      },
    });
  }
  if (!env.DB) {
    return html('<div class="wrap"><h2>Database Not Connected</h2><p>Bind D1 Database as <b>DB</b> in Cloudflare Worker Settings.</p></div>', 500, CACHE_PRIVATE);
  }
  await ensureSchema(env);
  await ensureJaDefaults(env);
  const priv = { "Cache-Control": CACHE_PRIVATE };

  // ===== Auth =====
  if (path === "/api/auth/login" && method === "POST") {
    if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD is not set in Worker Secrets" }, 500, priv);
    const body = await request.json().catch(() => ({}));
    if (!(await verifyPassword(body.password || "", env.ADMIN_PASSWORD))) return json({ error: "Invalid password" }, 401, priv);
    const token = await createSession(env);
    const secure = url.protocol === "https:" ? "; Secure" : "";
    return json({ ok: true, token }, 200, { ...priv, "Set-Cookie": SESSION_COOKIE + "=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + SESSION_TTL + secure });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    const token = extractToken(request);
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    return json({ ok: true }, 200, { ...priv, "Set-Cookie": SESSION_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" });
  }
  if (path === "/api/auth/me" && method === "GET") return json({ authenticated: await isAuthed(request, env) }, 200, priv);

  // ===== Settings =====
  if (path === "/api/settings" && method === "GET") return json(await getSettings(env), 200, priv);
  if (path === "/api/settings" && method === "PUT") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const body = await request.json().catch(() => ({}));
    const stmts = SETTINGS_KEYS.filter((k) => typeof body[k] === "string").map((k) =>
      env.DB.prepare("INSERT INTO site_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k, body[k].trim())
    );
    if (stmts.length) await env.DB.batch(stmts);
    return json(await getSettings(env), 200, priv);
  }

  // ===== Posts =====
  if (path === "/api/posts" && method === "GET") {
    const includeAll = url.searchParams.get("all") === "1" && (await isAuthed(request, env));
    const q = includeAll
      ? "SELECT * FROM posts ORDER BY created_at DESC,id DESC LIMIT ?"
      : "SELECT * FROM posts WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT ?";
    const { results } = await env.DB.prepare(q).bind(LIMIT_POSTS).all();
    return json({ posts: results || [] }, 200, { "Cache-Control": includeAll ? CACHE_PRIVATE : CACHE_PUBLIC });
  }
  if (path === "/api/posts" && method === "POST") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const b = await request.json().catch(() => ({}));
    const title = String(b.title || "").trim();
    if (!title) return json({ error: "Title is required" }, 400, priv);
    const slug = slugify(b.slug || title);
    try {
      const r = await env.DB.prepare("INSERT INTO posts (slug,title,summary,content,tags,published) VALUES (?,?,?,?,?,?)")
        .bind(slug, title, String(b.summary || "").trim(), String(b.content || ""), String(b.tags || "").trim(), b.published === 0 ? 0 : 1).run();
      return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(r.meta.last_row_id).first() }, 201, priv);
    } catch {
      return json({ error: "Failed to create post (slug may already exist)" }, 400, priv);
    }
  }
  const postIdMatch = path.match(/^\/api\/posts\/(\d+)$/);
  if (postIdMatch && method === "PUT") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const id = Number(postIdMatch[1]);
    const ex = await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(id).first();
    if (!ex) return json({ error: "Post not found" }, 404, priv);
    const b = await request.json().catch(() => ({}));
    await env.DB.prepare("UPDATE posts SET slug=?,title=?,summary=?,content=?,tags=?,published=?,updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=?")
      .bind(slugify(b.slug ?? ex.slug), String(b.title ?? ex.title).trim(), String(b.summary ?? ex.summary).trim(), b.content ?? ex.content, String(b.tags ?? ex.tags).trim(), b.published === undefined ? ex.published : (b.published ? 1 : 0), id).run();
    return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(id).first() }, 200, priv);
  }
  if (postIdMatch && method === "DELETE") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    await env.DB.prepare("DELETE FROM posts WHERE id=?").bind(Number(postIdMatch[1])).run();
    return json({ ok: true }, 200, priv);
  }
  const likeMatch = path.match(/^\/api\/posts\/(\d+)\/like$/);
  if (likeMatch && method === "POST") {
    const id = Number(likeMatch[1]);
    const ex = await env.DB.prepare("SELECT id FROM posts WHERE id=?").bind(id).first();
    if (!ex) return json({ error: "Post not found" }, 404, priv);
    const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
    const key = "like:" + id + ":" + hashStr(ip);
    const dup = await env.DB.prepare("SELECT token FROM sessions WHERE token=?").bind(key).first();
    if (dup) return json({ ok: false, error: "Already liked" }, 429, priv);
    await env.DB.prepare("INSERT INTO sessions (token,expires_at) VALUES (?,?)").bind(key, Math.floor(Date.now() / 1000) + 86400).run().catch(() => {});
    await env.DB.prepare("INSERT INTO post_likes (post_id,count) VALUES (?,1) ON CONFLICT(post_id) DO UPDATE SET count=count+1").bind(id).run();
    const row = await env.DB.prepare("SELECT count FROM post_likes WHERE post_id=?").bind(id).first();
    return json({ ok: true, count: row ? row.count : 1 }, 200, priv);
  }

  // ===== Projects =====
  if (path === "/api/projects" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
    return json({ projects: results || [] }, 200, { "Cache-Control": CACHE_PUBLIC });
  }
  if (path === "/api/projects" && method === "POST") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const b = await request.json().catch(() => ({}));
    const title = String(b.title || "").trim();
    if (!title) return json({ error: "Project title is required" }, 400, priv);
    const r = await env.DB.prepare("INSERT INTO projects (title,description,tech_stack,demo_url,repo_url,cover_url,featured,sort_order) VALUES (?,?,?,?,?,?,?,?)")
      .bind(title, String(b.description || "").trim(), String(b.tech_stack || "").trim(), String(b.demo_url || "").trim(), String(b.repo_url || "").trim(), String(b.cover_url || "").trim(), b.featured === 0 ? 0 : 1, Number(b.sort_order ?? 0)).run();
    return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(r.meta.last_row_id).first() }, 201, priv);
  }
  const projIdMatch = path.match(/^\/api\/projects\/(\d+)$/);
  if (projIdMatch && method === "PUT") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const id = Number(projIdMatch[1]);
    const ex = await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(id).first();
    if (!ex) return json({ error: "Project not found" }, 404, priv);
    const b = await request.json().catch(() => ({}));
    await env.DB.prepare("UPDATE projects SET title=?,description=?,tech_stack=?,demo_url=?,repo_url=?,cover_url=?,featured=?,sort_order=? WHERE id=?")
      .bind(String(b.title ?? ex.title).trim(), String(b.description ?? ex.description).trim(), String(b.tech_stack ?? ex.tech_stack).trim(), String(b.demo_url ?? ex.demo_url).trim(), String(b.repo_url ?? ex.repo_url).trim(), String(b.cover_url ?? ex.cover_url).trim(), b.featured === undefined ? ex.featured : (b.featured ? 1 : 0), b.sort_order === undefined ? ex.sort_order : Number(b.sort_order), id).run();
    return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(id).first() }, 200, priv);
  }
  if (projIdMatch && method === "DELETE") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    await env.DB.prepare("DELETE FROM projects WHERE id=?").bind(Number(projIdMatch[1])).run();
    return json({ ok: true }, 200, priv);
  }

  // ===== Guestbook =====
  if (path === "/api/guestbook" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM guestbook ORDER BY id DESC LIMIT ?").bind(LIMIT_GUESTBOOK).all();
    return json({ messages: results || [] }, 200, { "Cache-Control": CACHE_PUBLIC });
  }
  if (path === "/api/guestbook" && method === "POST") {
    const b = await request.json().catch(() => ({}));
    const nickname = stripTags(b.nickname || "").trim();
    const message = stripTags(b.message || "").trim();
    const website = String(b.website || "").trim();
    if (nickname.length < 2 || nickname.length > 24) return json({ error: "Nickname must be 2-24 characters" }, 400, priv);
    if (message.length < 2 || message.length > 500) return json({ error: "Message must be 2-500 characters" }, 400, priv);
    if (website && !/^https?:\/\//i.test(website)) return json({ error: "Invalid website URL" }, 400, priv);
    if (website.length > 200) return json({ error: "Website URL too long" }, 400, priv);
    const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM guestbook WHERE created_at > datetime('now','-10 seconds')").first();
    if (recent && recent.n >= 3) return json({ error: "Rate limit exceeded, please wait" }, 429, priv);
    const key = "gb:" + hashStr(ip);
    const dup = await env.DB.prepare("SELECT token FROM sessions WHERE token=?").bind(key).first();
    if (dup) return json({ error: "Please wait 60 seconds before posting again" }, 429, priv);
    await env.DB.prepare("INSERT INTO sessions (token,expires_at) VALUES (?,?)").bind(key, Math.floor(Date.now() / 1000) + 60).run().catch(() => {});
    await env.DB.prepare("INSERT INTO guestbook (nickname,message,website) VALUES (?,?,?)").bind(nickname, message, website).run();
    return json({ ok: true }, 201, priv);
  }
  const gbIdMatch = path.match(/^\/api\/guestbook\/(\d+)$/);
  if (gbIdMatch && method === "DELETE") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    await env.DB.prepare("DELETE FROM guestbook WHERE id=?").bind(Number(gbIdMatch[1])).run();
    return json({ ok: true }, 200, priv);
  }

  // ===== Pages =====
  const settings = await getSettings(env);

  if (path === "/" && method === "GET") {
    const [postsRes, projectsRes, msgRes, cntPosts, cntProj, likesRes] = await Promise.all([
      env.DB.prepare("SELECT * FROM posts WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT ?").bind(20).all(),
      env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(20).all(),
      env.DB.prepare("SELECT nickname,message,website,created_at FROM guestbook ORDER BY id DESC LIMIT ?").bind(20).all(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE published=1").first(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM projects").first(),
      env.DB.prepare("SELECT post_id,count FROM post_likes LIMIT ?").bind(LIMIT_POSTS).all(),
    ]);
    const likesMap = {};
    for (const r of likesRes.results || []) likesMap[r.post_id] = r.count;
    return html(renderHome(settings, {
      posts: postsRes.results || [],
      rawProjects: projectsRes.results || [],
      messages: msgRes.results || [],
      likesMap,
      stats: { posts: cntPosts ? cntPosts.n : 0, projects: cntProj ? cntProj.n : 0 },
    }));
  }
  if (path === "/blog" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM posts WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT ?").bind(LIMIT_POSTS).all();
    return html(renderBlog(settings, results || []));
  }
  const blogMatch = path.match(/^\/blog\/([^/]+)$/);
  if (blogMatch && method === "GET") {
    const slug = decodeURIComponent(blogMatch[1]);
    const postsRes = await env.DB.prepare("SELECT * FROM posts WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT ?").bind(LIMIT_POSTS).all();
    const posts = postsRes.results || [];
    const idx = posts.findIndex((p) => p.slug === slug);
    if (idx < 0) return html(layout("404", settings, '<div class="adm-panel"><h1 class="sec-title">404 // NOT FOUND</h1><p style="margin-top:14px;"><a class="btn-arch" href="/blog">← RESEARCH NOTES</a></p></div>', "blog"), 404);
    const post = posts[idx];
    const likeRow = await env.DB.prepare("SELECT count FROM post_likes WHERE post_id=?").bind(post.id).first();
    return html(renderBlogDetail(settings, post, likeRow ? likeRow.count : 0, posts[idx + 1], posts[idx - 1]));
  }
  if (path === "/projects" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
    return html(renderProjects(settings, results || []));
  }
  if (path === "/playground" && method === "GET") return html(renderPlayground(settings), 200, CACHE_PUBLIC);
  if (path === "/about" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
    return html(renderAbout(settings, results || []), 200, CACHE_PUBLIC);
  }
  if (path === "/guestbook" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM guestbook ORDER BY id DESC LIMIT ?").bind(LIMIT_GUESTBOOK).all();
    return html(renderGuestbook(settings, results || []));
  }
  if (path === "/admin" && method === "GET") return html(renderAdmin(settings), 200, CACHE_PRIVATE);

  return html(layout("404", settings, '<div class="adm-panel"><h1 class="sec-title">404 // PAGE NOT FOUND</h1><p style="margin-top:14px;"><a class="btn-arch" href="/">← HOME</a></p></div>'), 404);
}

export { extractBvid, isBilibiliVideo, projectKind };

export default {
  async fetch(request, env) {
    try {
      const method = request.method;
      const effMethod = method === "HEAD" ? "GET" : method;
      const res = await routeRequest(request, env, effMethod);
      if (method === "HEAD") {
        return new Response(null, { status: res.status, headers: res.headers });
      }
      return res;
    } catch (err) {
      return html('<div class="wrap"><h2>Internal Error</h2><pre>' + escapeHtml(String(err)) + "</pre></div>", 500, CACHE_PRIVATE);
    }
  },
};
