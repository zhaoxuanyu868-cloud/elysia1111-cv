// elysia1111.cv — 零依赖单文件 Cloudflare Worker
// 绑定: D1 -> env.DB ; Secret -> env.ADMIN_PASSWORD
// 所有含内联 JS/正则的 HTML 模板统一使用 String.raw

const SESSION_COOKIE = "elysia_admin_session";
const SESSION_TTL = 60 * 60 * 24 * 7;
const VERSION = "2026.12.10b";
const LIMIT_POSTS = 200;
const LIMIT_PROJECTS = 200;
const LIMIT_GUESTBOOK = 100;
const CACHE_PUBLIC = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";
const CACHE_PRIVATE = "no-store";

// ---------- 基础工具 ----------
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function safeUrl(str) {
  const s = String(str || "").trim();
  return /^(https?:\/\/|mailto:|\/)/i.test(s) ? s : "";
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
  for (let i = 0; i < v.length; i++) { h ^= v.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------- 程序化 SVG：消灭单字占位 ----------
const PALETTES = [
  ["#7c3aed", "#22d3ee"], ["#ec4899", "#f59e0b"], ["#0ea5e9", "#8b5cf6"],
  ["#14b8a6", "#a3e635"], ["#f43f5e", "#8b5cf6"], ["#6366f1", "#06b6d4"],
];

function coverSvg(title, seed) {
  const h = hashStr(title + "|" + (seed || ""));
  const p = PALETTES[h % PALETTES.length];
  const c1 = p[0], c2 = p[1];
  const kind = h % 4;
  const id = "g" + (h % 100000);
  let art = "";
  if (kind === 0) {
    art = '<path d="M0 110 Q 50 60 100 110 T 200 110 T 300 110 T 400 110 L400 160 L0 160Z" fill="url(#' + id + 'a)" opacity=".55"/>' +
      '<path d="M0 130 Q 50 85 100 130 T 200 130 T 300 130 T 400 130 L400 160 L0 160Z" fill="url(#' + id + 'b)" opacity=".85"/>' +
      '<circle cx="' + (60 + h % 260) + '" cy="' + (40 + (h >> 3) % 50) + '" r="26" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/>';
  } else if (kind === 1) {
    let lines = "";
    for (let i = 0; i < 9; i++) lines += '<line x1="' + (i * 50) + '" y1="0" x2="' + (i * 50 - 60) + '" y2="160" stroke="#fff" stroke-opacity=".18"/>';
    for (let j = 0; j < 5; j++) lines += '<line x1="0" y1="' + (j * 40) + '" x2="400" y2="' + (j * 40) + '" stroke="#fff" stroke-opacity=".14"/>';
    art = '<rect width="400" height="160" fill="url(#' + id + 'a)" opacity=".8"/>' + lines +
      '<circle cx="' + (200 + (h % 80) - 40) + '" cy="80" r="34" fill="' + c2 + '" opacity=".5"/>';
  } else if (kind === 2) {
    art = '<rect width="400" height="160" fill="url(#' + id + 'a)" opacity=".7"/>' +
      '<circle cx="200" cy="80" r="' + (30 + h % 20) + '" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.5"/>' +
      '<circle cx="200" cy="80" r="' + (52 + h % 25) + '" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.5"/>' +
      '<circle cx="200" cy="80" r="' + (76 + h % 18) + '" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>' +
      '<circle cx="' + (200 + (h % 70) - 35) + '" cy="80" r="7" fill="#fff" opacity=".9"/>';
  } else {
    let bars = "";
    for (let i = 0; i < 12; i++) {
      const bh = 18 + ((h >> (i % 8)) % 100);
      bars += '<rect x="' + (i * 34 + 6) + '" y="' + (160 - bh) + '" width="20" height="' + bh + '" rx="4" fill="#fff" opacity="' + (0.14 + (i % 4) * 0.1) + '"/>';
    }
    art = '<rect width="400" height="160" fill="url(#' + id + 'b)" opacity=".85"/>' + bars;
  }
  return '<svg class="gen-cover" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice" role="img" aria-label="程序化生成的作品封面">' +
    '<defs><linearGradient id="' + id + 'a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>' +
    '<linearGradient id="' + id + 'b" x1="1" y1="0" x2="0" y2="1"><stop stop-color="' + c2 + '"/><stop offset="1" stop-color="' + c1 + '"/></linearGradient></defs>' +
    '<rect width="400" height="160" fill="url(#' + id + 'a)"/>' + art + '</svg>';
}

function sigilSvg() {
  return '<svg viewBox="0 0 120 120" class="sigil" role="img" aria-label="个人徽标">' +
    '<defs><linearGradient id="sgA" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a78bfa"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>' +
    '<circle cx="60" cy="60" r="52" fill="none" stroke="url(#sgA)" stroke-width="1.5" stroke-dasharray="4 7" opacity=".65"/>' +
    '<circle cx="60" cy="60" r="40" fill="none" stroke="url(#sgA)" stroke-width="1" opacity=".35"/>' +
    '<path d="M60 30 L86 75 L34 75 Z" fill="none" stroke="url(#sgA)" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M60 46 L74 70 L46 70 Z" fill="url(#sgA)" opacity=".85"/>' +
    '<circle cx="60" cy="60" r="5" fill="#fff"/>' +
    '<circle cx="60" cy="8" r="3" fill="#22d3ee"/><circle cx="112" cy="60" r="2.5" fill="#a78bfa"/>' +
    '<circle cx="60" cy="112" r="2" fill="#f472b6"/>' +
    '</svg>';
}

// ---------- Markdown ----------
function estimateReadTime(md) {
  const text = String(md || "");
  const cjk = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const words = (text.replace(/[\u4e00-\u9fa5]/g, " ").match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(1, Math.ceil(cjk / 350 + words / 200));
}
function slugifyHeading(text) {
  return String(text || "").toLowerCase().replace(/[`*_\[\]()#]/g, "")
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-").replace(/^-+|-+$/g, "") || "section";
}
function renderMarkdown(md) {
  const src = String(md ?? "").replace(/\r\n/g, "\n");
  const codeBlocks = [];
  const text = src.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const label = lang ? '<span class="code-lang">' + escapeHtml(lang) + '</span>' : "";
    codeBlocks.push('<div class="code-wrap"><pre class="code-block">' + label + '<code>' + escapeHtml(code.trimEnd()) + '</code></pre><button class="copy-btn" type="button" data-copy="' + idx + '" aria-label="复制代码">复制</button></div>');
    return '@@CODEBLOCK_' + idx + '@@';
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
      out.push('<h' + level + ' id="' + id + '">' + inline(content) + '</h' + level + '>'); continue;
    }
    if (/^>\s?/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push('<blockquote>' + inline(line.replace(/^>\s?/, "")) + '</blockquote>');
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push('<li>' + inline(line.replace(/^[-*]\s+/, "")) + '</li>');
    } else if (line.trim() === "") {
      if (inList) { out.push("</ul>"); inList = false; }
    } else {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push('<p>' + inline(line) + '</p>');
    }
  }
  if (inList) out.push("</ul>");
  return { html: out.join("\n").replace(/@@CODEBLOCK_(\d+)@@/g, (_, i) => codeBlocks[Number(i)] || ""), toc };
}
function tocHtml(toc) {
  if (!toc.length) return "";
  return '<nav class="toc"><div class="toc-title">目录</div><ul>' + toc.map((t) => '<li class="toc-lv' + t.level + '"><a href="#' + t.id + '">' + escapeHtml(t.title) + '</a></li>').join("") + '</ul></nav>';
}
function slugify(input) {
  const base = String(input || "").toLowerCase().trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5-]+/g, "-").replace(/^-+|-+$/g, "");
  return base || "post-" + Date.now();
}

// ---------- 响应 ----------
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", "X-Worker-Version": VERSION, ...extra } });
}
function html(body, status = 200, cache = CACHE_PUBLIC) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Worker-Version": VERSION } });
}

// ---------- 鉴权 ----------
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

// ---------- 表初始化（幂等，按 DB 实例缓存） ----------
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

// ---------- 设置 ----------
const SETTINGS_KEYS = ["site_name", "headline", "bio", "github_url", "email", "avatar_url", "skills", "role", "location", "status_text", "now_items", "skill_groups", "timeline_items", "toolkit_items"];
const DEFAULT_NOW = [
  { icon: "◈", label: "构建更聪明的个人知识系统", detail: "持续沉淀" },
  { icon: "◎", label: "探索 AI Agent 与自动化工作流", detail: "实践中" },
  { icon: "✦", label: "打磨前端交互与视觉细节", detail: "进行中" },
  { icon: "⌘", label: "把想法变成真实可用的产品", detail: "长期主义" },
];
const DEFAULT_SKILLS = [
  { name: "开发与架构", color: "violet", items: ["TypeScript", "JavaScript", "Cloudflare Workers", "Node.js", "REST API", "SQL"] },
  { name: "AI 与自动化", color: "cyan", items: ["LLM 应用", "Prompt 工程", "Agent 工作流", "RAG", "自动化脚本"] },
  { name: "视觉与媒体", color: "pink", items: ["CSS 动画", "SVG", "Figma", "创意编程", "动效设计"] },
  { name: "语言与工具", color: "amber", items: ["Python", "Git", "Linux", "Docker", "Vim"] },
];
const DEFAULT_TIMELINE = [
  { date: "2026", tag: "里程碑", title: "站点全面升级", desc: "重构为 Bento Grid 数字主页，加入命令面板、留言板与互动阅读体验。" },
  { date: "2025", tag: "探索", title: "深入 AI 应用开发", desc: "系统性实践大模型应用、Agent 工作流与自动化，把工具变成生产力。" },
  { date: "2024", tag: "项目", title: "搭建个人技术博客", desc: "用 Cloudflare Workers + D1 从零构建全栈博客，零依赖、极速、可持续。" },
  { date: "至今", tag: "日常", title: "持续学习与创造", desc: "保持好奇，把每一个念头都认真做成看得见的东西。" },
];
const DEFAULT_TOOLKIT = [
  { name: "VS Code", desc: "主力编辑器，配一套顺手的主题", url: "https://code.visualstudio.com", icon: "⌘" },
  { name: "Cloudflare", desc: "边缘计算与部署基座", url: "https://dash.cloudflare.com", icon: "☁" },
  { name: "Figma", desc: "界面设计与灵感收集", url: "https://figma.com", icon: "◈" },
  { name: "GitHub", desc: "代码托管与协作", url: "https://github.com", icon: "⌥" },
  { name: "Raycast", desc: "效率与快捷操作", url: "https://raycast.com", icon: "⌁" },
  { name: "Obsidian", desc: "双向链接笔记与知识沉淀", url: "https://obsidian.md", icon: "◉" },
];
function parseList(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : fallback;
  } catch { return fallback; }
}
async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM site_settings").all();
  const map = {};
  for (const r of results || []) map[r.key] = r.value;
  return {
    site_name: map.site_name || "elysia1111.cv",
    headline: map.headline || "你好，欢迎来到我的个人空间",
    bio: map.bio || "这里记录我的博客文章与精选作品。",
    github_url: map.github_url || "",
    email: map.email || "",
    avatar_url: map.avatar_url || "",
    skills: map.skills || "",
    role: map.role || "",
    location: map.location || "",
    status_text: map.status_text || "在线 · 正在创造",
    now_items: parseList(map.now_items, DEFAULT_NOW),
    skill_groups: parseList(map.skill_groups, DEFAULT_SKILLS),
    timeline_items: parseList(map.timeline_items, DEFAULT_TIMELINE),
    toolkit_items: parseList(map.toolkit_items, DEFAULT_TOOLKIT),
  };
}
// ---------- 样式系统 ----------
const STYLE = `
:root{color-scheme:dark;--bg:#080b16;--bg2:#0d1222;--glass:rgba(18,24,42,.72);--glass-solid:#111827;--card:rgba(20,27,48,.66);--border:rgba(150,160,220,.14);--border-hi:rgba(167,139,250,.5);--text:#eef1fb;--muted:#98a4c4;--faint:#6c7899;--accent:#a78bfa;--accent2:#22d3ee;--accent3:#f472b6;--ok:#34d399;--warn:#fbbf24;--danger:#fb7185;--aurora1:rgba(124,58,237,.26);--aurora2:rgba(34,211,238,.16);--aurora3:rgba(244,114,182,.14);--dot:rgba(150,165,225,.08);--shadow:0 18px 50px rgba(0,0,0,.4);--glow:0 0 0 1px rgba(167,139,250,.22),0 12px 40px rgba(124,58,237,.16);}
:root[data-theme="light"]{color-scheme:light;--bg:#faf8f5;--bg2:#f3f0ec;--glass:rgba(255,255,255,.78);--glass-solid:#ffffff;--card:rgba(255,255,255,.82);--border:rgba(90,80,130,.13);--border-hi:rgba(124,58,237,.42);--text:#1d1b2e;--muted:#63607c;--faint:#8b879f;--accent:#7c3aed;--accent2:#0891b2;--accent3:#db2777;--ok:#059669;--warn:#d97706;--danger:#e11d48;--aurora1:rgba(167,139,250,.18);--aurora2:rgba(34,211,238,.12);--aurora3:rgba(244,114,182,.12);--dot:rgba(90,80,130,.07);--shadow:0 18px 50px rgba(60,50,100,.13);--glow:0 0 0 1px rgba(124,58,237,.18),0 12px 40px rgba(124,58,237,.12);}
*{box-sizing:border-box;}
html{scroll-behavior:smooth;}
body{margin:0;min-height:100vh;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans SC","PingFang SC",sans-serif;background:var(--bg);color:var(--text);line-height:1.7;-webkit-font-smoothing:antialiased;position:relative;isolation:isolate;}
body::before{content:"";position:fixed;inset:0;z-index:-2;background:radial-gradient(900px 560px at 8% -8%,var(--aurora1),transparent 62%),radial-gradient(760px 520px at 92% 2%,var(--aurora2),transparent 60%),radial-gradient(700px 640px at 50% 108%,var(--aurora3),transparent 62%),var(--bg);}
body::after{content:"";position:fixed;inset:0;z-index:-1;background-image:radial-gradient(var(--dot) 1px,transparent 1px);background-size:22px 22px;-webkit-mask-image:linear-gradient(to bottom,#000 0%,transparent 88%);mask-image:linear-gradient(to bottom,#000 0%,transparent 88%);pointer-events:none;}
a{color:var(--accent);text-decoration:none;}
a:hover{text-decoration:none;}
img,svg{max-width:100%;}
.wrap{width:min(1160px,100% - 48px);margin:0 auto;}
.site-header{position:sticky;top:0;z-index:40;-webkit-backdrop-filter:blur(20px) saturate(160%);backdrop-filter:blur(20px) saturate(160%);background:var(--glass);border-bottom:1px solid var(--border);}
.nav{display:flex;align-items:center;justify-content:space-between;height:68px;gap:16px;}
.brand{font-weight:800;font-size:1.18rem;letter-spacing:.4px;background:linear-gradient(120deg,var(--accent),var(--accent2));-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap;}
.nav-links{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.nav-links a{color:var(--muted);padding:8px 13px;border-radius:10px;font-size:.93rem;font-weight:500;transition:.2s;}
.nav-links a:hover,.nav-links a.active{color:var(--text);background:rgba(148,163,220,.1);}
.icon-btn{border:1px solid var(--border);background:rgba(148,163,220,.06);color:var(--text);border-radius:10px;padding:7px 11px;cursor:pointer;font-size:.95rem;line-height:1;transition:.2s;}
.icon-btn:hover{border-color:var(--border-hi);background:rgba(148,163,220,.13);}
.kbd{font-family:ui-monospace,Menlo,monospace;font-size:.78rem;color:var(--muted);border:1px solid var(--border);border-radius:6px;padding:3px 7px;background:rgba(148,163,220,.06);}
main{padding-bottom:40px;min-height:64vh;}
.reveal{opacity:0;transform:translateY(22px);transition:opacity .7s cubic-bezier(.2,.7,.2,1),transform .7s cubic-bezier(.2,.7,.2,1);}
.reveal.in{opacity:1;transform:none;}
@media(prefers-reduced-motion:reduce){.reveal{opacity:1;transform:none;transition:none;}}
.bento{display:grid;grid-template-columns:repeat(12,1fr);gap:18px;margin-top:34px;align-items:stretch;}
.b{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:24px;position:relative;overflow:hidden;transition:transform .28s cubic-bezier(.2,.7,.2,1),box-shadow .28s,border-color .28s;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}
.b:hover{transform:translateY(-5px);border-color:var(--border-hi);box-shadow:var(--glow);}
.b::before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(135deg,rgba(255,255,255,.045),transparent 42%);pointer-events:none;}
.b-hero{grid-column:span 7;min-height:330px;display:flex;flex-direction:column;justify-content:center;}
.b-stats{grid-column:span 5;}
.b-now{grid-column:span 5;}
.b-skills{grid-column:span 7;}
.b-projects{grid-column:span 8;}
.b-side{grid-column:span 4;display:flex;flex-direction:column;gap:18px;}
.b-blog{grid-column:span 12;}
@media(max-width:980px){.bento{grid-template-columns:1fr;}.b{grid-column:span 1!important;min-height:auto;}}
.eyebrow{font-size:.76rem;letter-spacing:1.6px;text-transform:uppercase;color:var(--accent);font-weight:700;margin-bottom:10px;display:flex;align-items:center;gap:8px;}
.eyebrow::before{content:"";width:18px;height:2px;background:linear-gradient(90deg,var(--accent),var(--accent2));border-radius:2px;}
.avatar{width:88px;height:88px;flex:none;border-radius:22px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:rgba(148,163,220,.07);border:1px solid var(--border);}
.avatar img{width:100%;height:100%;object-fit:cover;}
.sigil{width:100%;height:100%;}
.hero-top{display:flex;align-items:center;gap:22px;}
.hero-title{font-size:clamp(1.9rem,3.6vw,2.9rem);line-height:1.22;margin:16px 0 10px;letter-spacing:-.8px;font-weight:800;}
.hero-title em{font-style:normal;background:linear-gradient(120deg,var(--accent),var(--accent2),var(--accent3));-webkit-background-clip:text;background-clip:text;color:transparent;}
.hero-desc{color:var(--muted);max-width:600px;margin:0 0 16px;font-size:1rem;}
.pill-row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:.82rem;padding:6px 12px;border-radius:999px;border:1px solid var(--border);background:rgba(148,163,220,.07);color:var(--muted);}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px rgba(52,211,153,.15);animation:pulse 2.4s infinite;}
@keyframes pulse{50%{box-shadow:0 0 0 7px rgba(52,211,153,0);}}
.pill b{color:var(--text);font-weight:600;}
.cta-row{display:flex;gap:10px;flex-wrap:wrap;}
.cta{display:inline-flex;align-items:center;gap:7px;padding:10px 17px;border-radius:12px;font-size:.9rem;font-weight:600;border:1px solid var(--border);color:var(--text);background:rgba(148,163,220,.07);transition:.2s;}
.cta:hover{transform:translateY(-2px);border-color:var(--border-hi);}
.cta.primary{background:linear-gradient(120deg,var(--accent),var(--accent2));color:#0b0d18;border-color:transparent;}
:root[data-theme="light"] .cta.primary{color:#fff;}
.stat-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;}
.stat{padding:18px;border-radius:14px;background:rgba(148,163,220,.055);border:1px solid var(--border);}
.stat .num{font-size:2rem;font-weight:800;line-height:1;background:linear-gradient(120deg,var(--accent),var(--accent2));-webkit-background-clip:text;background-clip:text;color:transparent;}
.stat .lbl{font-size:.82rem;color:var(--muted);margin-top:8px;}
.now-list{display:flex;flex-direction:column;gap:10px;}
.now-item{display:flex;gap:12px;align-items:flex-start;padding:11px 13px;border-radius:12px;background:rgba(148,163,220,.05);border:1px solid var(--border);}
.now-item .ic{width:30px;height:30px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:9px;background:linear-gradient(135deg,rgba(167,139,250,.22),rgba(34,211,238,.16));color:var(--accent);font-size:1rem;}
.now-item .tx{flex:1;font-size:.93rem;}
.now-item .dt{font-size:.76rem;color:var(--faint);white-space:nowrap;}
.skill-group{margin-bottom:16px;}
.skill-group:last-child{margin-bottom:0;}
.skill-group h4{margin:0 0 9px;font-size:.9rem;display:flex;align-items:center;gap:8px;}
.skill-mark{width:9px;height:9px;border-radius:3px;background:var(--accent);}
.skill-mark.cyan{background:var(--accent2);}.skill-mark.pink{background:var(--accent3);}.skill-mark.amber{background:var(--warn);}
.chips{display:flex;gap:7px;flex-wrap:wrap;}
.chip{font-size:.79rem;padding:5px 11px;border-radius:9px;background:rgba(148,163,220,.08);border:1px solid var(--border);color:var(--muted);transition:.2s;}
.chip:hover{color:var(--text);border-color:var(--border-hi);}
.grid-projects{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px;}
.pcard{border-radius:14px;overflow:hidden;border:1px solid var(--border);background:rgba(148,163,220,.05);cursor:pointer;transition:.25s;display:flex;flex-direction:column;}
.pcard:hover{transform:translateY(-4px);border-color:var(--border-hi);box-shadow:var(--shadow);}
.pcover{height:118px;overflow:hidden;position:relative;}
.pcover img,.pcover .gen-cover{width:100%;height:100%;object-fit:cover;display:block;}
.pcover .badge{position:absolute;top:10px;right:10px;font-size:.7rem;padding:3px 9px;border-radius:999px;background:rgba(8,11,22,.7);color:#fff;backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.18);}
.pcover .badge.live{background:rgba(16,185,129,.85);}.pcover .badge.wip{background:rgba(245,158,11,.85);}.pcover .badge.oss{background:rgba(124,58,237,.85);}
.pbody{padding:15px;display:flex;flex-direction:column;gap:8px;flex:1;}
.pbody h3{margin:0;font-size:1rem;}
.pbody p{margin:0;color:var(--muted);font-size:.86rem;flex:1;line-height:1.55;}
.plinks{display:flex;gap:12px;font-size:.82rem;padding-top:2px;}
.side-card{background:rgba(148,163,220,.05);border:1px solid var(--border);border-radius:16px;padding:18px;flex:1;}
.side-card h3{margin:0 0 12px;font-size:1rem;}
.mini-post{padding:10px 0;border-bottom:1px solid var(--border);}
.mini-post:last-child{border-bottom:0;}
.mini-post a{font-size:.9rem;font-weight:600;color:var(--text);}
.mini-post .m{font-size:.75rem;color:var(--faint);}
.mini-msg{font-size:.86rem;color:var(--muted);padding:9px 0;border-bottom:1px solid var(--border);}
.mini-msg b{color:var(--text);}
.page-title{font-size:clamp(1.8rem,4vw,2.6rem);letter-spacing:-.8px;margin:38px 0 8px;font-weight:800;}
.page-sub{color:var(--muted);margin:0 0 26px;}
.post-list{display:flex;flex-direction:column;gap:14px;}
.post-item{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:20px 22px;transition:.25s;}
.post-item:hover{border-color:var(--border-hi);transform:translateY(-3px);box-shadow:var(--glow);}
.post-item h3{margin:0 0 6px;font-size:1.16rem;}
.post-item h3 a{color:var(--text);}
.post-item h3 a:hover{color:var(--accent);}
.meta{font-size:.82rem;color:var(--faint);}
.post-item p{margin:8px 0 0;color:var(--muted);font-size:.94rem;}
.toolbar{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:20px;}
.search{background:var(--glass-solid);border:1px solid var(--border);color:var(--text);border-radius:12px;padding:11px 15px;font-size:.94rem;min-width:250px;flex:1;}
.search:focus{outline:none;border-color:var(--border-hi);box-shadow:0 0 0 3px rgba(167,139,250,.12);}
.filter-chips{display:flex;gap:8px;flex-wrap:wrap;}
.filter-chip{border:1px solid var(--border);background:rgba(148,163,220,.06);color:var(--muted);border-radius:999px;padding:7px 14px;font-size:.84rem;cursor:pointer;transition:.2s;}
.filter-chip:hover,.filter-chip.active{background:linear-gradient(120deg,var(--accent),var(--accent2));border-color:transparent;color:#0b0d18;font-weight:700;}
:root[data-theme="light"] .filter-chip.active{color:#fff;}
.prose{max-width:760px;font-size:1.02rem;}
.prose h1,.prose h2,.prose h3{line-height:1.35;margin:1.7em 0 .6em;scroll-margin-top:92px;}
.prose h1{font-size:2rem;}.prose h2{font-size:1.5rem;padding-bottom:8px;border-bottom:1px solid var(--border);}.prose h3{font-size:1.2rem;}
.prose p{margin:0 0 1.1em;}.prose a{text-decoration:underline;text-underline-offset:3px;}
.prose ul{padding-left:22px;margin:0 0 1.1em;}.prose li{margin:5px 0;}
.prose blockquote{border-left:3px solid var(--accent);margin:1.2em 0;padding:8px 16px;color:var(--muted);background:rgba(148,163,220,.06);border-radius:0 12px 12px 0;}
.code-wrap{position:relative;margin:0 0 1.2em;}
.code-block{background:var(--bg2);border:1px solid var(--border);padding:18px 16px;border-radius:12px;overflow-x:auto;font-size:.9rem;line-height:1.6;margin:0;}
.code-block code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--text);}
.code-lang{position:absolute;top:10px;left:14px;font-size:.7rem;color:var(--faint);text-transform:uppercase;letter-spacing:.6px;}
.copy-btn{position:absolute;top:8px;right:8px;background:rgba(148,163,220,.1);border:1px solid var(--border);color:var(--muted);border-radius:8px;padding:4px 10px;font-size:.75rem;cursor:pointer;transition:.2s;}
.copy-btn:hover{color:var(--text);border-color:var(--border-hi);}
:not(pre)>code{background:rgba(148,163,220,.1);padding:2px 6px;border-radius:6px;font-family:ui-monospace,Menlo,monospace;font-size:.88em;color:var(--accent);}
.article-layout{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:40px;align-items:start;}
@media(max-width:900px){.article-layout{grid-template-columns:1fr;}.toc{position:static!important;order:-1;}}
.toc{position:sticky;top:92px;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px 18px;font-size:.86rem;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}
.toc-title{font-weight:700;margin-bottom:9px;}
.toc ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:3px;}
.toc a{color:var(--muted);display:block;padding:3px 0;}
.toc a:hover,.toc a.active{color:var(--accent);}
.toc .toc-lv3{padding-left:13px;}
.progress-bar{position:fixed;top:0;left:0;height:3px;background:linear-gradient(90deg,var(--accent),var(--accent2),var(--accent3));z-index:60;width:0;transition:width .08s linear;}
.like-row{display:flex;align-items:center;gap:12px;margin:34px 0 22px;padding:18px;border-radius:14px;background:rgba(148,163,220,.05);border:1px solid var(--border);}
.like-btn{display:inline-flex;align-items:center;gap:8px;padding:9px 16px;border-radius:11px;border:1px solid var(--border);background:rgba(148,163,220,.07);color:var(--text);cursor:pointer;font-size:.92rem;transition:.2s;}
.like-btn:hover,.like-btn.liked{border-color:var(--accent3);color:var(--accent3);}
.like-btn .heart{font-size:1.1rem;}
.prevnext{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:26px;}
.pn{padding:16px;border-radius:13px;border:1px solid var(--border);background:rgba(148,163,220,.05);transition:.2s;}
.pn:hover{border-color:var(--border-hi);transform:translateY(-2px);}
.pn .l{font-size:.76rem;color:var(--faint);}.pn .t{font-weight:600;margin-top:4px;}
.timeline{position:relative;padding-left:34px;margin-top:22px;}
.timeline::before{content:"";position:absolute;left:9px;top:6px;bottom:6px;width:2px;background:linear-gradient(180deg,var(--accent),var(--accent2),transparent);}
.tl-item{position:relative;padding:0 0 26px;}
.tl-item::before{content:"";position:absolute;left:-30px;top:6px;width:12px;height:12px;border-radius:50%;background:var(--bg);border:2px solid var(--accent);box-shadow:0 0 0 4px rgba(167,139,250,.12);}
.tl-date{font-size:.8rem;color:var(--accent);font-weight:700;}
.tl-title{font-size:1.08rem;font-weight:700;margin:3px 0 5px;}
.tl-desc{color:var(--muted);font-size:.92rem;}
.tl-tag{font-size:.72rem;padding:2px 9px;border-radius:999px;background:rgba(148,163,220,.1);border:1px solid var(--border);color:var(--muted);margin-left:8px;}
.tool-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;}
.tool-card{display:flex;gap:12px;padding:16px;border-radius:14px;border:1px solid var(--border);background:rgba(148,163,220,.05);transition:.25s;}
.tool-card:hover{border-color:var(--border-hi);transform:translateY(-3px);}
.tool-ic{width:38px;height:38px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,rgba(167,139,250,.22),rgba(34,211,238,.15));font-size:1.15rem;color:var(--accent);}
.tool-card h4{margin:0;font-size:.96rem;}.tool-card p{margin:3px 0 0;font-size:.82rem;color:var(--muted);}
.gb-form{display:grid;gap:12px;max-width:640px;}
.gb-list{display:flex;flex-direction:column;gap:12px;margin-top:26px;}
.gb-item{padding:16px 18px;border-radius:14px;border:1px solid var(--border);background:rgba(148,163,220,.05);}
.gb-head{display:flex;align-items:center;gap:10px;margin-bottom:7px;}
.gb-avatar{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;font-weight:700;font-size:.9rem;}
.gb-name{font-weight:700;}.gb-time{font-size:.76rem;color:var(--faint);}
.gb-msg{color:var(--muted);font-size:.94rem;white-space:pre-wrap;word-break:break-word;}
.gb-site{font-size:.8rem;margin-top:6px;}
.modal-mask{position:fixed;inset:0;z-index:70;background:rgba(6,8,18,.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;padding:20px;}
.modal-mask.open{display:flex;}
.modal{background:var(--glass-solid);border:1px solid var(--border);border-radius:20px;max-width:720px;width:100%;max-height:86vh;overflow:auto;box-shadow:var(--shadow);}
.modal-cover{height:180px;overflow:hidden;}.modal-cover img,.modal-cover .gen-cover{width:100%;height:100%;object-fit:cover;}
.modal-body{padding:24px;}.modal-body h2{margin:0 0 8px;}
.cmdk{position:fixed;inset:0;z-index:80;background:rgba(6,8,18,.66);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:none;align-items:flex-start;justify-content:center;padding:12vh 20px 20px;}
.cmdk.open{display:flex;}
.cmdk-box{background:var(--glass-solid);border:1px solid var(--border-hi);border-radius:18px;width:min(640px,100%);overflow:hidden;box-shadow:var(--shadow);}
.cmdk-input{width:100%;padding:18px 20px;font-size:1.05rem;background:transparent;border:0;color:var(--text);outline:none;border-bottom:1px solid var(--border);}
.cmdk-list{max-height:52vh;overflow:auto;padding:8px;}
.cmdk-item{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:11px;cursor:pointer;}
.cmdk-item:hover,.cmdk-item.sel{background:rgba(148,163,220,.12);}
.cmdk-ic{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:rgba(148,163,220,.1);color:var(--accent);font-size:.9rem;}
.cmdk-label{flex:1;font-size:.94rem;}.cmdk-label small{display:block;color:var(--faint);font-size:.76rem;}
.cmdk-empty{padding:28px;text-align:center;color:var(--muted);}
footer{margin-top:70px;padding:30px 0;border-top:1px solid var(--border);color:var(--faint);font-size:.84rem;}
.footer-in{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.toast{position:fixed;bottom:26px;right:26px;background:var(--glass-solid);border:1px solid var(--border-hi);color:var(--text);padding:12px 18px;border-radius:12px;box-shadow:var(--shadow);z-index:90;opacity:0;transform:translateY(12px);transition:.25s;pointer-events:none;font-size:.9rem;}
.toast.show{opacity:1;transform:none;}
.empty{padding:30px;text-align:center;color:var(--muted);border:1px dashed var(--border);border-radius:14px;}
@media(max-width:760px){
  .wrap{width:min(1160px,100% - 32px);}
  .nav{height:60px;}.nav-links{gap:2px;}.nav-links a{padding:6px 8px;font-size:.84rem;}
  .hero-top{flex-direction:column;align-items:flex-start;gap:14px;}.avatar{width:72px;height:72px;}
  .b{padding:19px;border-radius:17px;}.hero-title{font-size:1.75rem;}
  .prevnext{grid-template-columns:1fr;}.kbd{display:none;}
}
`;
const THEME_INIT = String.raw`(function(){try{var t=localStorage.getItem('elysia-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

const GLOBAL_JS = String.raw`(function(){
  var btn=document.getElementById('themeToggle');
  function apply(t){document.documentElement.setAttribute('data-theme',t);try{localStorage.setItem('elysia-theme',t);}catch(e){}var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'#faf8f5':'#080b16');window.dispatchEvent(new CustomEvent('themechange',{detail:t}));}
  var cur=document.documentElement.getAttribute('data-theme')||'dark';
  if(btn)btn.addEventListener('click',function(){cur=cur==='dark'?'light':'dark';apply(cur);});
  window.__toast=function(msg){var el=document.getElementById('toast');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(window.__tt);window.__tt=setTimeout(function(){el.classList.remove('show');},2200);};

  var revealAll=function(){document.querySelectorAll('.reveal').forEach(function(el){el.classList.add('in');});};
  try{
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.08});
    document.querySelectorAll('.reveal').forEach(function(el,i){el.style.transitionDelay=(Math.min(i,8)*45)+'ms';io.observe(el);});
  }catch(e){revealAll();}
  setTimeout(revealAll,1600);

  document.addEventListener('click',function(e){
    var b=e.target.closest('.copy-btn');
    if(b){var pre=b.parentElement.querySelector('code');if(!pre)return;var txt=pre.textContent||'';
      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(function(){b.textContent='已复制';setTimeout(function(){b.textContent='复制';},1600);window.__toast('代码已复制');});}
      else{window.__toast('当前环境不支持剪贴板');}
    }
  });

  var progress=document.getElementById('readProgress');
  if(progress){function upd(){var h=document.documentElement.scrollHeight-window.innerHeight;var p=h>0?Math.min(100,Math.max(0,window.scrollY/h*100)):0;progress.style.width=p+'%';}window.addEventListener('scroll',upd,{passive:true});upd();}

  var tocLinks=document.querySelectorAll('.toc a');
  if(tocLinks.length&&'IntersectionObserver' in window){
    var heads=document.querySelectorAll('.prose h2[id],.prose h3[id]');
    var to=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){tocLinks.forEach(function(a){a.classList.toggle('active',a.getAttribute('href')==='#'+x.target.id);});}});},{rootMargin:'-15% 0px -75% 0px'});
    heads.forEach(function(h){to.observe(h);});
  }

  var cmdk=document.getElementById('cmdk');
  if(cmdk){
    var input=document.getElementById('cmdkInput'),list=document.getElementById('cmdkList');
    var items=[];try{items=JSON.parse(document.getElementById('cmdkData').textContent||'[]');}catch(e){}
    var sel=0,shown=[];
    function render(){
      var q=(input.value||'').toLowerCase().trim();
      shown=items.filter(function(it){return !q||(it.label+' '+(it.sub||'')).toLowerCase().indexOf(q)>=0;}).slice(0,12);
      if(!shown.length){list.innerHTML='<div class="cmdk-empty">没有匹配结果</div>';return;}
      list.innerHTML=shown.map(function(it,i){return '<div class="cmdk-item'+(i===sel?' sel':'')+'" data-i="'+i+'"><span class="cmdk-ic">'+it.icon+'</span><span class="cmdk-label">'+it.label+'<small>'+(it.sub||'')+'</small></span></div>';}).join('');
    }
    function open(){cmdk.classList.add('open');input.value='';sel=0;render();setTimeout(function(){input.focus();},20);}
    function close(){cmdk.classList.remove('open');}
    function go(i){var it=shown[i];if(!it)return;if(it.theme){apply(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark');close();return;}if(it.href)location.href=it.href;}
    document.addEventListener('keydown',function(e){
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();cmdk.classList.contains('open')?close():open();}
      else if(e.key==='Escape'&&cmdk.classList.contains('open')){close();}
    });
    cmdk.addEventListener('click',function(e){if(e.target===cmdk)close();});
    input.addEventListener('input',function(){sel=0;render();});
    input.addEventListener('keydown',function(e){if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(sel+1,shown.length-1);render();}else if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(sel-1,0);render();}else if(e.key==='Enter'){e.preventDefault();go(sel);}});
    list.addEventListener('click',function(e){var it=e.target.closest('.cmdk-item');if(it)go(Number(it.getAttribute('data-i')));});
  }
})();`;

function renderHeadline(text) {
  const raw = String(text || "你好，欢迎来到我的个人空间");
  const m = raw.match(/^([^，,]+[，,])\s*(.*)$/);
  if (m && m[2]) return '<em>' + escapeHtml(m[1]) + '</em>' + escapeHtml(m[2]);
  return escapeHtml(raw) + '<em>。</em>';
}
function renderAvatar(settings) {
  const url = safeUrl(settings.avatar_url);
  return '<div class="avatar">' + (url
    ? '<img src="' + escapeHtml(settings.avatar_url) + '" alt="头像" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';" /><div style="display:none;width:100%;height:100%">' + sigilSvg() + '</div>'
    : sigilSvg()) + '</div>';
}

function cmdPanel(settings, posts, projects) {
  const items = [
    { icon: "⌂", label: "首页", sub: "返回概览", href: "/" },
    { icon: "✎", label: "博客", sub: "全部文章", href: "/blog" },
    { icon: "◈", label: "作品集", sub: "精选项目", href: "/projects" },
    { icon: "◉", label: "关于与历程", sub: "时间线与工具箱", href: "/about" },
    { icon: "✉", label: "留言板", sub: "留下你的想法", href: "/guestbook" },
    { icon: "⚙", label: "管理后台", sub: "站点管理", href: "/admin" },
    { icon: "◐", label: "切换深浅主题", sub: "切换并记住偏好", theme: true },
  ];
  for (const p of (posts || []).slice(0, 40)) items.push({ icon: "✎", label: p.title, sub: "博客文章", href: "/blog/" + encodeURIComponent(p.slug) });
  for (const p of (projects || []).slice(0, 40)) items.push({ icon: "◈", label: p.title, sub: "作品集项目", href: "/projects" });
  const data = JSON.stringify(items).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  return String.raw`<div class="cmdk" id="cmdk">
    <div class="cmdk-box">
      <input class="cmdk-input" id="cmdkInput" placeholder="搜索文章、作品或快速跳转…" autocomplete="off" />
      <div class="cmdk-list" id="cmdkList"></div>
    </div>
  </div>
  <script type="application/json" id="cmdkData">${data}</script>`;
}

function layout(title, settings, body, active = "", extra = {}) {
  const navItem = (href, label, key) => '<a href="' + href + '" class="' + (active === key ? "active" : "") + '">' + label + '</a>';
  const cmdk = extra.cmdk || "";
  return String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#080b16" />
<title>${escapeHtml(title)} · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>${STYLE}</style>
</head>
<body>
${extra.progress ? '<div class="progress-bar" id="readProgress"></div>' : ""}
<header class="site-header">
  <div class="wrap nav">
    <a class="brand" href="/">${escapeHtml(settings.site_name)}</a>
    <div class="nav-links">
      ${navItem("/", "首页", "home")}
      ${navItem("/blog", "博客", "blog")}
      ${navItem("/projects", "作品集", "projects")}
      ${navItem("/about", "关于", "about")}
      ${navItem("/guestbook", "留言板", "guestbook")}
      ${navItem("/admin", "管理", "admin")}
      <button class="icon-btn" id="themeToggle" title="切换主题" aria-label="切换深浅主题">◐</button>
      <span class="kbd">Ctrl K</span>
    </div>
  </div>
</header>
<main class="wrap">${body}</main>
<footer><div class="wrap footer-in">
  <span>© ${new Date().getFullYear()} ${escapeHtml(settings.site_name)} · 用好奇心驱动</span>
  <span>Cloudflare Workers + D1 · v${VERSION}</span>
</div></footer>
<div class="toast" id="toast"></div>
${cmdk}
<script>${GLOBAL_JS}</script>
</body>
</html>`;
}
// ---------- 组件 ----------
function projectBadge(p) {
  const t = String(p.tech_stack || "").toLowerCase();
  if (t.includes("wip") || p.status === "wip") return '<span class="badge wip">WIP</span>';
  if (t.includes("open") || t.includes("oss") || p.status === "oss") return '<span class="badge oss">OPEN SOURCE</span>';
  return '<span class="badge live">LIVE</span>';
}
function renderProjectCard(p) {
  const tags = String(p.tech_stack || "").split(",").map((t) => t.trim()).filter(Boolean)
    .filter((t) => !/^(wip|oss|open source)$/i.test(t))
    .slice(0, 4).map((t) => '<span class="chip">' + escapeHtml(t) + '</span>').join("");
  const cover = safeUrl(p.cover_url)
    ? '<img src="' + escapeHtml(p.cover_url) + '" alt="' + escapeHtml(p.title) + '" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';" /><div style="display:none;width:100%;height:100%">' + coverSvg(p.title, p.id) + '</div>'
    : coverSvg(p.title, p.id);
  const links = [
    safeUrl(p.demo_url) ? '<a href="' + escapeHtml(p.demo_url) + '" target="_blank" rel="noopener">在线预览 ↗</a>' : "",
    safeUrl(p.repo_url) ? '<a href="' + escapeHtml(p.repo_url) + '" target="_blank" rel="noopener">源码 ↗</a>' : "",
  ].filter(Boolean).join("");
  return '<article class="pcard" data-detail="' + p.id + '" data-tech="' + escapeHtml(String(p.tech_stack || "").toLowerCase()) + '" data-title="' + escapeHtml(String(p.title || "").toLowerCase()) + '">' +
    '<div class="pcover">' + cover + projectBadge(p) + '</div>' +
    '<div class="pbody"><h3>' + escapeHtml(p.title) + '</h3><p>' + escapeHtml(p.description) + '</p>' +
    (tags ? '<div class="chips">' + tags + '</div>' : "") +
    (links ? '<div class="plinks">' + links + '</div>' : "") + '</div></article>';
}
function renderPostItem(post) {
  return '<article class="post-item"><h3><a href="/blog/' + encodeURIComponent(post.slug) + '">' + escapeHtml(post.title) + '</a></h3>' +
    '<div class="meta">' + escapeHtml((post.created_at || "").slice(0, 10)) + (post.tags ? ' · ' + escapeHtml(post.tags) : "") + ' · 约 ' + estimateReadTime(post.content) + ' 分钟</div>' +
    '<p>' + escapeHtml(post.summary) + '</p></article>';
}
function renderNowCard(items) {
  return '<div class="now-list">' + items.slice(0, 4).map((it) =>
    '<div class="now-item"><div class="ic">' + escapeHtml(it.icon || "◈") + '</div><div class="tx">' + escapeHtml(it.label || "") + '</div><div class="dt">' + escapeHtml(it.detail || "") + '</div></div>'
  ).join("") + '</div>';
}
function renderSkillCard(groups) {
  return groups.map((g) => {
    const color = ["violet", "cyan", "pink", "amber"].includes(g.color) ? g.color : "violet";
    return '<div class="skill-group"><h4><span class="skill-mark ' + color + '"></span>' + escapeHtml(g.name || "") + '</h4>' +
      '<div class="chips">' + (g.items || []).slice(0, 8).map((i) => '<span class="chip">' + escapeHtml(i) + '</span>').join("") + '</div></div>';
  }).join("");
}
function renderStats(postsN, projN, msgN, tagN) {
  const stats = [
    [postsN, "篇文章"], [projN, "个作品"], [msgN, "条留言"], [tagN, "个标签"],
  ];
  return '<div class="stat-grid">' + stats.map((s) =>
    '<div class="stat"><div class="num">' + s[0] + '</div><div class="lbl">' + s[1] + '</div></div>'
  ).join("") + '</div>';
}

// ---------- 首页 ----------
function renderHome(settings, data) {
  const { posts, projects, stats, messages } = data;
  const social = [
    safeUrl(settings.github_url) ? '<a class="cta" href="' + escapeHtml(settings.github_url) + '" target="_blank" rel="noopener">GitHub ↗</a>' : "",
    settings.email ? '<a class="cta" href="mailto:' + escapeHtml(settings.email) + '">邮箱 ✉</a>' : "",
  ].filter(Boolean).join("");
  const statusPills = [
    '<span class="pill"><span class="dot"></span>' + escapeHtml(settings.status_text || "在线") + '</span>',
    settings.location ? '<span class="pill">📍 <b>' + escapeHtml(settings.location) + '</b></span>' : "",
    settings.role ? '<span class="pill">✦ <b>' + escapeHtml(settings.role) + '</b></span>' : "",
  ].filter(Boolean).join("");
  const hero = '<section class="b b-hero reveal"><div class="eyebrow">Hello, world</div>' +
    '<div class="hero-top">' + renderAvatar(settings) + '<div>' +
    (settings.role ? '<div class="pill">' + escapeHtml(settings.role) + '</div>' : "") +
    '<h1 class="hero-title">' + renderHeadline(settings.headline) + '</h1>' +
    '</div></div>' +
    '<p class="hero-desc">' + escapeHtml(settings.bio) + '</p>' +
    '<div class="pill-row">' + statusPills + '</div>' +
    '<div class="cta-row"><a class="cta primary" href="/projects">查看作品集 →</a><a class="cta" href="/guestbook">留言板</a><a class="cta" href="/about">关于我</a>' + social + '</div>' +
    '</section>';
  const statsCard = '<section class="b b-stats reveal"><div class="eyebrow">站点数据</div>' +
    renderStats(stats.posts, stats.projects, stats.messages, stats.tags) + '</section>';
  const nowCard = '<section class="b b-now reveal"><div class="eyebrow">Now · 最近在做</div>' + renderNowCard(settings.now_items) + '</section>';
  const skillCard = '<section class="b b-skills reveal"><div class="eyebrow">技能矩阵</div>' + renderSkillCard(settings.skill_groups) + '</section>';
  const projCard = '<section class="b b-projects reveal"><div class="eyebrow">精选作品</div>' +
    '<div class="grid-projects">' + projects.slice(0, 4).map(renderProjectCard).join("") + '</div>' +
    '<div style="margin-top:16px;"><a class="cta" href="/projects">查看全部作品 →</a></div></section>';
  const sideCard = '<aside class="b b-side reveal">' +
    '<div class="side-card"><div class="eyebrow">最新文章</div>' + (posts.slice(0, 3).map((p) =>
      '<div class="mini-post"><a href="/blog/' + encodeURIComponent(p.slug) + '">' + escapeHtml(p.title) + '</a><div class="m">' + escapeHtml((p.created_at || "").slice(0, 10)) + '</div></div>'
    ).join("") || '<div class="muted">暂无文章</div>') + '<div style="margin-top:12px;"><a href="/blog">全部文章 →</a></div></div>' +
    '<div class="side-card"><div class="eyebrow">访客留言</div>' + (messages.slice(0, 2).map((m) =>
      '<div class="mini-msg"><b>' + escapeHtml(clamp(m.nickname, 12)) + '</b> · ' + escapeHtml(clamp(stripTags(m.message), 46)) + '</div>'
    ).join("") || '<div class="meta">还没有留言，来抢个沙发。</div>') + '<div style="margin-top:12px;"><a href="/guestbook">去留言 →</a></div></div>' +
    '</aside>';
  const blogCard = '<section class="b b-blog reveal"><div class="eyebrow">博客 · 最新动态</div><div class="post-list">' +
    posts.slice(0, 3).map(renderPostItem).join("") + '</div></section>';
  const body = '<div class="bento">' + hero + statsCard + nowCard + skillCard + projCard + sideCard + blogCard + '</div>';
  const cmdk = cmdPanel(settings, posts, projects);
  return layout("首页", settings, body, "home", { cmdk });
}

// ---------- 博客列表 ----------
function renderBlog(settings, posts) {
  const tags = [...new Set(posts.flatMap((p) => String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean)))];
  const clientPosts = posts.map((p) => ({ title: p.title, slug: p.slug, summary: p.summary, tags: p.tags, created_at: p.created_at, read: estimateReadTime(p.content) }));
  const data = JSON.stringify(clientPosts).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const body = String.raw`<h1 class="page-title">博客</h1>
<p class="page-sub">记录思考、实践与那些值得留下的瞬间。</p>
<div class="toolbar"><input class="search" id="searchInput" placeholder="搜索文章标题、摘要或标签…" oninput="filterPosts()" /></div>
<div class="filter-chips" id="tagBar" style="margin-bottom:22px;">
  <button class="filter-chip active" data-tag="" onclick="setTag(this,'')">全部</button>
  ${tags.map((t) => '<button class="filter-chip" data-tag="' + escapeHtml(t) + '" onclick="setTag(this,\'' + escapeHtml(t).replace(/'/g, "\\'") + '\')">' + escapeHtml(t) + '</button>').join("")}
</div>
<div class="post-list" id="postList"></div>
<script type="application/json" id="postsData">${data}</script>
<script>
var ALL_POSTS=JSON.parse(document.getElementById('postsData').textContent);var ACTIVE_TAG='';
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function setTag(el,t){ACTIVE_TAG=t;document.querySelectorAll('#tagBar .filter-chip').forEach(function(x){x.classList.remove('active');});el.classList.add('active');filterPosts();}
function filterPosts(){var q=document.getElementById('searchInput').value.toLowerCase().trim();var list=ALL_POSTS.filter(function(p){var tagOk=!ACTIVE_TAG||String(p.tags||'').split(',').map(function(x){return x.trim();}).indexOf(ACTIVE_TAG)>=0;var s=(p.title+' '+p.summary+' '+p.tags).toLowerCase();return tagOk&&(!q||s.indexOf(q)>=0);});document.getElementById('postList').innerHTML=list.map(function(p){return '<article class="post-item"><h3><a href="/blog/'+encodeURIComponent(p.slug)+'">'+esc(p.title)+'</a></h3><div class="meta">'+esc(String(p.created_at||'').slice(0,10))+(p.tags?' · '+esc(p.tags):'')+' · 约 '+p.read+' 分钟</div><p>'+esc(p.summary)+'</p></article>';}).join('')||'<div class="empty">没有匹配的文章</div>';}
filterPosts();
</script>`;
  return layout("博客", settings, body, "blog");
}
// ---------- 博客详情 ----------
function renderBlogDetail(settings, post, likeCount, prevPost, nextPost) {
  const rendered = renderMarkdown(post.content);
  const read = estimateReadTime(post.content);
  const pn = '<div class="prevnext">' +
    (prevPost ? '<a class="pn" href="/blog/' + encodeURIComponent(prevPost.slug) + '"><div class="l">← 上一篇</div><div class="t">' + escapeHtml(prevPost.title) + '</div></a>' : '<div></div>') +
    (nextPost ? '<a class="pn" href="/blog/' + encodeURIComponent(nextPost.slug) + '"><div class="l">下一篇 →</div><div class="t">' + escapeHtml(nextPost.title) + '</div></a>' : '<div></div>') +
    '</div>';
  const body = String.raw`<div class="progress-bar" id="readProgress" style="position:fixed;"></div>
<a class="cta" href="/blog" style="display:inline-flex;margin-top:30px;">← 返回博客</a>
<div class="article-layout" style="margin-top:20px;">
  <article class="prose">
    <div class="meta">${escapeHtml((post.created_at || "").slice(0, 10))}${post.tags ? ' · ' + escapeHtml(post.tags) : ''} · 约 ${read} 分钟阅读</div>
    <h1>${escapeHtml(post.title)}</h1>
    ${post.summary ? '<p style="color:var(--muted);font-size:1.05rem;">' + escapeHtml(post.summary) + '</p>' : ''}
    <div id="postBody">${rendered.html}</div>
    <div class="like-row">
      <button class="like-btn" id="likeBtn" type="button" data-id="${post.id}"><span class="heart">♡</span> 点赞 <b id="likeCount">${likeCount}</b></button>
      <span class="meta">如果这篇文章对你有帮助，点个赞吧。</span>
    </div>
    ${pn}
  </article>
  ${tocHtml(rendered.toc)}
</div>
<script>
(function(){
  var btn=document.getElementById('likeBtn');if(!btn)return;
  var liked=false;try{liked=localStorage.getItem('liked-post-${post.id}')==='1';}catch(e){}
  if(liked){btn.classList.add('liked');btn.querySelector('.heart').textContent='♥';}
  btn.addEventListener('click',function(){
    if(liked){window.__toast('你已经点过赞啦');return;}
    fetch('/api/posts/${post.id}/like',{method:'POST'}).then(function(r){return r.json();}).then(function(d){
      if(d.ok){liked=true;try{localStorage.setItem('liked-post-${post.id}','1');}catch(e){}
        btn.classList.add('liked');btn.querySelector('.heart').textContent='♥';
        document.getElementById('likeCount').textContent=d.count;window.__toast('感谢点赞！');
      }else{window.__toast(d.error||'点赞失败');}
    }).catch(function(){window.__toast('网络错误');});
  });
})();
</script>`;
  return layout(post.title, settings, body, "blog", { progress: true });
}

// ---------- 作品集 ----------
function renderProjects(settings, projects) {
  const client = projects.map((p) => ({ id: p.id, title: p.title, description: p.description, tech_stack: p.tech_stack, demo_url: p.demo_url, repo_url: p.repo_url, cover_url: p.cover_url, sort_order: p.sort_order }));
  const data = JSON.stringify(client).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const body = String.raw`<h1 class="page-title">作品集</h1>
<p class="page-sub">从想法到落地，每一个项目都是一次认真表达。点击卡片查看详情。</p>
<div class="toolbar"><input class="search" id="projSearch" placeholder="搜索项目名、技术栈或关键词…" oninput="filterProjects()" /></div>
<div class="filter-chips" id="projTags" style="margin-bottom:22px;"></div>
<div class="grid-projects" id="projGrid"></div>
<div class="modal-mask" id="projModal"><div class="modal"><div class="modal-cover" id="mdCover"></div><div class="modal-body" id="mdBody"></div></div></div>
<script type="application/json" id="projectsData">${data}</script>
<script>
var PROJECTS=JSON.parse(document.getElementById('projectsData').textContent);var PTAG='';
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function badge(t){t=(t||'').toLowerCase();if(t.indexOf('wip')>=0)return '<span class="badge wip">WIP</span>';if(t.indexOf('open')>=0||t.indexOf('oss')>=0)return '<span class="badge oss">OPEN SOURCE</span>';return '<span class="badge live">LIVE</span>';}
function cover(t,id){var h=2166136261;var s=String(t||'')+'|'+id;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}h=h>>>0;var pal=[['#7c3aed','#22d3ee'],['#ec4899','#f59e0b'],['#0ea5e9','#8b5cf6'],['#14b8a6','#a3e635']];var p=pal[h%pal.length];var gid='mg'+(h%99999);return '<svg class="gen-cover" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+p[0]+'"/><stop offset="1" stop-color="'+p[1]+'"/></linearGradient></defs><rect width="400" height="160" fill="url(#'+gid+')"/><circle cx="200" cy="80" r="'+(34+h%30)+'" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="2"/><circle cx="200" cy="80" r="'+(64+h%24)+'" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5"/><path d="M0 130 Q 100 80 200 130 T 400 130" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/></svg>';}
function tagsOf(t){return String(t||'').split(',').map(function(x){return x.trim();}).filter(function(x){return x&&!/^(wip|oss|open source)$/i.test(x);});}
function render(){
  var q=document.getElementById('projSearch').value.toLowerCase().trim();
  var list=PROJECTS.filter(function(p){var ok=!PTAG||tagsOf(p.tech_stack).indexOf(PTAG)>=0;var s=(p.title+' '+p.description+' '+p.tech_stack).toLowerCase();return ok&&(!q||s.indexOf(q)>=0);});
  document.getElementById('projGrid').innerHTML=list.map(function(p){var tags=tagsOf(p.tech_stack).slice(0,4).map(function(t){return '<span class="chip">'+esc(t)+'</span>';}).join('');
    return '<article class="pcard" data-open="'+p.id+'"><div class="pcover">'+(p.cover_url?'<img src="'+esc(p.cover_url)+'" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';"/><div style="display:none;width:100%;height:100%">'+cover(p.title,p.id)+'</div>':cover(p.title,p.id))+badge(p.tech_stack)+'</div><div class="pbody"><h3>'+esc(p.title)+'</h3><p>'+esc(p.description)+'</p>'+(tags?'<div class="chips">'+tags+'</div>':'')+'</div></article>';
  }).join('')||'<div class="empty">没有匹配的项目</div>';
}
function buildTags(){var all=[];PROJECTS.forEach(function(p){tagsOf(p.tech_stack).forEach(function(t){if(all.indexOf(t)<0)all.push(t);});});document.getElementById('projTags').innerHTML='<button class="filter-chip active" data-tag="" onclick="setPTag(this,\'\')">全部</button>'+all.slice(0,18).map(function(t){return '<button class="filter-chip" data-tag="'+esc(t)+'" onclick="setPTag(this,\''+esc(t).replace(/'/g,"\\\\'")+'\')">'+esc(t)+'</button>';}).join('');}
function setPTag(el,t){PTAG=t;document.querySelectorAll('#projTags .filter-chip').forEach(function(x){x.classList.remove('active');});el.classList.add('active');render();}
function openModal(id){var p=PROJECTS.find(function(x){return x.id===id;});if(!p)return;
  document.getElementById('mdCover').innerHTML=p.cover_url?'<img src="'+esc(p.cover_url)+'" alt=""/>':cover(p.title,p.id);
  var links='';if(p.demo_url)links+='<a class="cta primary" href="'+esc(p.demo_url)+'" target="_blank" rel="noopener">在线预览 ↗</a>';if(p.repo_url)links+='<a class="cta" href="'+esc(p.repo_url)+'" target="_blank" rel="noopener">查看源码 ↗</a>';
  document.getElementById('mdBody').innerHTML='<div class="eyebrow">项目详情</div><h2>'+esc(p.title)+'</h2><p style="color:var(--muted)">'+esc(p.description)+'</p><div class="chips" style="margin:16px 0;">'+tagsOf(p.tech_stack).map(function(t){return '<span class="chip">'+esc(t)+'</span>';}).join('')+'</div><div class="cta-row">'+links+'</div>';
  document.getElementById('projModal').classList.add('open');}
document.getElementById('projModal').addEventListener('click',function(e){if(e.target===this)this.classList.remove('open');});
document.addEventListener('keydown',function(e){if(e.key==='Escape')document.getElementById('projModal').classList.remove('open');});
document.getElementById('projGrid').addEventListener('click',function(e){var c=e.target.closest('[data-open]');if(!c)return;if(e.target.closest('a'))return;openModal(Number(c.getAttribute('data-open')));});
buildTags();render();
</script>`;
  return layout("作品集", settings, body, "projects");
}

// ---------- 关于 ----------
function renderAbout(settings) {
  const tl = (settings.timeline_items || []).map((it) =>
    '<div class="tl-item"><span class="tl-date">' + escapeHtml(it.date || "") + '</span>' + (it.tag ? '<span class="tl-tag">' + escapeHtml(it.tag) + '</span>' : "") +
    '<div class="tl-title">' + escapeHtml(it.title || "") + '</div><div class="tl-desc">' + escapeHtml(it.desc || "") + '</div></div>'
  ).join("");
  const tools = (settings.toolkit_items || []).map((it) =>
    '<a class="tool-card" href="' + escapeHtml(safeUrl(it.url) || "#") + '" target="_blank" rel="noopener"><div class="tool-ic">' + escapeHtml(it.icon || "◈") + '</div><div><h4>' + escapeHtml(it.name || "") + '</h4><p>' + escapeHtml(it.desc || "") + '</p></div></a>'
  ).join("");
  const body = '<h1 class="page-title">关于与历程</h1><p class="page-sub">一点点来认识我：我是谁、走过哪些路、日常用什么工具。</p>' +
    '<section class="b reveal" style="margin-bottom:20px;"><div class="eyebrow">自我介绍</div>' +
    '<div style="display:flex;gap:22px;align-items:flex-start;flex-wrap:wrap;">' + renderAvatar(settings) +
    '<div style="flex:1;min-width:240px;"><h2 style="margin:0 0 8px;">' + escapeHtml(settings.role || settings.headline) + '</h2>' +
    '<p style="color:var(--muted);margin:0 0 14px;">' + escapeHtml(settings.bio) + '</p>' +
    '<div class="chips">' + String(settings.skills || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => '<span class="chip">' + escapeHtml(s) + '</span>').join("") + '</div></div></div></section>' +
    '<section class="b reveal" style="margin-bottom:20px;"><div class="eyebrow">经历时间线</div><div class="timeline">' + tl + '</div></section>' +
    '<section class="b reveal"><div class="eyebrow">Uses & Links · 常用工具箱</div><div class="tool-grid">' + tools + '</div></section>';
  return layout("关于与历程", settings, body, "about");
}

// ---------- 留言板 ----------
function renderGuestbook(settings, messages) {
  const list = messages.map((m) => {
    const initials = escapeHtml(clamp(m.nickname || "?", 1).toUpperCase());
    const site = safeUrl(m.website)
      ? '<div class="gb-site"><a href="' + escapeHtml(m.website) + '" target="_blank" rel="noopener">' + escapeHtml(m.website) + ' ↗</a></div>' : "";
    return '<div class="gb-item"><div class="gb-head"><div class="gb-avatar">' + initials + '</div><div><div class="gb-name">' + escapeHtml(m.nickname) + '</div><div class="gb-time">' + escapeHtml((m.created_at || "").replace("T", " ").slice(0, 16)) + '</div></div></div>' +
      '<div class="gb-msg">' + escapeHtml(m.message) + '</div>' + site + '</div>';
  }).join("");
  const body = String.raw`<h1 class="page-title">留言板</h1>
<p class="page-sub">留下一句话、一个想法，或只是打个招呼。你的痕迹会留在这里。</p>
<section class="b reveal">
  <div class="eyebrow">写下留言</div>
  <form class="gb-form" id="gbForm">
    <input class="search" id="gbNick" placeholder="你的昵称 *" maxlength="24" required />
    <textarea class="search" id="gbMsg" placeholder="想说的话… *" maxlength="500" style="min-height:110px;resize:vertical;" required></textarea>
    <input class="search" id="gbWeb" placeholder="个人网站（可选）" maxlength="120" />
    <div><button class="cta primary" type="submit">发布留言</button> <span class="meta" id="gbHint">昵称 2–24 字，内容 2–500 字</span></div>
  </form>
</section>
<div class="gb-list" id="gbList">${list || '<div class="empty">还没有留言，来抢个沙发吧。</div>'}</div>
<script>
(function(){
  var form=document.getElementById('gbForm');
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  form.addEventListener('submit',function(e){e.preventDefault();
    var nick=document.getElementById('gbNick').value.trim();var msg=document.getElementById('gbMsg').value.trim();var web=document.getElementById('gbWeb').value.trim();
    if(nick.length<2||nick.length>24){window.__toast('昵称需 2–24 字');return;}
    if(msg.length<2||msg.length>500){window.__toast('内容需 2–500 字');return;}
    var btn=form.querySelector('button[type=submit]');btn.disabled=true;btn.textContent='发布中…';
    fetch('/api/guestbook',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:nick,message:msg,website:web})})
      .then(function(r){return r.json().then(function(d){return {s:r.status,d:d};});})
      .then(function(x){if(x.s===201){window.__toast('留言发布成功');form.reset();setTimeout(function(){location.reload();},700);}else{window.__toast(x.d.error||'发布失败');btn.disabled=false;btn.textContent='发布留言';}})
      .catch(function(){window.__toast('网络错误');btn.disabled=false;btn.textContent='发布留言';});
  });
})();
</script>`;
  return layout("留言板", settings, body, "guestbook");
}
// ---------- 后台 ----------
function renderAdmin(settings) {
  return String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>后台管理 · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>
${STYLE}
.tabs{display:flex;gap:8px;margin:20px 0;flex-wrap:wrap;}
.btn{background:linear-gradient(120deg,var(--accent),var(--accent2));color:#0b0d18;border:0;padding:9px 16px;border-radius:11px;font-weight:700;cursor:pointer;font-size:.9rem;}
.btn:hover{filter:brightness(1.08);}
.btn.secondary{background:rgba(148,163,220,.08);color:var(--text);border:1px solid var(--border);}
.btn.danger{background:transparent;color:var(--danger);border:1px solid var(--danger);}
.btn.sm{padding:5px 11px;font-size:.8rem;}
.panel{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:22px;margin-bottom:18px;}
.panel h3{margin:0 0 14px;}
label{display:block;font-size:.86rem;color:var(--muted);margin:12px 0 5px;}
input,textarea,select{width:100%;background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-family:inherit;font-size:.94rem;}
input:focus,textarea:focus{outline:none;border-color:var(--border-hi);}
textarea{min-height:150px;font-family:ui-monospace,Menlo,monospace;line-height:1.6;}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);}
.item:last-child{border-bottom:0;}
.actions{display:flex;gap:8px;flex-wrap:wrap;}
.hidden{display:none!important;}
.preview{border:1px solid var(--border);border-radius:12px;padding:14px;background:var(--bg2);margin-top:12px;min-height:70px;}
.edit-row{display:grid;gap:8px;padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:rgba(148,163,220,.04);}
.edit-row .row>div{min-width:0;}
.subhead{display:flex;justify-content:space-between;align-items:center;margin:18px 0 8px;}
.subhead h4{margin:0;font-size:.95rem;}
@media(max-width:760px){.row{grid-template-columns:1fr;}}
</style>
</head>
<body>
<div class="wrap" style="padding-top:26px;">
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-bottom:1px solid var(--border);padding-bottom:14px;">
    <div style="font-size:1.2rem;font-weight:700;">后台管理 · <a href="/">返回前台 ↗</a></div>
    <button class="btn secondary hidden" id="logoutBtn" onclick="logout()">退出登录</button>
  </div>
  <div id="loginBox" class="panel" style="max-width:420px;margin:70px auto;">
    <h3>管理员登录</h3>
    <label>密码（ADMIN_PASSWORD）</label>
    <input id="pwdInput" type="password" placeholder="输入后台密码" onkeydown="if(event.key==='Enter')login()"/>
    <div style="margin-top:14px;"><button class="btn" onclick="login()">登录</button></div>
    <p id="loginMsg" style="color:var(--danger);font-size:.88rem;"></p>
  </div>
  <div id="appBox" class="hidden">
    <div class="tabs">
      <button class="btn" onclick="showTab('posts')">博客</button>
      <button class="btn secondary" onclick="showTab('projects')">作品集</button>
      <button class="btn secondary" onclick="showTab('guestbook')">留言板</button>
      <button class="btn secondary" onclick="showTab('profile')">个人档案</button>
      <button class="btn secondary" onclick="showTab('settings')">站点设置</button>
    </div>

    <section id="tab-posts">
      <div class="panel">
        <h3 id="postFormTitle">新建文章</h3>
        <input type="hidden" id="postId"/>
        <div class="row">
          <div><label>标题</label><input id="postTitle"/></div>
          <div><label>Slug（留空自动生成）</label><input id="postSlug"/></div>
        </div>
        <div class="row">
          <div><label>标签（逗号分隔）</label><input id="postTags"/></div>
          <div><label>状态</label><select id="postPub"><option value="1">已发布</option><option value="0">草稿</option></select></div>
        </div>
        <label>摘要</label><input id="postSummary"/>
        <label>正文（Markdown）</label><textarea id="postContent" oninput="renderPreview()" placeholder="# 标题..."></textarea>
        <div class="actions" style="margin-top:12px;">
          <button class="btn" onclick="savePost()">保存文章</button>
          <button class="btn secondary" onclick="resetPostForm()">重置</button>
          <button class="btn secondary" onclick="togglePreview()">预览</button>
        </div>
        <div id="previewBox" class="preview hidden"><div class="meta">实时预览</div><div id="previewContent" class="prose"></div></div>
      </div>
      <div class="panel"><h3>全部文章</h3><div id="postList"></div></div>
    </section>

    <section id="tab-projects" class="hidden">
      <div class="panel">
        <h3 id="projFormTitle">新建作品</h3>
        <input type="hidden" id="projId"/>
        <div class="row">
          <div><label>项目名称</label><input id="projTitle"/></div>
          <div><label>技术栈（逗号分隔，可写 wip / open source）</label><input id="projTech"/></div>
        </div>
        <label>简介</label><input id="projDesc"/>
        <div class="row">
          <div><label>预览 URL</label><input id="projDemo"/></div>
          <div><label>源码 URL</label><input id="projRepo"/></div>
        </div>
        <div class="row">
          <div><label>封面 URL（可选，留空用程序化 SVG）</label><input id="projCover"/></div>
          <div><label>排序（越小越前）</label><input id="projOrder" type="number" value="0"/></div>
        </div>
        <div class="actions" style="margin-top:12px;"><button class="btn" onclick="saveProject()">保存作品</button><button class="btn secondary" onclick="resetProjForm()">重置</button></div>
      </div>
      <div class="panel"><h3>全部作品</h3><div id="projList"></div></div>
    </section>

    <section id="tab-guestbook" class="hidden">
      <div class="panel"><h3>留言管理</h3><div id="gbAdminList"></div><div class="actions" style="margin-top:14px;"><button class="btn secondary" onclick="loadGuestbook()">刷新列表</button></div></div>
    </section>

    <section id="tab-profile" class="hidden">
      <div class="panel">
        <h3>个人档案（可视化编辑）</h3>
        <div class="subhead"><h4>状态文案 · Now / 技能 / 时间线 / 工具箱</h4><button class="btn sm secondary" onclick="loadProfile()">从服务器重新载入</button></div>
        <label>状态文案</label><input id="pfStatus" placeholder="在线 · 正在创造"/>

        <div class="subhead"><h4>Now · 最近在做</h4><button class="btn sm secondary" onclick="addRow('nowWrap',rowNow)">+ 添加</button></div>
        <div id="nowWrap"></div>

        <div class="subhead"><h4>技能矩阵</h4><button class="btn sm secondary" onclick="addRow('skillWrap',rowSkill)">+ 添加分组</button></div>
        <div id="skillWrap"></div>

        <div class="subhead"><h4>经历时间线</h4><button class="btn sm secondary" onclick="addRow('tlWrap',rowTl)">+ 添加节点</button></div>
        <div id="tlWrap"></div>

        <div class="subhead"><h4>工具箱</h4><button class="btn sm secondary" onclick="addRow('toolWrap',rowTool)">+ 添加工具</button></div>
        <div id="toolWrap"></div>

        <div class="actions" style="margin-top:18px;"><button class="btn" onclick="saveProfile()">保存档案</button><span id="pfMsg" class="meta"></span></div>
      </div>
    </section>

    <section id="tab-settings" class="hidden">
      <div class="panel">
        <h3>站点设置</h3>
        <div class="row"><div><label>站点名称</label><input id="setSiteName"/></div><div><label>主页大标题</label><input id="setHeadline"/></div></div>
        <div class="row"><div><label>个人定位</label><input id="setRole"/></div><div><label>所在地</label><input id="setLocation"/></div></div>
        <label>个人简介</label><textarea id="setBio" style="min-height:80px;"></textarea>
        <label>技能标签（逗号分隔，首页 Hero 展示）</label><input id="setSkills"/>
        <div class="row"><div><label>头像 URL（留空显示 SVG 徽标）</label><input id="setAvatar"/></div><div><label>GitHub 链接</label><input id="setGithub"/></div></div>
        <label>联系邮箱</label><input id="setEmail"/>
        <div class="actions" style="margin-top:14px;"><button class="btn" onclick="saveSettings()">保存设置</button><span id="setMsg" class="meta"></span></div>
      </div>
    </section>
  </div>
</div>
<script>
var postsCache=[],projectsCache=[],profile={now_items:[],skill_groups:[],timeline_items:[],toolkit_items:[]};
async function apiReq(url,opts){opts=opts||{};opts.headers=Object.assign({'Content-Type':'application/json'},opts.headers||{});var res=await fetch(url,opts);var d=await res.json().catch(function(){return{};});if(!res.ok)throw new Error(d.error||'请求失败');return d;}
async function init(){try{var me=await apiReq('/api/auth/me');if(me.authenticated)showApp();}catch(e){}}
async function login(){try{await apiReq('/api/auth/login',{method:'POST',body:JSON.stringify({password:document.getElementById('pwdInput').value})});showApp();}catch(e){document.getElementById('loginMsg').textContent=e.message;}}
async function logout(){await apiReq('/api/auth/logout',{method:'POST'});location.reload();}
async function showApp(){document.getElementById('loginBox').classList.add('hidden');document.getElementById('appBox').classList.remove('hidden');document.getElementById('logoutBtn').classList.remove('hidden');await Promise.all([loadPosts(),loadProjects(),loadGuestbook(),loadSettings(),loadProfile()]);}
function showTab(n){['posts','projects','guestbook','profile','settings'].forEach(function(t){document.getElementById('tab-'+t).classList.toggle('hidden',t!==n);});}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function mdPreview(md){var t=String(md||'').replace(/\r\n/g,'\n');var bs=[];t=t.replace(/\x60\x60\x60([a-zA-Z0-9_-]*)\n([\s\S]*?)\x60\x60\x60/g,function(_,l,c){bs.push('<pre>'+esc(c.trimEnd())+'</pre>');return '@@C'+(bs.length-1)+'@@';});var inl=function(s){return esc(s).replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');};var o=[];t.split('\n').forEach(function(line){if(/^@@C\d+@@$/.test(line.trim())){o.push(line.trim());return;}var h=line.match(/^(#{1,3})\s+(.*)$/);if(h){o.push('<h'+h[1].length+'>'+inl(h[2])+'</h'+h[1].length+'>');return;}if(/^>\s?/.test(line)){o.push('<blockquote>'+inl(line.replace(/^>\s?/,''))+'</blockquote>');return;}if(/^[-*]\s+/.test(line)){o.push('<li>'+inl(line.replace(/^[-*]\s+/,''))+'</li>');return;}if(line.trim())o.push('<p>'+inl(line)+'</p>');});return o.join('\n').replace(/@@C(\d+)@@/g,function(_,i){return bs[Number(i)]||'';});}
function togglePreview(){document.getElementById('previewBox').classList.toggle('hidden');}
function renderPreview(){document.getElementById('previewContent').innerHTML=mdPreview(document.getElementById('postContent').value);}
async function loadPosts(){var d=await apiReq('/api/posts?all=1');postsCache=d.posts;document.getElementById('postList').innerHTML=postsCache.map(function(p){return '<div class="item"><div><strong>'+esc(p.title)+'</strong> <span class="meta">['+(p.published?'已发布':'草稿')+']</span><div class="meta">/'+esc(p.slug)+'</div></div><div class="actions"><button class="btn sm secondary" onclick="editPost('+p.id+')">编辑</button><button class="btn sm danger" onclick="deletePost('+p.id+')">删除</button></div></div>';}).join('')||'<div class="meta">暂无文章</div>';}
function editPost(id){var p=postsCache.find(function(x){return x.id===id;});if(!p)return;document.getElementById('postFormTitle').textContent='编辑文章 #'+id;var m={postId:p.id,postTitle:p.title,postSlug:p.slug,postTags:p.tags,postSummary:p.summary,postContent:p.content};Object.keys(m).forEach(function(k){document.getElementById(k).value=m[k];});document.getElementById('postPub').value=String(p.published);renderPreview();window.scrollTo({top:0,behavior:'smooth'});}
function resetPostForm(){document.getElementById('postFormTitle').textContent='新建文章';['postId','postTitle','postSlug','postTags','postSummary','postContent'].forEach(function(id){document.getElementById(id).value='';});document.getElementById('postPub').value='1';document.getElementById('previewContent').innerHTML='';}
async function savePost(){var id=document.getElementById('postId').value;var p={title:document.getElementById('postTitle').value,slug:document.getElementById('postSlug').value,tags:document.getElementById('postTags').value,published:Number(document.getElementById('postPub').value),summary:document.getElementById('postSummary').value,content:document.getElementById('postContent').value};try{await apiReq(id?'/api/posts/'+id:'/api/posts',{method:id?'PUT':'POST',body:JSON.stringify(p)});resetPostForm();await loadPosts();window.__toast('已保存');}catch(e){alert(e.message);}}
async function deletePost(id){if(!confirm('确认删除？'))return;await apiReq('/api/posts/'+id,{method:'DELETE'});await loadPosts();}
async function loadProjects(){var d=await apiReq('/api/projects');projectsCache=d.projects;document.getElementById('projList').innerHTML=projectsCache.map(function(p){return '<div class="item"><div><strong>'+esc(p.title)+'</strong><div class="meta">'+esc(p.tech_stack||'')+' · 排序 '+p.sort_order+'</div></div><div class="actions"><button class="btn sm secondary" onclick="editProject('+p.id+')">编辑</button><button class="btn sm danger" onclick="deleteProject('+p.id+')">删除</button></div></div>';}).join('')||'<div class="meta">暂无作品</div>';}
function editProject(id){var p=projectsCache.find(function(x){return x.id===id;});if(!p)return;document.getElementById('projFormTitle').textContent='编辑作品 #'+id;var m={projId:p.id,projTitle:p.title,projTech:p.tech_stack,projDesc:p.description,projDemo:p.demo_url,projRepo:p.repo_url,projCover:p.cover_url,projOrder:p.sort_order};Object.keys(m).forEach(function(k){document.getElementById(k).value=m[k];});window.scrollTo({top:0,behavior:'smooth'});}
function resetProjForm(){document.getElementById('projFormTitle').textContent='新建作品';['projId','projTitle','projTech','projDesc','projDemo','projRepo','projCover'].forEach(function(id){document.getElementById(id).value='';});document.getElementById('projOrder').value='0';}
async function saveProject(){var id=document.getElementById('projId').value;var p={title:document.getElementById('projTitle').value,tech_stack:document.getElementById('projTech').value,description:document.getElementById('projDesc').value,demo_url:document.getElementById('projDemo').value,repo_url:document.getElementById('projRepo').value,cover_url:document.getElementById('projCover').value,sort_order:Number(document.getElementById('projOrder').value||0)};try{await apiReq(id?'/api/projects/'+id:'/api/projects',{method:id?'PUT':'POST',body:JSON.stringify(p)});resetProjForm();await loadProjects();window.__toast('已保存');}catch(e){alert(e.message);}}
async function deleteProject(id){if(!confirm('确认删除？'))return;await apiReq('/api/projects/'+id,{method:'DELETE'});await loadProjects();}
async function loadGuestbook(){var d=await apiReq('/api/guestbook');document.getElementById('gbAdminList').innerHTML=d.messages.map(function(m){var web=m.website?' · <a href="'+esc(m.website)+'" target="_blank" rel="noopener">网站 ↗</a>':'';return '<div class="item"><div><strong>'+esc(m.nickname)+'</strong> <span class="meta">'+esc(String(m.created_at||'').slice(0,16))+'</span><div class="meta">'+esc(m.message)+web+'</div></div><button class="btn sm danger" onclick="delMsg('+m.id+')">删除</button></div>';}).join('')||'<div class="meta">暂无留言</div>';}
async function delMsg(id){if(!confirm('确认删除这条留言？'))return;await apiReq('/api/guestbook/'+id,{method:'DELETE'});await loadGuestbook();}

function rowNow(){return '<div class="edit-row"><div class="row"><div><label>图标</label><input class="f-icon" value="◈"/></div><div><label>内容</label><input class="f-label"/></div></div><label>备注</label><input class="f-detail"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">删除项</button></div></div>';}
function rowSkill(){return '<div class="edit-row"><div class="row"><div><label>分组名</label><input class="f-name"/></div><div><label>颜色(violet/cyan/pink/amber)</label><input class="f-color" value="violet"/></div></div><label>技能（逗号分隔）</label><input class="f-items"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">删除分组</button></div></div>';}
function rowTl(){return '<div class="edit-row"><div class="row"><div><label>时间</label><input class="f-date"/></div><div><label>标签</label><input class="f-tag"/></div></div><label>标题</label><input class="f-title"/><label>描述</label><input class="f-desc"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">删除节点</button></div></div>';}
function rowTool(){return '<div class="edit-row"><div class="row"><div><label>图标</label><input class="f-icon" value="◈"/></div><div><label>名称</label><input class="f-name"/></div></div><label>描述</label><input class="f-desc"/><label>网址</label><input class="f-url"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">删除工具</button></div></div>';}
function addRow(wrapId,fn){document.getElementById(wrapId).insertAdjacentHTML('beforeend',fn());}
function fillRows(wrapId,items,fn,mapper){var w=document.getElementById(wrapId);w.innerHTML='';(items||[]).forEach(function(it){w.insertAdjacentHTML('beforeend',fn());var row=w.lastElementChild;Object.keys(mapper).forEach(function(k){var el=row.querySelector('.'+k);if(el)el.value=it[mapper[k]]==null?'':it[mapper[k]];});});}
async function loadProfile(){var s=await apiReq('/api/settings');document.getElementById('pfStatus').value=s.status_text||'';profile={now_items:s.now_items,skill_groups:s.skill_groups,timeline_items:s.timeline_items,toolkit_items:s.toolkit_items};fillRows('nowWrap',profile.now_items,rowNow,{'f-icon':'icon','f-label':'label','f-detail':'detail'});fillRows('skillWrap',profile.skill_groups,rowSkill,{'f-name':'name','f-color':'color','f-items':'items'});var sw=document.getElementById('skillWrap');Array.from(sw.querySelectorAll('.f-items')).forEach(function(el,i){var g=profile.skill_groups[i];if(g&&Array.isArray(g.items))el.value=g.items.join(',');});fillRows('tlWrap',profile.timeline_items,rowTl,{'f-date':'date','f-tag':'tag','f-title':'title','f-desc':'desc'});fillRows('toolWrap',profile.toolkit_items,rowTool,{'f-icon':'icon','f-name':'name','f-desc':'desc','f-url':'url'});}
function readRows(wrapId,mapper){return Array.from(document.querySelectorAll('#'+wrapId+' .edit-row')).map(function(row){var o={};Object.keys(mapper).forEach(function(k){var el=row.querySelector('.'+k);o[mapper[k]]=el?el.value:'';});return o;});}
async function saveProfile(){
  var now=readRows('nowWrap',{'f-icon':'icon','f-label':'label','f-detail':'detail'}).filter(function(x){return x.label;});
  var skills=readRows('skillWrap',{'f-name':'name','f-color':'color','f-items':'items'}).filter(function(x){return x.name;}).map(function(x){return {name:x.name,color:x.color||'violet',items:String(x.items||'').split(',').map(function(s){return s.trim();}).filter(Boolean)};});
  var tl=readRows('tlWrap',{'f-date':'date','f-tag':'tag','f-title':'title','f-desc':'desc'}).filter(function(x){return x.title;});
  var tools=readRows('toolWrap',{'f-icon':'icon','f-name':'name','f-desc':'desc','f-url':'url'}).filter(function(x){return x.name;});
  await apiReq('/api/settings',{method:'PUT',body:JSON.stringify({status_text:document.getElementById('pfStatus').value,now_items:JSON.stringify(now),skill_groups:JSON.stringify(skills),timeline_items:JSON.stringify(tl),toolkit_items:JSON.stringify(tools)})});
  var m=document.getElementById('pfMsg');m.textContent='已保存';setTimeout(function(){m.textContent='';},2000);window.__toast('档案已保存');
}
async function loadSettings(){var s=await apiReq('/api/settings');var map={setSiteName:'site_name',setHeadline:'headline',setRole:'role',setLocation:'location',setBio:'bio',setSkills:'skills',setAvatar:'avatar_url',setGithub:'github_url',setEmail:'email'};Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el)el.value=s[map[id]]||'';});}
async function saveSettings(){var s={site_name:document.getElementById('setSiteName').value,headline:document.getElementById('setHeadline').value,role:document.getElementById('setRole').value,location:document.getElementById('setLocation').value,bio:document.getElementById('setBio').value,skills:document.getElementById('setSkills').value,avatar_url:document.getElementById('setAvatar').value,github_url:document.getElementById('setGithub').value,email:document.getElementById('setEmail').value};await apiReq('/api/settings',{method:'PUT',body:JSON.stringify(s)});var m=document.getElementById('setMsg');m.textContent='已保存';setTimeout(function(){m.textContent='';},2000);}
init();
</script>
</body>
</html>`;
}
// ---------- 路由 ----------
async function collectTagCount(env) {
  const { results } = await env.DB.prepare("SELECT tags FROM posts WHERE published = 1 LIMIT ?").bind(LIMIT_POSTS).all();
  const set = new Set();
  for (const r of results || []) for (const t of String(r.tags || "").split(",")) { const v = t.trim(); if (v) set.add(v); }
  return set.size;
}

export default {
  async fetch(request, env) {
    if (!env.DB) return html('<div class="wrap"><h2>尚未绑定数据库</h2><p>请在 Cloudflare Worker 的 Settings → Bindings 中添加 D1 Database，变量名填 <b>DB</b>。</p></div>', 500, CACHE_PRIVATE);
    await ensureSchema(env);
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const priv = { "Cache-Control": CACHE_PRIVATE };

    try {
      // ===== 鉴权 =====
      if (path === "/api/auth/login" && method === "POST") {
        if (!env.ADMIN_PASSWORD) return json({ error: "尚未设置 ADMIN_PASSWORD，请在 Worker Settings → Secrets 中添加" }, 500, priv);
        const body = await request.json().catch(() => ({}));
        if (!(await verifyPassword(body.password || "", env.ADMIN_PASSWORD))) return json({ error: "密码错误" }, 401, priv);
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

      // ===== 设置 =====
      if (path === "/api/settings" && method === "GET") return json(await getSettings(env), 200, priv);
      if (path === "/api/settings" && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        const body = await request.json().catch(() => ({}));
        const stmts = SETTINGS_KEYS.filter((k) => typeof body[k] === "string").map((k) =>
          env.DB.prepare("INSERT INTO site_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k, body[k].trim())
        );
        if (stmts.length) await env.DB.batch(stmts);
        return json(await getSettings(env), 200, priv);
      }

      // ===== 文章 =====
      if (path === "/api/posts" && method === "GET") {
        const includeAll = url.searchParams.get("all") === "1" && (await isAuthed(request, env));
        const q = includeAll ? "SELECT * FROM posts ORDER BY created_at DESC,id DESC LIMIT ?" : "SELECT * FROM posts WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT ?";
        const { results } = await env.DB.prepare(q).bind(LIMIT_POSTS).all();
        return json({ posts: results || [] }, 200, { "Cache-Control": includeAll ? CACHE_PRIVATE : CACHE_PUBLIC });
      }
      if (path === "/api/posts" && method === "POST") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        const b = await request.json().catch(() => ({}));
        const title = String(b.title || "").trim();
        if (!title) return json({ error: "标题不能为空" }, 400, priv);
        const slug = slugify(b.slug || title);
        try {
          const r = await env.DB.prepare("INSERT INTO posts (slug,title,summary,content,tags,published) VALUES (?,?,?,?,?,?)")
            .bind(slug, title, String(b.summary || "").trim(), String(b.content || ""), String(b.tags || "").trim(), b.published === 0 ? 0 : 1).run();
          return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(r.meta.last_row_id).first() }, 201, priv);
        } catch { return json({ error: "创建失败（slug 可能重复）" }, 400, priv); }
      }
      const postIdMatch = path.match(/^\/api\/posts\/(\d+)$/);
      if (postIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        const id = Number(postIdMatch[1]);
        const ex = await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(id).first();
        if (!ex) return json({ error: "文章不存在" }, 404, priv);
        const b = await request.json().catch(() => ({}));
        await env.DB.prepare("UPDATE posts SET slug=?,title=?,summary=?,content=?,tags=?,published=?,updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=?")
          .bind(slugify(b.slug ?? ex.slug), String(b.title ?? ex.title).trim(), String(b.summary ?? ex.summary).trim(), b.content ?? ex.content, String(b.tags ?? ex.tags).trim(), b.published === undefined ? ex.published : (b.published ? 1 : 0), id).run();
        return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(id).first() }, 200, priv);
      }
      if (postIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        await env.DB.prepare("DELETE FROM posts WHERE id=?").bind(Number(postIdMatch[1])).run();
        return json({ ok: true }, 200, priv);
      }
      const likeMatch = path.match(/^\/api\/posts\/(\d+)\/like$/);
      if (likeMatch && method === "POST") {
        const id = Number(likeMatch[1]);
        const ex = await env.DB.prepare("SELECT id FROM posts WHERE id=?").bind(id).first();
        if (!ex) return json({ error: "文章不存在" }, 404, priv);
        const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
        const key = "like:" + id + ":" + hashStr(ip);
        const dup = await env.DB.prepare("SELECT token FROM sessions WHERE token=?").bind(key).first();
        if (dup) return json({ ok: false, error: "你已经点过赞啦" }, 429, priv);
        await env.DB.prepare("INSERT INTO sessions (token,expires_at) VALUES (?,?)").bind(key, Math.floor(Date.now() / 1000) + 86400).run().catch(() => {});
        await env.DB.prepare("INSERT INTO post_likes (post_id,count) VALUES (?,1) ON CONFLICT(post_id) DO UPDATE SET count=count+1").bind(id).run();
        const row = await env.DB.prepare("SELECT count FROM post_likes WHERE post_id=?").bind(id).first();
        return json({ ok: true, count: row ? row.count : 1 }, 200, priv);
      }

      // ===== 作品 =====
      if (path === "/api/projects" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
        return json({ projects: results || [] }, 200, { "Cache-Control": CACHE_PUBLIC });
      }
      if (path === "/api/projects" && method === "POST") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        const b = await request.json().catch(() => ({}));
        const title = String(b.title || "").trim();
        if (!title) return json({ error: "项目名称不能为空" }, 400, priv);
        const r = await env.DB.prepare("INSERT INTO projects (title,description,tech_stack,demo_url,repo_url,cover_url,featured,sort_order) VALUES (?,?,?,?,?,?,?,?)")
          .bind(title, String(b.description || "").trim(), String(b.tech_stack || "").trim(), String(b.demo_url || "").trim(), String(b.repo_url || "").trim(), String(b.cover_url || "").trim(), b.featured === 0 ? 0 : 1, Number(b.sort_order ?? 0)).run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(r.meta.last_row_id).first() }, 201, priv);
      }
      const projIdMatch = path.match(/^\/api\/projects\/(\d+)$/);
      if (projIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        const id = Number(projIdMatch[1]);
        const ex = await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(id).first();
        if (!ex) return json({ error: "项目不存在" }, 404, priv);
        const b = await request.json().catch(() => ({}));
        await env.DB.prepare("UPDATE projects SET title=?,description=?,tech_stack=?,demo_url=?,repo_url=?,cover_url=?,featured=?,sort_order=? WHERE id=?")
          .bind(String(b.title ?? ex.title).trim(), String(b.description ?? ex.description).trim(), String(b.tech_stack ?? ex.tech_stack).trim(), String(b.demo_url ?? ex.demo_url).trim(), String(b.repo_url ?? ex.repo_url).trim(), String(b.cover_url ?? ex.cover_url).trim(), b.featured === undefined ? ex.featured : (b.featured ? 1 : 0), b.sort_order === undefined ? ex.sort_order : Number(b.sort_order), id).run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(id).first() }, 200, priv);
      }
      if (projIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        await env.DB.prepare("DELETE FROM projects WHERE id=?").bind(Number(projIdMatch[1])).run();
        return json({ ok: true }, 200, priv);
      }

      // ===== 留言板 =====
      if (path === "/api/guestbook" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM guestbook ORDER BY id DESC LIMIT ?").bind(LIMIT_GUESTBOOK).all();
        return json({ messages: results || [] }, 200, { "Cache-Control": CACHE_PUBLIC });
      }
      if (path === "/api/guestbook" && method === "POST") {
        const b = await request.json().catch(() => ({}));
        const nickname = stripTags(b.nickname || "").trim();
        const message = stripTags(b.message || "").trim();
        const website = String(b.website || "").trim();
        if (nickname.length < 2 || nickname.length > 24) return json({ error: "昵称需 2–24 字" }, 400, priv);
        if (message.length < 2 || message.length > 500) return json({ error: "留言需 2–500 字" }, 400, priv);
        if (website && !/^https?:\/\//i.test(website)) return json({ error: "网址格式不正确" }, 400, priv);
        if (website.length > 200) return json({ error: "网址过长" }, 400, priv);
        const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
        const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM guestbook WHERE created_at > datetime('now','-10 seconds')").first();
        if (recent && recent.n >= 3) return json({ error: "发布太频繁，请稍后再试" }, 429, priv);
        const key = "gb:" + hashStr(ip);
        const dup = await env.DB.prepare("SELECT token FROM sessions WHERE token=?").bind(key).first();
        if (dup) return json({ error: "你已经留过言啦，请稍后再试" }, 429, priv);
        await env.DB.prepare("INSERT INTO sessions (token,expires_at) VALUES (?,?)").bind(key, Math.floor(Date.now() / 1000) + 60).run().catch(() => {});
        await env.DB.prepare("INSERT INTO guestbook (nickname,message,website) VALUES (?,?,?)").bind(nickname, message, website).run();
        return json({ ok: true }, 201, priv);
      }
      const gbIdMatch = path.match(/^\/api\/guestbook\/(\d+)$/);
      if (gbIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, priv);
        await env.DB.prepare("DELETE FROM guestbook WHERE id=?").bind(Number(gbIdMatch[1])).run();
        return json({ ok: true }, 200, priv);
      }

      // ===== 页面 =====
      const settings = await getSettings(env);

      if (path === "/" && method === "GET") {
        const [postsRes, projectsRes, msgRes, likeRes, tagCount] = await Promise.all([
          env.DB.prepare("SELECT * FROM posts WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT ?").bind(8).all(),
          env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(8).all(),
          env.DB.prepare("SELECT nickname,message FROM guestbook ORDER BY id DESC LIMIT ?").bind(3).all(),
          env.DB.prepare("SELECT COUNT(*) AS n FROM guestbook").first(),
          collectTagCount(env),
        ]);
        return html(renderHome(settings, {
          posts: postsRes.results || [], projects: projectsRes.results || [], messages: msgRes.results || [],
          stats: { posts: (postsRes.results || []).length, projects: (projectsRes.results || []).length, messages: likeRes ? likeRes.n : 0, tags: tagCount },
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
        if (idx < 0) return html(layout("404", settings, '<h1 class="page-title">404 · 文章不存在</h1><p><a class="cta" href="/blog">← 返回博客</a></p>', "blog"), 404);
        const post = posts[idx];
        const likeRow = await env.DB.prepare("SELECT count FROM post_likes WHERE post_id=?").bind(post.id).first();
        return html(renderBlogDetail(settings, post, likeRow ? likeRow.count : 0, posts[idx + 1], posts[idx - 1]));
      }
      if (path === "/projects" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
        return html(renderProjects(settings, results || []));
      }
      if (path === "/about" && method === "GET") return html(renderAbout(settings), 200, CACHE_PUBLIC);
      if (path === "/guestbook" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM guestbook ORDER BY id DESC LIMIT ?").bind(LIMIT_GUESTBOOK).all();
        return html(renderGuestbook(settings, results || []));
      }
      if (path === "/admin" && method === "GET") return html(renderAdmin(settings), 200, CACHE_PRIVATE);

      return html(layout("404", settings, '<h1 class="page-title">404 · 页面不存在</h1><p><a class="cta" href="/">← 返回首页</a></p>'), 404);
    } catch (err) {
      return html('<div class="wrap"><h2>运行出错</h2><pre>' + escapeHtml(String(err)) + '</pre></div>', 500, CACHE_PRIVATE);
    }
  },
};






