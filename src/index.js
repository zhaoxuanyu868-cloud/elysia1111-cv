// elysia1111.cv — 零依赖单文件 Cloudflare Worker
// 绑定: D1 -> env.DB ; Secret -> env.ADMIN_PASSWORD
// 星晶流光 × 液态玻璃 × 沉浸动效
// 所有含内联 JS/正则的 HTML 模板统一使用 String.raw

const SESSION_COOKIE = "elysia_admin_session";
const SESSION_TTL = 60 * 60 * 24 * 7;
const VERSION = "2026.12.10d";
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

// ---------- B 站 BV 解析 ----------
// 支持：含 BV1xxxxxxxxx 的链接、纯 BV 号、b23.tv 短链
function extractBvid(input) {
  const s = String(input || "");
  const m = s.match(/BV([0-9A-Za-z]{10})/);
  return m ? "BV" + m[1] : "";
}
function isBilibiliVideo(url) {
  return Boolean(extractBvid(url));
}
function isPlaygroundUrl(url) {
  const s = String(url || "").toLowerCase();
  return /(\/playground|\/game|three|interactive|demo)/.test(s);
}
function projectKind(p) {
  const t = String(p.tech_stack || "").toLowerCase();
  if (isBilibiliVideo(p.demo_url) || t.includes("视频") || t.includes("動画") || t.includes("video")) return "video";
  if (isPlaygroundUrl(p.demo_url) || t.includes("3d") || t.includes("互动") || t.includes("インタラクティブ") || t.includes("webgl") || t.includes("three")) return "interactive";
  return "web";
}

// ---------- 程序化 SVG：消灭单字占位 ----------
const PALETTES = [
  ["#f472b6", "#c084fc"], ["#c084fc", "#38bdf8"], ["#38bdf8", "#f472b6"],
  ["#f9d5a1", "#c084fc"], ["#f472b6", "#f9d5a1"], ["#c084fc", "#f9d5a1"],
];

function coverSvg(title, seed, kind) {
  const h = hashStr(title + "|" + (seed || ""));
  const p = PALETTES[h % PALETTES.length];
  const c1 = p[0], c2 = p[1];
  const variant = kind === "video" ? 3 : (h % 4);
  const id = "g" + (h % 100000);
  let art = "";
  if (variant === 0) {
    art = '<path d="M0 110 Q 50 60 100 110 T 200 110 T 300 110 T 400 110 L400 160 L0 160Z" fill="url(#' + id + 'b)" opacity=".5"/>' +
      '<path d="M0 132 Q 50 88 100 132 T 200 132 T 300 132 T 400 132 L400 160 L0 160Z" fill="url(#' + id + 'a)" opacity=".9"/>' +
      '<circle cx="' + (60 + h % 260) + '" cy="' + (40 + (h >> 3) % 50) + '" r="24" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1.5"/>';
  } else if (variant === 1) {
    let lines = "";
    for (let i = 0; i < 9; i++) lines += '<line x1="' + (i * 50) + '" y1="0" x2="' + (i * 50 - 60) + '" y2="160" stroke="#fff" stroke-opacity=".16"/>';
    for (let j = 0; j < 5; j++) lines += '<line x1="0" y1="' + (j * 40) + '" x2="400" y2="' + (j * 40) + '" stroke="#fff" stroke-opacity=".12"/>';
    art = '<rect width="400" height="160" fill="url(#' + id + 'a)" opacity=".8"/>' + lines +
      '<circle cx="' + (200 + (h % 80) - 40) + '" cy="80" r="34" fill="' + c2 + '" opacity=".55"/>';
  } else if (variant === 2) {
    art = '<rect width="400" height="160" fill="url(#' + id + 'a)" opacity=".65"/>' +
      '<circle cx="200" cy="80" r="' + (30 + h % 20) + '" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>' +
      '<circle cx="200" cy="80" r="' + (52 + h % 25) + '" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.5"/>' +
      '<circle cx="200" cy="80" r="' + (76 + h % 18) + '" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>' +
      '<circle cx="' + (200 + (h % 70) - 35) + '" cy="80" r="6" fill="#fff" opacity=".95"/>';
  } else {
    art = '<rect width="400" height="160" fill="url(#' + id + 'b)" opacity=".9"/>' +
      '<path d="M186 66 L214 66 L214 94 L186 94 Z" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M198 74 L198 86 M192 80 L204 80" stroke="#fff" stroke-opacity=".7" stroke-width="1.5"/>' +
      '<rect x="28" y="120" width="' + (60 + h % 90) + '" height="3" rx="1.5" fill="#fff" opacity=".4"/>';
  }
  return '<svg class="gen-cover" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice" role="img" aria-label="自動生成カバー">' +
    '<defs><linearGradient id="' + id + 'a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>' +
    '<linearGradient id="' + id + 'b" x1="1" y1="0" x2="0" y2="1"><stop stop-color="' + c2 + '"/><stop offset="1" stop-color="' + c1 + '"/></linearGradient></defs>' +
    '<rect width="400" height="160" fill="url(#' + id + 'a)"/>' + art + '</svg>';
}

function sigilSvg() {
  return '<svg viewBox="0 0 120 120" class="sigil" role="img" aria-label="パーソナルエンブレム">' +
    '<defs><linearGradient id="sgA" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f472b6"/><stop offset=".5" stop-color="#c084fc"/><stop offset="1" stop-color="#38bdf8"/></linearGradient>' +
    '<radialGradient id="sgGlow"><stop stop-color="#c084fc" stop-opacity=".55"/><stop offset="1" stop-color="#c084fc" stop-opacity="0"/></radialGradient></defs>' +
    '<circle cx="60" cy="60" r="50" fill="url(#sgGlow)"/>' +
    '<circle cx="60" cy="60" r="48" fill="none" stroke="url(#sgA)" stroke-width="1.5" stroke-dasharray="3 8" opacity=".8"/>' +
    '<circle cx="60" cy="60" r="36" fill="none" stroke="url(#sgA)" stroke-width="1" opacity=".4"/>' +
    '<path d="M60 26 L88 74 L32 74 Z" fill="none" stroke="url(#sgA)" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M60 44 L75 70 L45 70 Z" fill="url(#sgA)" opacity=".9"/>' +
    '<circle cx="60" cy="60" r="4.5" fill="#fff"/>' +
    '<circle cx="60" cy="12" r="2.5" fill="#38bdf8"/><circle cx="108" cy="60" r="2" fill="#f472b6"/><circle cx="60" cy="108" r="1.8" fill="#f9d5a1"/>' +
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
    codeBlocks.push('<div class="code-wrap"><pre class="code-block">' + label + '<code>' + escapeHtml(code.trimEnd()) + '</code></pre><button class="copy-btn" type="button" data-copy="' + idx + '" aria-label="コードをコピー">コピー</button></div>');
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
  return '<nav class="toc"><div class="toc-title">目次</div><ul>' + toc.map((t) => '<li class="toc-lv' + t.level + '"><a href="#' + t.id + '">' + escapeHtml(t.title) + '</a></li>').join("") + '</ul></nav>';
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

// ---------- 表初始化（幂等） ----------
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

// ---------- 一次性安全迁移：仅当仍是旧中文默认示例值时改写为日文 ----------
// 使用 ja_migrated 标记，保证只执行一次；精确匹配避免覆盖用户自定义内容。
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

// ---------- 设置 ----------
const SETTINGS_KEYS = ["site_name", "headline", "bio", "github_url", "email", "avatar_url", "skills", "role", "location", "status_text", "now_items", "skill_groups", "timeline_items", "toolkit_items", "bio_long", "quotes", "bilibili_url"];
const DEFAULT_NOW = [
  { icon: "◈", label: "より賢い個人ナレッジ基盤をつくる", detail: "継続中" },
  { icon: "◎", label: "AI エージェントと自動化の探究", detail: "実践中" },
  { icon: "✦", label: "WebGL とフロントエンドの表現を磨く", detail: "進行中" },
  { icon: "⌘", label: "アイデアを使える形に変えていく", detail: "長期視点" },
];
const DEFAULT_SKILLS = [
  { name: "開発・アーキテクチャ", color: "violet", items: ["TypeScript", "JavaScript", "Cloudflare Workers", "Node.js", "REST API", "SQL"] },
  { name: "AI・自動化", color: "cyan", items: ["LLM アプリ", "プロンプト設計", "エージェント設計", "RAG", "自動化スクリプト"] },
  { name: "ビジュアル・メディア", color: "pink", items: ["CSS アニメーション", "SVG", "Figma", "クリエイティブコーディング", "モーションデザイン"] },
  { name: "言語・ツール", color: "gold", items: ["Python", "Git", "Linux", "Docker", "Vim"] },
];
const DEFAULT_TIMELINE = [
  { date: "2026", tag: "マイルストーン", title: "サイトを全面リニューアル", desc: "没入感のあるクリスタル空間へ再構築。3D リング、ラボ、コマンドパレットを追加しました。" },
  { date: "2025", tag: "探究", title: "AI アプリ開発を深掘り", desc: "大規模モデル活用、エージェント設計、自動化を体系的に実践し、道具を戦力に変えてきました。" },
  { date: "2024", tag: "プロジェクト", title: "個人テックブログを構築", desc: "Cloudflare Workers + D1 でゼロからフルスタックブログを構築。依存ゼロ、高速、持続可能。" },
  { date: "現在", tag: "日常", title: "学びと創造を続ける", desc: "好奇心を持ち続け、ひとつひとつの着想を丁寧に形にしていく。" },
];
const DEFAULT_TOOLKIT = [
  { name: "VS Code", desc: "メインのエディタ。テーマも好みに調整", url: "https://code.visualstudio.com", icon: "⌘" },
  { name: "Cloudflare", desc: "エッジコンピューティングと配信基盤", url: "https://dash.cloudflare.com", icon: "☁" },
  { name: "Figma", desc: "UI デザインとインスピレーション収集", url: "https://figma.com", icon: "◈" },
  { name: "GitHub", desc: "コードホスティングとコラボレーション", url: "https://github.com", icon: "⌥" },
  { name: "Raycast", desc: "効率化とショートカット操作", url: "https://raycast.com", icon: "⌁" },
  { name: "Obsidian", desc: "双方向リンクのノートと知識蓄積", url: "https://obsidian.md", icon: "◉" },
];
const DEFAULT_QUOTES = [
  "複雑さはシステムに、シンプルさは使い手に。",
  "光は道を照らすけれど、歩くのは自分自身。",
  "良いデザインは静かで、必要なときにそっと応える。",
  "小さなことを続けるほうが、たまの大仕事より自由に近い。",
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
    headline: map.headline || "こんにちは。わたしのデジタル空間へ。",
    bio: map.bio || "ブログ記事と制作実績をまとめています。",
    github_url: map.github_url || "",
    email: map.email || "",
    avatar_url: map.avatar_url || "",
    skills: map.skills || "",
    role: map.role || "",
    location: map.location || "",
    status_text: map.status_text || "オンライン · 制作中",
    now_items: parseList(map.now_items, DEFAULT_NOW),
    skill_groups: parseList(map.skill_groups, DEFAULT_SKILLS),
    timeline_items: parseList(map.timeline_items, DEFAULT_TIMELINE),
    toolkit_items: parseList(map.toolkit_items, DEFAULT_TOOLKIT),
    bio_long: map.bio_long || "",
    quotes: parseList(map.quotes, DEFAULT_QUOTES),
    bilibili_url: map.bilibili_url || "",
  };
}
// ---------- 视觉系统 ----------
const STYLE = `
:root{color-scheme:dark;--bg:#070812;--bg2:#0b0d1d;--glass:rgba(20,22,46,.55);--glass-solid:#12142b;--card:rgba(24,26,54,.5);--border:rgba(170,170,235,.16);--border-hi:rgba(244,114,182,.55);--text:#f2f0ff;--muted:#a6a4c8;--faint:#7674a0;--pink:#f472b6;--purple:#c084fc;--cyan:#38bdf8;--gold:#f9d5a1;--ok:#34d399;--warn:#fbbf24;--danger:#fb7185;--aurora1:rgba(192,132,252,.30);--aurora2:rgba(56,189,248,.20);--aurora3:rgba(244,114,182,.24);--gold-glow:rgba(249,213,161,.14);--shadow:0 24px 60px rgba(0,0,0,.5);--glow:0 0 0 1px rgba(244,114,182,.22),0 16px 50px rgba(192,132,252,.22);}
:root[data-theme="light"]{color-scheme:light;--bg:#f7f4fb;--bg2:#f0ecf8;--glass:rgba(255,255,255,.62);--glass-solid:#ffffff;--card:rgba(255,255,255,.66);--border:rgba(120,90,170,.16);--border-hi:rgba(192,132,252,.6);--text:#1a1730;--muted:#5f5a80;--faint:#8b86a8;--aurora1:rgba(192,132,252,.26);--aurora2:rgba(56,189,248,.18);--aurora3:rgba(244,114,182,.2);--gold-glow:rgba(249,213,161,.3);--shadow:0 24px 60px rgba(90,70,140,.16);--glow:0 0 0 1px rgba(192,132,252,.2),0 16px 50px rgba(192,132,252,.16);}
*{box-sizing:border-box;}
html{scroll-behavior:smooth;}
body{margin:0;min-height:100vh;font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo","Noto Sans JP",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.8;letter-spacing:.02em;line-break:strict;word-break:auto-phrase;overflow-wrap:break-word;-webkit-font-smoothing:antialiased;position:relative;isolation:isolate;overflow-x:hidden;}
body::before{content:"";position:fixed;inset:0;z-index:-3;background:radial-gradient(1000px 620px at 6% -10%,var(--aurora1),transparent 62%),radial-gradient(820px 560px at 94% 0%,var(--aurora2),transparent 58%),radial-gradient(760px 680px at 46% 112%,var(--aurora3),transparent 60%),var(--bg);}
body::after{content:"";position:fixed;inset:0;z-index:-2;background-image:radial-gradient(rgba(170,175,235,.07) 1px,transparent 1px);background-size:24px 24px;-webkit-mask-image:radial-gradient(ellipse at 50% 40%,#000 0%,transparent 78%);mask-image:radial-gradient(ellipse at 50% 40%,#000 0%,transparent 78%);pointer-events:none;}
#dust{position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.9;}
a{color:var(--pink);text-decoration:none;transition:color .2s;}
a:hover{color:var(--purple);}
img,svg{max-width:100%;}
.wrap{width:min(1200px,100% - 44px);margin:0 auto;}
.site-header{position:sticky;top:0;z-index:40;-webkit-backdrop-filter:blur(20px) saturate(170%);backdrop-filter:blur(20px) saturate(170%);background:var(--glass);border-bottom:1px solid var(--border);}
.nav{display:flex;align-items:center;justify-content:space-between;height:70px;gap:16px;}
.brand{font-weight:800;font-size:1.2rem;letter-spacing:.3px;background:linear-gradient(120deg,var(--pink),var(--purple),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap;}
.nav-links{display:flex;align-items:center;gap:4px;flex-wrap:wrap;}
.nav-links a{color:var(--muted);padding:8px 12px;border-radius:11px;font-size:.92rem;font-weight:500;transition:.22s;}
.nav-links a:hover,.nav-links a.active{color:var(--text);background:rgba(192,132,252,.12);}
.icon-btn{border:1px solid var(--border);background:rgba(192,132,252,.08);color:var(--text);border-radius:11px;padding:7px 11px;cursor:pointer;font-size:.95rem;line-height:1;transition:.22s;}
.icon-btn:hover{border-color:var(--border-hi);box-shadow:0 0 16px rgba(192,132,252,.35);}
.kbd{font-family:ui-monospace,Menlo,monospace;font-size:.76rem;color:var(--muted);border:1px solid var(--border);border-radius:7px;padding:3px 7px;background:rgba(192,132,252,.07);}
main{padding-bottom:40px;min-height:64vh;}
.reveal{opacity:0;transform:translateY(26px);transition:opacity .8s cubic-bezier(.2,.7,.2,1),transform .8s cubic-bezier(.2,.7,.2,1);}
.reveal.in{opacity:1;transform:none;}
@media(prefers-reduced-motion:reduce){.reveal{opacity:1;transform:none;transition:none;}}
/* Bento */
.bento{display:grid;grid-template-columns:repeat(12,1fr);gap:18px;margin-top:26px;align-items:stretch;}
.b{position:relative;background:var(--card);border:1px solid var(--border);border-radius:22px;padding:24px;overflow:hidden;-webkit-backdrop-filter:blur(18px) saturate(150%);backdrop-filter:blur(18px) saturate(150%);transition:transform .3s cubic-bezier(.2,.7,.2,1),box-shadow .3s,border-color .3s;transform-style:preserve-3d;will-change:transform;}
.b::before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(135deg,rgba(255,255,255,.06),transparent 44%);pointer-events:none;z-index:1;}
.b::after{content:"";position:absolute;inset:0;border-radius:inherit;opacity:0;transition:opacity .3s;pointer-events:none;z-index:0;background:radial-gradient(320px circle at var(--mx,50%) var(--my,50%),rgba(244,114,182,.16),rgba(192,132,252,.08) 38%,transparent 62%);}
.b:hover::after{opacity:1;}
.b:hover{border-color:var(--border-hi);box-shadow:var(--glow);}
.b>*{position:relative;z-index:2;}
.b-hero{grid-column:span 7;min-height:430px;display:flex;flex-direction:column;justify-content:center;}
.b-stats{grid-column:span 5;}
.b-now{grid-column:span 4;}
.b-skills{grid-column:span 8;}
.b-projects{grid-column:span 8;}
.b-side{grid-column:span 4;display:flex;flex-direction:column;gap:16px;}
.b-quote{grid-column:span 4;display:flex;flex-direction:column;justify-content:center;}
.b-msgwall{grid-column:span 4;}
.b-portal{grid-column:span 4;}
.b-blog{grid-column:span 12;}
@media(max-width:1000px){.bento{grid-template-columns:1fr;}.b{grid-column:span 1!important;min-height:auto;}.b-hero{min-height:auto;}}
.eyebrow{font-size:.74rem;letter-spacing:1.8px;text-transform:uppercase;color:var(--pink);font-weight:700;margin-bottom:12px;display:flex;align-items:center;gap:9px;}
.eyebrow::before{content:"";width:20px;height:2px;background:linear-gradient(90deg,var(--pink),var(--cyan));border-radius:2px;}
.hero-inner{display:grid;grid-template-columns:1fr auto;gap:20px;align-items:center;}
@media(max-width:680px){.hero-inner{grid-template-columns:1fr;}}
.avatar{width:84px;height:84px;flex:none;border-radius:24px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:rgba(192,132,252,.08);border:1px solid var(--border);position:relative;animation:breathe 3.6s ease-in-out infinite;}
@keyframes breathe{0%,100%{box-shadow:0 0 0 0 rgba(244,114,182,.3);}50%{box-shadow:0 0 0 12px rgba(244,114,182,0);}}
.avatar img{width:100%;height:100%;object-fit:cover;}
.sigil{width:100%;height:100%;}
.hero-title{font-size:clamp(1.9rem,3.8vw,3rem);line-height:1.2;margin:14px 0 10px;letter-spacing:-.01em;font-weight:800;line-break:strict;word-break:auto-phrase;}
.hero-title em{font-style:normal;background:linear-gradient(120deg,var(--pink),var(--purple),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent;}
.typer{font-size:1rem;color:var(--muted);min-height:1.7em;margin:0 0 14px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.typer .tw{color:var(--cyan);font-weight:600;border-right:2px solid var(--pink);padding-right:3px;animation:caret 1s step-end infinite;}
@keyframes caret{50%{border-color:transparent;}}
.pill-row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;align-items:center;}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:.8rem;padding:6px 12px;border-radius:999px;border:1px solid var(--border);background:rgba(192,132,252,.08);color:var(--muted);}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px rgba(52,211,153,.16);animation:pulse 2.2s infinite;}
@keyframes pulse{50%{box-shadow:0 0 0 8px rgba(52,211,153,0);}}
.pill b{color:var(--text);font-weight:600;}
.pill.clock{font-family:ui-monospace,Menlo,monospace;letter-spacing:.5px;}
.cta-row{display:flex;gap:10px;flex-wrap:wrap;}
.cta,.pg-btn,.filter-chip,.badge,.tabs .btn,.pill{white-space:nowrap;}
.cta{display:inline-flex;align-items:center;gap:7px;padding:10px 18px;border-radius:13px;font-size:.9rem;font-weight:600;border:1px solid var(--border);color:var(--text);background:rgba(192,132,252,.07);transition:.22s;}
.cta:hover{transform:translateY(-2px);border-color:var(--border-hi);box-shadow:0 8px 24px rgba(192,132,252,.25);color:var(--text);}
.cta.primary{background:linear-gradient(120deg,var(--pink),var(--purple));color:#0b0a16;border-color:transparent;}
:root[data-theme="light"] .cta.primary{color:#fff;}
.cta.ghost{background:transparent;}
.crystal-wrap{width:260px;height:260px;position:relative;flex:none;}
@media(max-width:680px){.crystal-wrap{width:100%;height:220px;}}
#crystal{width:100%;height:100%;display:block;cursor:grab;touch-action:none;}
#crystal:active{cursor:grabbing;}
.crystal-hint{position:absolute;bottom:2px;left:50%;transform:translateX(-50%);font-size:.7rem;color:var(--faint);white-space:nowrap;pointer-events:none;}
.b-stats{display:flex;flex-direction:column;}
.stat-grid{display:grid;grid-template-columns:repeat(2,1fr);grid-auto-rows:1fr;gap:12px;flex:1;}
.stat{padding:18px;border-radius:15px;background:rgba(192,132,252,.06);border:1px solid var(--border);transition:.25s;}
.stat:hover{border-color:var(--border-hi);background:rgba(192,132,252,.1);}
.stat .num{font-size:2.1rem;font-weight:800;line-height:1;background:linear-gradient(120deg,var(--pink),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent;}
.stat .lbl{font-size:.8rem;color:var(--muted);margin-top:8px;}
.now-list{display:flex;flex-direction:column;gap:9px;}
.now-item{display:flex;gap:11px;align-items:center;padding:10px 12px;border-radius:12px;background:rgba(192,132,252,.05);border:1px solid var(--border);transition:.22s;}
.now-item:hover{border-color:var(--border-hi);transform:translateX(3px);}
.now-item .ic{width:29px;height:29px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:9px;background:linear-gradient(135deg,rgba(244,114,182,.24),rgba(56,189,248,.16));color:var(--pink);font-size:.95rem;}
.now-item .tx{flex:1;font-size:.9rem;line-height:1.5;}
.now-item .dt{font-size:.73rem;color:var(--faint);white-space:nowrap;}
.skill-group{margin-bottom:14px;}
.skill-group:last-child{margin-bottom:0;}
.skill-group h4{margin:0 0 8px;font-size:.88rem;display:flex;align-items:center;gap:8px;}
.skill-mark{width:9px;height:9px;border-radius:3px;background:var(--purple);}
.skill-mark.cyan{background:var(--cyan);}.skill-mark.pink{background:var(--pink);}.skill-mark.gold{background:var(--gold);}
.chips{display:flex;gap:7px;flex-wrap:wrap;}
.chip{font-size:.78rem;padding:5px 11px;border-radius:9px;background:rgba(192,132,252,.08);border:1px solid var(--border);color:var(--muted);transition:.2s;}
.chip:hover{color:var(--text);border-color:var(--border-hi);transform:translateY(-1px);}
.grid-projects{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;flex:1;}
.b-projects{display:flex;flex-direction:column;}
.b-blog .post-list.single .post-item{padding:26px 28px;}
.b-blog .post-list.single .post-item h3{font-size:1.4rem;}
.b-blog .post-list.single .post-item p{font-size:1rem;}
.pcard{border-radius:16px;overflow:hidden;border:1px solid var(--border);background:rgba(192,132,252,.05);cursor:pointer;transition:.28s cubic-bezier(.2,.7,.2,1);display:flex;flex-direction:column;position:relative;}
.pcard:hover{transform:translateY(-5px);border-color:var(--border-hi);box-shadow:var(--glow);}
.pcover{height:124px;overflow:hidden;position:relative;}
.pcover img,.pcover .gen-cover{width:100%;height:100%;object-fit:cover;display:block;transition:transform .5s;}
.pcard:hover .pcover img,.pcard:hover .pcover .gen-cover{transform:scale(1.06);}
.pcover .badge{position:absolute;top:10px;right:10px;font-size:.68rem;padding:3px 9px;border-radius:999px;background:rgba(7,8,18,.72);color:#fff;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.2);letter-spacing:.4px;}
.pcover .badge.live{background:rgba(52,211,153,.85);}.pcover .badge.wip{background:rgba(251,191,36,.85);}.pcover .badge.video{background:rgba(244,114,182,.88);}.pcover .badge.interactive{background:rgba(56,189,248,.88);}
.pcover .badge.oss{background:rgba(192,132,252,.85);}
.pbody{padding:15px;display:flex;flex-direction:column;gap:8px;flex:1;}
.pbody h3{margin:0;font-size:1rem;}
.pbody p{margin:0;color:var(--muted);font-size:.85rem;flex:1;line-height:1.55;}
.plinks{display:flex;gap:12px;font-size:.8rem;padding-top:2px;}
.side-card{background:rgba(192,132,252,.05);border:1px solid var(--border);border-radius:16px;padding:16px;flex:1;}
.side-card h3{margin:0 0 10px;font-size:.95rem;}
.mini-post{padding:9px 0;border-bottom:1px solid var(--border);}
.mini-post:last-child{border-bottom:0;}
.mini-post a{font-size:.88rem;font-weight:600;color:var(--text);}
.mini-post a:hover{color:var(--pink);}
.mini-post .m{font-size:.73rem;color:var(--faint);}
.bubble-wrap{display:flex;flex-direction:column;gap:9px;}
.bubble{padding:11px 14px;border-radius:14px 14px 14px 4px;background:rgba(192,132,252,.08);border:1px solid var(--border);font-size:.85rem;color:var(--muted);}
.bubble b{color:var(--text);display:block;margin-bottom:2px;font-size:.8rem;}
.quote-text{font-size:1.15rem;line-height:1.65;font-weight:500;letter-spacing:.2px;}
.quote-text::before{content:"";display:block;width:26px;height:3px;border-radius:2px;background:linear-gradient(90deg,var(--pink),var(--cyan));margin-bottom:14px;}
.quote-actions{display:flex;gap:8px;margin-top:14px;}
.portal-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;}
.portal{display:flex;align-items:center;gap:10px;padding:12px;border-radius:13px;border:1px solid var(--border);background:rgba(192,132,252,.05);transition:.22s;}
.portal:hover{transform:translateY(-2px);border-color:var(--border-hi);background:rgba(192,132,252,.1);color:var(--text);}
.portal .pi{width:30px;height:30px;flex:none;border-radius:9px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,rgba(244,114,182,.24),rgba(56,189,248,.16));color:var(--pink);}
.portal .pt{font-size:.86rem;font-weight:600;color:var(--text);}
.portal .ps{font-size:.72rem;color:var(--faint);}
.page-title{font-size:clamp(1.9rem,4.4vw,2.9rem);letter-spacing:-.02em;margin:36px 0 8px;font-weight:800;line-break:strict;word-break:auto-phrase;background:linear-gradient(120deg,var(--text),var(--purple));-webkit-background-clip:text;background-clip:text;color:transparent;}
.page-sub{color:var(--muted);margin:0 0 24px;}
.post-list{display:flex;flex-direction:column;gap:14px;}
.post-item{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:20px 22px;transition:.26s;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);}
.post-item:hover{border-color:var(--border-hi);transform:translateY(-3px);box-shadow:var(--glow);}
.post-item h3{margin:0 0 6px;font-size:1.14rem;}
.post-item h3 a{color:var(--text);}
.post-item h3 a:hover{color:var(--pink);}
.meta{font-size:.8rem;color:var(--faint);}
.post-item p{margin:8px 0 0;color:var(--muted);font-size:.92rem;}
.toolbar{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px;}
.search{background:var(--glass-solid);border:1px solid var(--border);color:var(--text);border-radius:13px;padding:11px 16px;font-size:.94rem;min-width:240px;flex:1;}
.search:focus{outline:none;border-color:var(--border-hi);box-shadow:0 0 0 3px rgba(244,114,182,.14);}
.filter-chips{display:flex;gap:8px;flex-wrap:wrap;}
.filter-chip{border:1px solid var(--border);background:rgba(192,132,252,.06);color:var(--muted);border-radius:999px;padding:7px 15px;font-size:.83rem;cursor:pointer;transition:.22s;}
.filter-chip:hover{border-color:var(--border-hi);color:var(--text);}
.filter-chip.active{background:linear-gradient(120deg,var(--pink),var(--purple));border-color:transparent;color:#0b0a16;font-weight:700;}
:root[data-theme="light"] .filter-chip.active{color:#fff;}
.prose{max-width:760px;font-size:1.02rem;}
.prose h1,.prose h2,.prose h3{line-height:1.35;margin:1.7em 0 .6em;scroll-margin-top:94px;}
.prose h1{font-size:2rem;}.prose h2{font-size:1.5rem;padding-bottom:8px;border-bottom:1px solid var(--border);}.prose h3{font-size:1.2rem;}
.prose p{margin:0 0 1.1em;}.prose a{text-decoration:underline;text-underline-offset:3px;}
.prose ul{padding-left:22px;margin:0 0 1.1em;}.prose li{margin:5px 0;}
.prose blockquote{border-left:3px solid var(--pink);margin:1.2em 0;padding:8px 16px;color:var(--muted);background:rgba(192,132,252,.07);border-radius:0 12px 12px 0;}
.code-wrap{position:relative;margin:0 0 1.2em;}
.code-block{background:var(--bg2);border:1px solid var(--border);padding:18px 16px;border-radius:12px;overflow-x:auto;font-size:.9rem;line-height:1.6;margin:0;}
.code-block code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--text);}
.code-lang{position:absolute;top:10px;left:14px;font-size:.7rem;color:var(--faint);text-transform:uppercase;letter-spacing:.6px;}
.copy-btn{position:absolute;top:8px;right:8px;background:rgba(192,132,252,.12);border:1px solid var(--border);color:var(--muted);border-radius:8px;padding:4px 10px;font-size:.74rem;cursor:pointer;transition:.2s;}
.copy-btn:hover{color:var(--text);border-color:var(--border-hi);}
:not(pre)>code{background:rgba(192,132,252,.12);padding:2px 6px;border-radius:6px;font-family:ui-monospace,Menlo,monospace;font-size:.88em;color:var(--pink);}
.article-layout{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:40px;align-items:start;}
@media(max-width:900px){.article-layout{grid-template-columns:1fr;}.toc{position:static!important;order:-1;}}
.toc{position:sticky;top:94px;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px 18px;font-size:.85rem;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);}
.toc-title{font-weight:700;margin-bottom:9px;}
.toc ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:3px;}
.toc a{color:var(--muted);display:block;padding:3px 0;}
.toc a:hover,.toc a.active{color:var(--pink);}
.toc .toc-lv3{padding-left:13px;}
.progress-bar{position:fixed;top:0;left:0;height:3px;background:linear-gradient(90deg,var(--pink),var(--purple),var(--cyan));z-index:60;width:0;transition:width .08s linear;}
.like-row{display:flex;align-items:center;gap:12px;margin:34px 0 22px;padding:18px;border-radius:15px;background:rgba(192,132,252,.06);border:1px solid var(--border);}
.like-btn{display:inline-flex;align-items:center;gap:8px;padding:9px 16px;border-radius:12px;border:1px solid var(--border);background:rgba(192,132,252,.08);color:var(--text);cursor:pointer;font-size:.9rem;transition:.2s;}
.like-btn:hover,.like-btn.liked{border-color:var(--pink);color:var(--pink);}
.like-btn .heart{font-size:1.1rem;}
.prevnext{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:26px;}
@media(max-width:600px){.prevnext{grid-template-columns:1fr;}}
.pn{padding:16px;border-radius:13px;border:1px solid var(--border);background:rgba(192,132,252,.05);transition:.22s;}
.pn:hover{border-color:var(--border-hi);transform:translateY(-2px);color:var(--text);}
.pn .l{font-size:.74rem;color:var(--faint);}.pn .t{font-weight:600;margin-top:4px;color:var(--text);}
.timeline{position:relative;padding-left:34px;margin-top:22px;}
.timeline::before{content:"";position:absolute;left:9px;top:6px;bottom:6px;width:2px;background:linear-gradient(180deg,var(--pink),var(--purple),var(--cyan),transparent);}
.tl-item{position:relative;padding:0 0 26px;}
.tl-item::before{content:"";position:absolute;left:-30px;top:6px;width:12px;height:12px;border-radius:50%;background:var(--bg);border:2px solid var(--pink);box-shadow:0 0 0 4px rgba(244,114,182,.14),0 0 14px rgba(244,114,182,.5);}
.tl-date{font-size:.79rem;color:var(--pink);font-weight:700;}
.tl-title{font-size:1.06rem;font-weight:700;margin:3px 0 5px;}
.tl-desc{color:var(--muted);font-size:.9rem;}
.tl-tag{font-size:.71rem;padding:2px 9px;border-radius:999px;background:rgba(192,132,252,.12);border:1px solid var(--border);color:var(--muted);margin-left:8px;}
.tool-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:13px;}
.tool-card{display:flex;gap:12px;padding:16px;border-radius:14px;border:1px solid var(--border);background:rgba(192,132,252,.05);transition:.24s;}
.tool-card:hover{border-color:var(--border-hi);transform:translateY(-3px);box-shadow:var(--glow);}
.tool-ic{width:38px;height:38px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,rgba(244,114,182,.24),rgba(56,189,248,.16));font-size:1.15rem;color:var(--pink);}
.tool-card h4{margin:0;font-size:.94rem;}.tool-card p{margin:3px 0 0;font-size:.8rem;color:var(--muted);}
.gb-form{display:grid;gap:12px;max-width:640px;}
.gb-list{display:flex;flex-direction:column;gap:12px;margin-top:24px;}
.gb-item{padding:16px 18px;border-radius:15px;border:1px solid var(--border);background:rgba(192,132,252,.05);transition:.22s;}
.gb-item:hover{border-color:var(--border-hi);}
.gb-head{display:flex;align-items:center;gap:10px;margin-bottom:7px;}
.gb-avatar{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,var(--pink),var(--purple));color:#fff;font-weight:700;font-size:.9rem;}
.gb-name{font-weight:700;}.gb-time{font-size:.74rem;color:var(--faint);}
.gb-msg{color:var(--muted);font-size:.93rem;white-space:pre-wrap;word-break:break-word;}
.gb-site{font-size:.78rem;margin-top:6px;}
.modal-mask{position:fixed;inset:0;z-index:70;background:rgba(5,6,16,.78);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:20px;}
.modal-mask.open{display:flex;}
.modal{background:var(--glass-solid);border:1px solid var(--border-hi);border-radius:20px;max-width:760px;width:100%;max-height:88vh;overflow:auto;box-shadow:var(--shadow);}
.modal-cover{height:180px;overflow:hidden;}.modal-cover img,.modal-cover .gen-cover{width:100%;height:100%;object-fit:cover;}
.modal-body{padding:24px;}.modal-body h2{margin:0 0 8px;}
.embed{position:relative;width:100%;padding-top:56.25%;border-radius:13px;overflow:hidden;border:1px solid var(--border);margin:16px 0;background:#000;}
.embed iframe{position:absolute;inset:0;width:100%;height:100%;border:0;}
.embed-note{font-size:.78rem;color:var(--faint);margin-top:-6px;margin-bottom:12px;}
.cmdk{position:fixed;inset:0;z-index:80;background:rgba(5,6,16,.7);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:none;align-items:flex-start;justify-content:center;padding:12vh 20px 20px;}
.cmdk.open{display:flex;}
.cmdk-box{background:var(--glass-solid);border:1px solid var(--border-hi);border-radius:18px;width:min(640px,100%);overflow:hidden;box-shadow:var(--shadow);}
.cmdk-input{width:100%;padding:18px 20px;font-size:1.05rem;background:transparent;border:0;color:var(--text);outline:none;border-bottom:1px solid var(--border);}
.cmdk-list{max-height:52vh;overflow:auto;padding:8px;}
.cmdk-item{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:11px;cursor:pointer;}
.cmdk-item:hover,.cmdk-item.sel{background:rgba(192,132,252,.14);}
.cmdk-ic{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:rgba(192,132,252,.12);color:var(--pink);font-size:.9rem;}
.cmdk-label{flex:1;font-size:.93rem;}.cmdk-label small{display:block;color:var(--faint);font-size:.75rem;}
.cmdk-empty{padding:28px;text-align:center;color:var(--muted);}
footer{margin-top:70px;padding:30px 0;border-top:1px solid var(--border);color:var(--faint);font-size:.83rem;}
.footer-in{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.toast{position:fixed;bottom:26px;right:26px;background:var(--glass-solid);border:1px solid var(--border-hi);color:var(--text);padding:12px 18px;border-radius:12px;box-shadow:var(--shadow);z-index:90;opacity:0;transform:translateY(12px);transition:.25s;pointer-events:none;font-size:.9rem;}
.toast.show{opacity:1;transform:none;}
.empty{padding:30px;text-align:center;color:var(--muted);border:1px dashed var(--border);border-radius:14px;}
/* playground */
.pg-stage{position:relative;border-radius:24px;overflow:hidden;border:1px solid var(--border);background:radial-gradient(circle at 50% 40%,rgba(192,132,252,.16),rgba(7,8,18,.9) 62%);height:min(70vh,640px);margin-top:20px;box-shadow:var(--shadow);}
:root[data-theme="light"] .pg-stage{background:radial-gradient(circle at 50% 40%,rgba(192,132,252,.22),rgba(247,244,251,.92) 66%);}
#pgCanvas{width:100%;height:100%;display:block;touch-action:none;cursor:grab;}
#pgCanvas:active{cursor:grabbing;}
.pg-hud{position:absolute;top:14px;left:14px;display:flex;gap:8px;flex-wrap:wrap;z-index:3;}
.pg-tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:16px;padding:16px;border-radius:16px;border:1px solid var(--border);background:var(--card);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);}
.pg-btn{border:1px solid var(--border);background:rgba(192,132,252,.08);color:var(--text);border-radius:11px;padding:8px 14px;font-size:.85rem;cursor:pointer;transition:.2s;}
.pg-btn:hover{border-color:var(--border-hi);}
.pg-btn.on{background:linear-gradient(120deg,var(--pink),var(--purple));color:#0b0a16;border-color:transparent;font-weight:700;}
:root[data-theme="light"] .pg-btn.on{color:#fff;}
.pg-range{accent-color:var(--pink);}
.pg-label{font-size:.78rem;color:var(--muted);}
@media(max-width:760px){
  .wrap{width:min(1200px,100% - 30px);}
  .nav{height:auto;min-height:58px;padding:8px 0;gap:10px;}
  .nav-links{gap:2px;flex-wrap:nowrap;overflow-x:auto;max-width:100%;scrollbar-width:none;-ms-overflow-style:none;}
  .nav-links::-webkit-scrollbar{display:none;}
  .nav-links a{padding:6px 9px;font-size:.82rem;white-space:nowrap;}
  .brand{font-size:.98rem;}.kbd{display:none;}
  .b{padding:19px;border-radius:18px;}.hero-title{font-size:1.9rem;}
  .portal-grid{grid-template-columns:1fr;}
  .pg-stage{height:60vh;}
}
`;
const THEME_INIT = String.raw`(function(){try{var t=localStorage.getItem('elysia-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

// ---------- 星尘粒子背景（原生 Canvas，DPR 自适应，移动端降粒子） ----------
const DUST_JS = String.raw`(function(){
  var cv=document.getElementById('dust');if(!cv)return;
  var ctx=cv.getContext('2d');if(!ctx)return;
  var W=0,H=0,DPR=1,mobile=false,parts=[],mouse={x:-9999,y:-9999};
  var COLORS=['244,114,182','192,132,252','56,189,248','249,213,161'];
  function resize(){
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=window.innerWidth;H=window.innerHeight;
    cv.width=Math.floor(W*DPR);cv.height=Math.floor(H*DPR);
    cv.style.width=W+'px';cv.style.height=H+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
    mobile=W<760;
    var count=mobile?42:110;
    parts=[];
    for(var i=0;i<count;i++){
      parts.push({
        x:Math.random()*W,y:Math.random()*H,
        vx:(Math.random()-.5)*.16,vy:(Math.random()-.5)*.16,
        r:Math.random()*1.7+.5,
        c:COLORS[(Math.random()*COLORS.length)|0],
        a:Math.random()*.55+.2,
        ph:Math.random()*Math.PI*2
      });
    }
  }
  resize();
  var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(resize,180);});
  window.addEventListener('mousemove',function(e){mouse.x=e.clientX;mouse.y=e.clientY;},{passive:true});
  window.addEventListener('mouseleave',function(){mouse.x=-9999;mouse.y=-9999;});
  var t=0;
  function frame(){
    t+=0.012;
    ctx.clearRect(0,0,W,H);
    for(var i=0;i<parts.length;i++){
      var p=parts[i];
      p.x+=p.vx;p.y+=p.vy;
      if(p.x<-20)p.x=W+20;if(p.x>W+20)p.x=-20;
      if(p.y<-20)p.y=H+20;if(p.y>H+20)p.y=-20;
      var dx=p.x-mouse.x,dy=p.y-mouse.y,dist=Math.sqrt(dx*dx+dy*dy);
      if(dist<160&&dist>0.5){var f=(160-dist)/160;p.x+=dx/dist*f*1.5;p.y+=dy/dist*f*1.5;}
      var tw=p.a+Math.sin(t*1.6+p.ph)*0.22;
      if(tw<0.05)tw=0.05;
      ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.2832);
      ctx.fillStyle='rgba('+p.c+','+tw.toFixed(2)+')';ctx.fill();
      if(!mobile&&dist<130&&dist>0.5){
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(mouse.x,mouse.y);
        ctx.strokeStyle='rgba('+p.c+','+((130-dist)/130*0.2).toFixed(2)+')';
        ctx.lineWidth=0.5;ctx.stroke();
      }
    }
    if(!mobile&&mouse.x>0){
      var g=ctx.createRadialGradient(mouse.x,mouse.y,0,mouse.x,mouse.y,110);
      g.addColorStop(0,'rgba(192,132,252,.10)');g.addColorStop(1,'rgba(192,132,252,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(mouse.x,mouse.y,110,0,6.2832);ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  if(!window.matchMedia||!window.matchMedia('(prefers-reduced-motion: reduce)').matches){requestAnimationFrame(frame);}
})();`;

// ---------- 首屏 3D 晶体星环 ----------
const CRYSTAL_JS = String.raw`(function(){
  var cv=document.getElementById('crystal');if(!cv)return;
  var ctx=cv.getContext('2d');if(!ctx)return;
  var W=0,H=0,DPR=1;
  function resize(){
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=cv.clientWidth;H=cv.clientHeight;
    cv.width=Math.floor(W*DPR);cv.height=Math.floor(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  resize();window.addEventListener('resize',resize);
  var phi=(1+Math.sqrt(5))/2;
  var base=[[-1,phi,0],[1,phi,0],[-1,-phi,0],[1,-phi,0],[0,-1,phi],[0,1,phi],[0,-1,-phi],[0,1,-phi],[phi,0,-1],[phi,0,1],[-phi,0,-1],[-phi,0,1]];
  var verts=base.map(function(v){var l=Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);return [v[0]/l,v[1]/l,v[2]/l];});
  var edges=[];
  for(var i=0;i<verts.length;i++){for(var j=i+1;j<verts.length;j++){
    var a=verts[i],b=verts[j];var d=Math.sqrt((a[0]-b[0])*(a[0]-b[0])+(a[1]-b[1])*(a[1]-b[1])+(a[2]-b[2])*(a[2]-b[2]));
    if(d<1.2)edges.push([i,j]);
  }}
  var rotX=0.35,rotY=0.2,velX=0.0018,velY=0.0045,scale=1,dragging=false,lx=0,ly=0,dragVelX=0,dragVelY=0,lastT=0;
  cv.addEventListener('pointerdown',function(e){dragging=true;lx=e.clientX;ly=e.clientY;cv.setPointerCapture&&cv.setPointerCapture(e.pointerId);});
  window.addEventListener('pointerup',function(){dragging=false;});
  window.addEventListener('pointermove',function(e){
    if(!dragging)return;
    var dx=e.clientX-lx,dy=e.clientY-ly;lx=e.clientX;ly=e.clientY;
    rotY+=dx*0.008;rotX+=dy*0.008;
    dragVelY=dx*0.0004;dragVelX=dy*0.0004;
  });
  cv.addEventListener('wheel',function(e){e.preventDefault();scale+=(e.deltaY>0?-0.06:0.06);if(scale<0.6)scale=0.6;if(scale>1.8)scale=1.8;},{passive:false});
  function project(v){
    var x=v[0],y=v[1],z=v[2];
    var cy=Math.cos(rotY),sy=Math.sin(rotY);
    var x1=x*cy-z*sy,z1=x*sy+z*cy;
    var cx=Math.cos(rotX),sx=Math.sin(rotX);
    var y1=y*cx-z1*sx,z2=y*sx+z1*cx;
    var persp=3.4/(3.4-z2);
    var R=Math.min(W,H)*0.29*scale;
    return {x:W/2+x1*persp*R,y:H/2+y1*persp*R,z:z2,s:persp};
  }
  function frame(ts){
    var dt=lastT?Math.min(40,ts-lastT):16;lastT=ts;
    if(!dragging){rotY+=velY+dragVelY;rotX+=velX+dragVelX;dragVelX*=0.94;dragVelY*=0.94;}
    ctx.clearRect(0,0,W,H);
    var proj=verts.map(project);
    var sorted=[];
    for(var k=0;k<edges.length;k++){sorted.push({a:proj[edges[k][0]],b:proj[edges[k][1]],z:(proj[edges[k][0]].z+proj[edges[k][1]].z)/2});}
    sorted.sort(function(m,n){return m.z-n.z;});
    var glow=ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,Math.min(W,H)*0.48);
    glow.addColorStop(0,'rgba(192,132,252,.22)');glow.addColorStop(.55,'rgba(56,189,248,.06)');glow.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=glow;ctx.beginPath();ctx.arc(W/2,H/2,Math.min(W,H)*0.48,0,6.2832);ctx.fill();
    for(var s=0;s<sorted.length;s++){
      var seg=sorted[s];
      var depth=(seg.z+1)/2;
      var alpha=0.18+depth*0.72;
      var hue=depth>0.5?'244,114,182':'56,189,248';
      ctx.beginPath();ctx.moveTo(seg.a.x,seg.a.y);ctx.lineTo(seg.b.x,seg.b.y);
      ctx.strokeStyle='rgba('+hue+','+alpha.toFixed(2)+')';
      ctx.lineWidth=0.6+depth*1.6;
      ctx.shadowColor='rgba('+hue+',.9)';ctx.shadowBlur=depth*12;
      ctx.stroke();
    }
    ctx.shadowBlur=0;
    for(var p=0;p<proj.length;p++){
      var pt=proj[p];var dp=(pt.z+1)/2;
      ctx.beginPath();ctx.arc(pt.x,pt.y,1.4+dp*2.6,0,6.2832);
      ctx.fillStyle='rgba(255,255,255,'+(0.35+dp*0.6).toFixed(2)+')';
      ctx.shadowColor='rgba(244,114,182,.9)';ctx.shadowBlur=dp*14;ctx.fill();
    }
    ctx.shadowBlur=0;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();`;
// ---------- 创意实验室 3D 引擎 ----------
const PLAYGROUND_JS = String.raw`(function(){
  var cv=document.getElementById('pgCanvas');if(!cv)return;
  var ctx=cv.getContext('2d');if(!ctx)return;
  var W=0,H=0,DPR=1;
  function resize(){
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=cv.clientWidth;H=cv.clientHeight;
    cv.width=Math.floor(W*DPR);cv.height=Math.floor(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  resize();window.addEventListener('resize',resize);
  var N=260,form='ring',speed=1,hue=320,rotX=0.3,rotY=0,velX=0.0009,velY=0.004;
  var dragging=false,lx=0,ly=0;
  var base=[];
  for(var i=0;i<N;i++){base.push({t:i/N,ph:Math.random()*6.2832,jit:Math.random()});}
  function targets(form){
    var out=[],i,p;
    for(i=0;i<N;i++){
      p=base[i];
      if(form==='ring'){
        var ang=p.t*6.2832*3+Math.sin(p.t*12)*0.3;
        var rad=0.72+Math.sin(p.t*40)*0.06;
        out.push([Math.cos(ang)*rad,Math.sin(ang*2)*0.08+Math.sin(p.t*6)*0.12,Math.sin(ang)*rad]);
      } else if(form==='crystal'){
        var phi=(1+Math.sqrt(5))/2;
        var b=[[-1,phi,0],[1,phi,0],[-1,-phi,0],[1,-phi,0],[0,-1,phi],[0,1,phi],[0,-1,-phi],[0,1,-phi],[phi,0,-1],[phi,0,1],[-phi,0,-1],[-phi,0,1]];
        var v=b[(p.t*12)|0];var l=Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);
        var k=0.85+p.jit*0.12;
        out.push([v[0]/l*k,v[1]/l*k,v[2]/l*k]);
      } else {
        var turns=2.4;var a=p.t*6.2832*turns;var r=0.14+p.t*0.68;
        out.push([Math.cos(a)*r,Math.sin(a)*r,(p.t-0.5)*0.5+Math.sin(p.t*9)*0.08]);
      }
    }
    return out;
  }
  var cur=null,tgt=targets(form);
  cur=tgt.map(function(v){return [v[0],v[1],v[2]];});
  window.__pgForm=function(f){form=f;tgt=targets(f);};
  window.__pgSpeed=function(s){speed=Number(s)||1;};
  window.__pgHue=function(h){hue=Number(h)||320;};
  cv.addEventListener('pointerdown',function(e){dragging=true;lx=e.clientX;ly=e.clientY;cv.setPointerCapture&&cv.setPointerCapture(e.pointerId);});
  window.addEventListener('pointerup',function(){dragging=false;});
  window.addEventListener('pointermove',function(e){
    if(!dragging)return;var dx=e.clientX-lx,dy=e.clientY-ly;lx=e.clientX;ly=e.clientY;
    rotY+=dx*0.008;rotX+=dy*0.008;
  });
  function project(v,i){
    var x=v[0],y=v[1],z=v[2];
    var cy=Math.cos(rotY),sy=Math.sin(rotY);
    var x1=x*cy-z*sy,z1=x*sy+z*cy;
    var cx=Math.cos(rotX),sx=Math.sin(rotX);
    var y1=y*cx-z1*sx,z2=y*sx+z1*cx;
    var persp=3.2/(3.2-z2);
    var R=Math.min(W,H)*0.27;
    var c1=(hue+((i*2)%60))%360;
    return {x:W/2+x1*persp*R,y:H/2+y1*persp*R,z:z2,s:persp,h:c1};
  }
  var lastT=0;
  function frame(ts){
    var dt=Math.min(40,(lastT?ts-lastT:16));lastT=ts;
    if(!dragging){rotY+=velY*speed*dt/16;rotX+=velX*speed*dt/16;}
    for(var i=0;i<N;i++){
      cur[i][0]+=(tgt[i][0]-cur[i][0])*0.06;
      cur[i][1]+=(tgt[i][1]-cur[i][1])*0.06;
      cur[i][2]+=(tgt[i][2]-cur[i][2])*0.06;
    }
    ctx.clearRect(0,0,W,H);
    var g=ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,Math.min(W,H)*0.5);
    g.addColorStop(0,'hsla('+hue+',85%,65%,.16)');g.addColorStop(1,'hsla('+hue+',85%,65%,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(W/2,H/2,Math.min(W,H)*0.5,0,6.2832);ctx.fill();
    var pts=[];for(i=0;i<N;i++)pts.push(project(cur[i],i));
    pts.sort(function(a,b){return a.z-b.z;});
    for(i=0;i<pts.length;i++){
      var p=pts[i];var depth=(p.z+1)/2;
      var size=(1.2+depth*3.4)*p.s*0.6;
      ctx.beginPath();ctx.arc(p.x,p.y,size,0,6.2832);
      ctx.fillStyle='hsla('+p.h+',90%,'+(58+depth*22)+'%,'+(0.35+depth*0.62).toFixed(2)+')';
      ctx.shadowColor='hsla('+p.h+',95%,70%,.9)';ctx.shadowBlur=6+depth*16;
      ctx.fill();
    }
    ctx.shadowBlur=0;
    // 连线（近邻）
    if(N<=300){
      ctx.lineWidth=0.4;
      for(i=0;i<pts.length;i+=3){
        var a=pts[i];
        for(var j=i+1;j<Math.min(i+7,pts.length);j++){
          var b=pts[j];var dx=a.x-b.x,dy=a.y-b.y;var d=Math.sqrt(dx*dx+dy*dy);
          if(d<58){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle='hsla('+a.h+',90%,70%,'+(0.16*(1-d/58)).toFixed(2)+')';ctx.stroke();}
        }
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();`;

const PLAYGROUND_BIND = String.raw`(function(){
  document.querySelectorAll('[data-form]').forEach(function(b){
    b.addEventListener('click',function(){
      document.querySelectorAll('[data-form]').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on');
      if(window.__pgForm)window.__pgForm(b.getAttribute('data-form'));
    });
  });
  var sp=document.getElementById('pgSpeed');
  if(sp)sp.addEventListener('input',function(){if(window.__pgSpeed)window.__pgSpeed(sp.value);});
  var hu=document.getElementById('pgHue');
  if(hu)hu.addEventListener('input',function(){if(window.__pgHue)window.__pgHue(hu.value);});
  var fs=document.getElementById('pgFull');
  if(fs)fs.addEventListener('click',function(){
    var st=document.querySelector('.pg-stage');
    if(!document.fullscreenElement){if(st&&st.requestFullscreen)st.requestFullscreen();}
    else{if(document.exitFullscreen)document.exitFullscreen();}
  });
})();`;
const GLOBAL_JS = String.raw`(function(){
  var btn=document.getElementById('themeToggle');
  function apply(t){document.documentElement.setAttribute('data-theme',t);try{localStorage.setItem('elysia-theme',t);}catch(e){}var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'#f7f4fb':'#070812');window.dispatchEvent(new CustomEvent('themechange',{detail:t}));}
  var cur=document.documentElement.getAttribute('data-theme')||'dark';
  if(btn)btn.addEventListener('click',function(){cur=cur==='dark'?'light':'dark';apply(cur);});
  window.__applyTheme=apply;
  window.__toast=function(msg){var el=document.getElementById('toast');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(window.__tt);window.__tt=setTimeout(function(){el.classList.remove('show');},2200);};

  var revealAll=function(){document.querySelectorAll('.reveal').forEach(function(el){el.classList.add('in');});};
  try{
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.06});
    document.querySelectorAll('.reveal').forEach(function(el,i){el.style.transitionDelay=(Math.min(i,7)*50)+'ms';io.observe(el);});
  }catch(e){revealAll();}
  setTimeout(revealAll,1800);

  // 液态玻璃 Spotlight + 3D 倾斜
  if(window.matchMedia&&window.matchMedia('(pointer:fine)').matches){
    document.querySelectorAll('.b').forEach(function(card){
      card.addEventListener('pointermove',function(e){
        var r=card.getBoundingClientRect();
        var mx=e.clientX-r.left,my=e.clientY-r.top;
        card.style.setProperty('--mx',mx+'px');
        card.style.setProperty('--my',my+'px');
        var rx=((my-r.height/2)/r.height)*-5,ry=((mx-r.width/2)/r.width)*5;
        card.style.transform='perspective(900px) rotateX('+rx.toFixed(2)+'deg) rotateY('+ry.toFixed(2)+'deg) translateY(-4px)';
      });
      card.addEventListener('pointerleave',function(){card.style.transform='';});
    });
  }

  // 打字机身份轮播
  var tw=document.querySelector('.typer .tw');
  if(tw){
    var roleList=[];try{roleList=JSON.parse(tw.getAttribute('data-roles')||'[]');}catch(e){}
    if(roleList&&roleList.length){
      var ridx=0,rch=0,rdel=false;
      (function tick(){
        var word=String(roleList[ridx]||'');
        if(!word){return;}
        if(!rdel){rch++;if(rch>word.length){rdel=true;setTimeout(tick,1400);return;}}
        else{rch--;if(rch<0){rdel=false;ridx=(ridx+1)%roleList.length;rch=0;}}
        tw.textContent=word.slice(0,rch);
        setTimeout(tick,rdel?45:90);
      })();
    }
  }

  // 实时时钟
  var clk=document.getElementById('clock');
  if(clk){
    (function upd(){
      var d=new Date();
      var p=function(n){return (n<10?'0':'')+n;};
      clk.textContent=p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds());
      setTimeout(upd,1000);
    })();
  }

  document.addEventListener('click',function(e){
    var b=e.target.closest('.copy-btn');
    if(b){var pre=b.parentElement.querySelector('code');if(!pre)return;var txt=pre.textContent||'';
      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(function(){b.textContent='コピー完了';setTimeout(function(){b.textContent='コピー';},1600);window.__toast('コードをコピーしました');});}
      else{window.__toast('この環境ではクリップボードを使えません');}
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
    var input=document.getElementById('cmdkInput'),cmdList=document.getElementById('cmdkList');
    var items=[];try{items=JSON.parse(document.getElementById('cmdkData').textContent||'[]');}catch(e){}
    var sel=0,shown=[];
    function render(){
      var q=(input.value||'').toLowerCase().trim();
      shown=items.filter(function(it){return !q||(it.label+' '+(it.sub||'')).toLowerCase().indexOf(q)>=0;}).slice(0,12);
      if(!shown.length){cmdList.innerHTML='<div class="cmdk-empty">一致する結果がありません</div>';return;}
      cmdList.innerHTML=shown.map(function(it,i){return '<div class="cmdk-item'+(i===sel?' sel':'')+'" data-i="'+i+'"><span class="cmdk-ic">'+it.icon+'</span><span class="cmdk-label">'+it.label+'<small>'+(it.sub||'')+'</small></span></div>';}).join('');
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
    cmdList.addEventListener('click',function(e){var it=e.target.closest('.cmdk-item');if(it)go(Number(it.getAttribute('data-i')));});
  }

  // 格言切换
  document.querySelectorAll('[data-quote-next]').forEach(function(b){
    b.addEventListener('click',function(){
      var el=document.getElementById('quoteText');if(!el)return;
      var arr=[];try{arr=JSON.parse(el.getAttribute('data-quotes')||'[]');}catch(e){}
      if(!arr.length)return;
      var i=Number(el.getAttribute('data-i')||0);i=(i+1)%arr.length;el.setAttribute('data-i',i);el.textContent=arr[i];
    });
  });
})();`;

function renderHeadline(text) {
  const raw = String(text || "こんにちは。わたしのデジタル空間へ。");
  const m = raw.match(/^([^，,]+[，,])\s*(.*)$/);
  if (m && m[2]) return '<em>' + escapeHtml(m[1]) + '</em>' + escapeHtml(m[2]);
  return escapeHtml(raw) + '<em>。</em>';
}

function renderAvatar(settings) {
  const url = safeUrl(settings.avatar_url);
  return '<div class="avatar">' + (url
    ? '<img src="' + escapeHtml(settings.avatar_url) + '" alt="アバター" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';" /><div style="display:none;width:100%;height:100%">' + sigilSvg() + '</div>'
    : sigilSvg()) + '</div>';
}

function cmdPanel(settings, posts, projects) {
  const items = [
    { icon: "⌂", label: "ホーム", sub: "クリスタルなトップ", href: "/" },
    { icon: "✎", label: "ブログ", sub: "すべての記事", href: "/blog" },
    { icon: "◈", label: "制作実績", sub: "プロジェクトと動画", href: "/projects" },
    { icon: "✦", label: "ラボ", sub: "3D インタラクティブ", href: "/playground" },
    { icon: "◉", label: "プロフィール", sub: "経歴とツール", href: "/about" },
    { icon: "✉", label: "ゲストブック", sub: "メッセージを残す", href: "/guestbook" },
    { icon: "⚙", label: "管理", sub: "サイト管理", href: "/admin" },
    { icon: "◐", label: "テーマを切り替え", sub: "好みを記憶します", theme: true },
  ];
  for (const p of (posts || []).slice(0, 40)) items.push({ icon: "✎", label: p.title, sub: "ブログ記事", href: "/blog/" + encodeURIComponent(p.slug) });
  for (const p of (projects || []).slice(0, 40)) items.push({ icon: "◈", label: p.title, sub: "プロジェクト", href: "/projects" });
  const data = JSON.stringify(items).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  return String.raw`<div class="cmdk" id="cmdk">
    <div class="cmdk-box">
      <input class="cmdk-input" id="cmdkInput" placeholder="記事・作品を検索、またはページへ移動…" autocomplete="off" />
      <div class="cmdk-list" id="cmdkList"></div>
    </div>
  </div>
  <script type="application/json" id="cmdkData">${data}</script>`;
}

function layout(title, settings, body, active = "", extra = {}) {
  const navItem = (href, label, key) => '<a href="' + href + '" class="' + (active === key ? "active" : "") + '">' + label + '</a>';
  return String.raw`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#070812" />
<title>${escapeHtml(title)} · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>${STYLE}</style>
</head>
<body>
<canvas id="dust" aria-hidden="true"></canvas>
${extra.progress ? '<div class="progress-bar" id="readProgress"></div>' : ""}
<header class="site-header">
  <div class="wrap nav">
    <a class="brand" href="/">${escapeHtml(settings.site_name)}</a>
    <div class="nav-links">
      ${navItem("/", "ホーム", "home")}
      ${navItem("/blog", "ブログ", "blog")}
      ${navItem("/projects", "制作実績", "projects")}
      ${navItem("/playground", "ラボ", "playground")}
      ${navItem("/about", "プロフィール", "about")}
      ${navItem("/guestbook", "ゲストブック", "guestbook")}
      ${navItem("/admin", "管理", "admin")}
      <button class="icon-btn" id="themeToggle" title="テーマ切替" aria-label="ライト／ダークを切り替え">◐</button>
      <span class="kbd">Ctrl K</span>
    </div>
  </div>
</header>
<main class="wrap">${body}</main>
<footer><div class="wrap footer-in">
  <span>© ${new Date().getFullYear()} ${escapeHtml(settings.site_name)} · 好奇心で星海を灯す</span>
  <span>Cloudflare Workers + D1 · v${VERSION}</span>
</div></footer>
<div class="toast" id="toast"></div>
${extra.cmdk || ""}
<script>${DUST_JS}</script>
<script>${GLOBAL_JS}</script>
${extra.extraScript || ""}
</body>
</html>`;
}
// ---------- 组件 ----------
function kindBadge(kind) {
  if (kind === "video") return '<span class="badge video">動画</span>';
  if (kind === "interactive") return '<span class="badge interactive">インタラクティブ</span>';
  if (kind === "wip") return '<span class="badge wip">WIP</span>';
  return '<span class="badge live">LIVE</span>';
}
function renderProjectCard(p) {
  const kind = projectKind(p);
  const tags = String(p.tech_stack || "").split(",").map((t) => t.trim()).filter(Boolean)
    .filter((t) => !/^(wip|oss|open source|视频|動画|video|3d|互动|インタラクティブ|interactive)$/i.test(t)).slice(0, 3)
    .map((t) => '<span class="chip">' + escapeHtml(t) + '</span>').join("");
  const cover = safeUrl(p.cover_url)
    ? '<img src="' + escapeHtml(p.cover_url) + '" alt="' + escapeHtml(p.title) + '" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';" /><div style="display:none;width:100%;height:100%">' + coverSvg(p.title, p.id, kind) + '</div>'
    : coverSvg(p.title, p.id, kind);
  return '<article class="pcard" data-open="' + p.id + '" data-kind="' + kind + '" data-tech="' + escapeHtml(String(p.tech_stack || "").toLowerCase()) + '" data-title="' + escapeHtml(String(p.title || "").toLowerCase()) + '">' +
    '<div class="pcover">' + cover + kindBadge(kind) + '</div>' +
    '<div class="pbody"><h3>' + escapeHtml(p.title) + '</h3><p>' + escapeHtml(p.description) + '</p>' +
    (tags ? '<div class="chips">' + tags + '</div>' : '') + '</div></article>';
}
function renderPostItem(post) {
  return '<article class="post-item"><h3><a href="/blog/' + encodeURIComponent(post.slug) + '">' + escapeHtml(post.title) + '</a></h3>' +
    '<div class="meta">' + escapeHtml((post.created_at || "").slice(0, 10)) + (post.tags ? ' · ' + escapeHtml(post.tags) : "") + ' · 約 ' + estimateReadTime(post.content) + ' 分</div>' +
    '<p>' + escapeHtml(post.summary) + '</p></article>';
}
function renderNowCard(items) {
  return '<div class="now-list">' + items.slice(0, 4).map((it) =>
    '<div class="now-item"><div class="ic">' + escapeHtml(it.icon || "◈") + '</div><div class="tx">' + escapeHtml(it.label || "") + '</div><div class="dt">' + escapeHtml(it.detail || "") + '</div></div>'
  ).join("") + '</div>';
}
function renderSkillCard(groups) {
  return groups.map((g) => {
    const color = ["violet", "cyan", "pink", "gold"].includes(g.color) ? g.color : "violet";
    return '<div class="skill-group"><h4><span class="skill-mark ' + color + '"></span>' + escapeHtml(g.name || "") + '</h4>' +
      '<div class="chips">' + (g.items || []).slice(0, 8).map((i) => '<span class="chip">' + escapeHtml(i) + '</span>').join("") + '</div></div>';
  }).join("");
}
function renderStats(postsN, projN, msgN, tagN) {
  const stats = [[postsN, "記事"], [projN, "作品"], [msgN, "メッセージ"], [tagN, "タグ"]];
  return '<div class="stat-grid">' + stats.map((s) =>
    '<div class="stat"><div class="num">' + s[0] + '</div><div class="lbl">' + s[1] + '</div></div>'
  ).join("") + '</div>';
}
function renderQuoteCard(quotes) {
  const arr = (quotes && quotes.length) ? quotes : ["好奇心を忘れず、着想を形にする。"];
  const data = JSON.stringify(arr).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  return '<div class="quote-text" id="quoteText" data-quotes="' + escapeHtml(data) + '" data-i="0">' + escapeHtml(arr[0]) + '</div>' +
    '<div class="quote-actions"><button class="cta ghost" type="button" data-quote-next="1">つぎの言葉 ✦</button></div>';
}
function renderMessageWall(messages) {
  if (!messages.length) return '<div class="meta">まだメッセージはありません。最初のひとことをどうぞ。</div>';
  return '<div class="bubble-wrap">' + messages.slice(0, 3).map((m) =>
    '<div class="bubble"><b>' + escapeHtml(clamp(m.nickname, 12)) + '</b>' + escapeHtml(clamp(stripTags(m.message), 60)) + '</div>'
  ).join("") + '</div>';
}
function renderPortals(settings) {
  const items = [
    { href: "/playground", icon: "✦", t: "ラボ", s: "3D インタラクティブ" },
    { href: "/about", icon: "◉", t: "経歴タイムライン", s: "歩み" },
    { href: "/projects", icon: "◈", t: "すべての作品", s: "プロジェクト一覧" },
    { href: "/guestbook", icon: "✉", t: "ゲストブック", s: "足あとを残す" },
  ];
  if (safeUrl(settings.github_url)) items.push({ href: settings.github_url, icon: "⌥", t: "GitHub", s: "リポジトリ", ext: true });
  if (safeUrl(settings.bilibili_url)) items.push({ href: settings.bilibili_url, icon: "▷", t: "Bilibili", s: "動画チャンネル", ext: true });
  if (settings.email) items.push({ href: "mailto:" + settings.email, icon: "✉", t: "メール", s: "連絡先", ext: true });
  return '<div class="portal-grid">' + items.slice(0, 6).map((p) =>
    '<a class="portal" href="' + escapeHtml(p.href) + '"' + (p.ext ? ' target="_blank" rel="noopener"' : '') + '><span class="pi">' + p.icon + '</span><span><span class="pt">' + escapeHtml(p.t) + '</span><span class="ps">' + escapeHtml(p.s) + '</span></span></a>'
  ).join("") + '</div>';
}

// ---------- 首页 ----------
function renderHome(settings, data) {
  const { posts, projects, stats, messages } = data;
  const social = [
    safeUrl(settings.github_url) ? '<a class="cta" href="' + escapeHtml(settings.github_url) + '" target="_blank" rel="noopener">GitHub ↗</a>' : "",
    safeUrl(settings.bilibili_url) ? '<a class="cta" href="' + escapeHtml(settings.bilibili_url) + '" target="_blank" rel="noopener">Bilibili ↗</a>' : "",
    settings.email ? '<a class="cta" href="mailto:' + escapeHtml(settings.email) + '">メール ✉</a>' : "",
  ].filter(Boolean).join("");
  const roles = [settings.role || "デジタルクリエイター", "フルスタックエンジニア", "ビジュアルとモーション", "AI アプリの探究者"];
  const rolesJson = JSON.stringify(roles).replace(/</g, "\\u003c");
  const statusPills = [
    '<span class="pill"><span class="dot"></span>' + escapeHtml(settings.status_text || "オンライン") + '</span>',
    settings.location ? '<span class="pill">📍 <b>' + escapeHtml(settings.location) + '</b></span>' : "",
    '<span class="pill clock">🕒 <b id="clock">--:--:--</b></span>',
  ].filter(Boolean).join("");
  const hero = '<section class="b b-hero reveal"><div class="eyebrow">Digital space · クリスタル</div>' +
    '<div class="hero-inner"><div>' +
    '<div style="display:flex;align-items:center;gap:16px;margin-bottom:6px;">' + renderAvatar(settings) + '<div class="typer"><span>わたしは&nbsp;</span><span class="tw" data-roles="' + escapeHtml(rolesJson) + '">' + escapeHtml(roles[0]) + '</span></div></div>' +
    '<h1 class="hero-title">' + renderHeadline(settings.headline) + '</h1>' +
    '<p class="hero-desc" style="color:var(--muted);margin:0 0 14px;max-width:520px;">' + escapeHtml(settings.bio) + '</p>' +
    '<div class="pill-row">' + statusPills + '</div>' +
    '<div class="cta-row"><a class="cta primary" href="/projects">作品を見る →</a><a class="cta" href="/playground">ラボに入る ✦</a><a class="cta" href="/guestbook">ゲストブック</a>' + social + '</div>' +
    '</div><div class="crystal-wrap"><canvas id="crystal" aria-label="ドラッグで回転できる 3D クリスタルリング"></canvas><div class="crystal-hint">ドラッグで回転 · ホイールで拡大</div></div></div>' +
    '</section>';
  const statsCard = '<section class="b b-stats reveal"><div class="eyebrow">サイトデータ</div>' + renderStats(stats.posts, stats.projects, stats.messages, stats.tags) + '</section>';
  const nowCard = '<section class="b b-now reveal"><div class="eyebrow">Now · 取り組み中</div>' + renderNowCard(settings.now_items) + '</section>';
  const skillCard = '<section class="b b-skills reveal"><div class="eyebrow">スキルマトリクス</div>' + renderSkillCard(settings.skill_groups) + '</section>';
  const projCard = '<section class="b b-projects reveal"><div class="eyebrow">Selected Works</div>' +
    '<div class="grid-projects">' + (projects.slice(0, 4).map(renderProjectCard).join("") || '<div class="empty">作品はまだありません</div>') + '</div>' +
    '<div style="margin-top:16px;"><a class="cta" href="/projects">すべての作品を見る →</a></div></section>';
  const sideCard = '<aside class="b b-side reveal"><div class="side-card"><div class="eyebrow">最新の記事</div>' +
    (posts.slice(0, 3).map((p) => '<div class="mini-post"><a href="/blog/' + encodeURIComponent(p.slug) + '">' + escapeHtml(p.title) + '</a><div class="m">' + escapeHtml((p.created_at || "").slice(0, 10)) + '</div></div>').join("") || '<div class="meta">記事はまだありません</div>') +
    '<div style="margin-top:12px;"><a href="/blog">すべての記事 →</a></div></div></aside>';
  const quoteCard = '<section class="b b-quote reveal"><div class="eyebrow">ひらめきの断片</div>' + renderQuoteCard(settings.quotes) + '</section>';
  const msgWall = '<section class="b b-msgwall reveal"><div class="eyebrow">最新メッセージ</div>' + renderMessageWall(messages) + '<div style="margin-top:14px;"><a href="/guestbook">ゲストブックへ →</a></div></section>';
  const portalCard = '<section class="b b-portal reveal"><div class="eyebrow">クイックリンク</div>' + renderPortals(settings) + '</section>';
  const blogItems = posts.slice(0, 3).map(renderPostItem).join("") || '<div class="empty">記事はまだありません。管理画面から公開できます</div>';
  const blogCard = '<section class="b b-blog reveal"><div class="eyebrow">ブログ · 最新情報</div><div class="post-list' + (posts.length <= 1 ? ' single' : '') + '">' + blogItems + '</div></section>';
  const body = '<div class="bento">' + hero + statsCard + nowCard + skillCard + projCard + sideCard + quoteCard + msgWall + portalCard + blogCard + '</div>';
  return layout("ホーム", settings, body, "home", {
    cmdk: cmdPanel(settings, posts, projects),
    extraScript: '<script>' + CRYSTAL_JS + '</script><script>' + PROJ_MODAL_JS + '</script>',
  });
}

// 作品详情弹窗（B 站嵌入 + 试玩）
const PROJ_MODAL_JS = String.raw`(function(){
  function bvid(s){var m=String(s||'').match(/BV([0-9A-Za-z]{10})/);return m?'BV'+m[1]:'';}
  function iso(iso){return /(\/playground|\/game|three|interactive|demo)/i.test(String(iso||''));}
  function kind(p){var t=String(p.tech_stack||'').toLowerCase();if(bvid(p.demo_url)||t.indexOf('视频')>=0||t.indexOf('動画')>=0||t.indexOf('video')>=0)return 'video';if(iso(p.demo_url)||t.indexOf('3d')>=0||t.indexOf('互动')>=0||t.indexOf('インタラクティブ')>=0||t.indexOf('webgl')>=0)return 'interactive';return 'web';}
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function openModal(projects,id){
    var p=projects.filter(function(x){return x.id===id;})[0];if(!p)return;
    var k=kind(p);var html='';
    if(k==='video'&&bvid(p.demo_url)){
      var bv=bvid(p.demo_url);
      html+='<div class="embed"><iframe src="https://player.bilibili.com/player.html?bvid='+bv+'&autoplay=0&high_quality=1&danmaku=0" scrolling="no" frameborder="0" allowfullscreen="true"></iframe></div>';
      html+='<div class="embed-note">Bilibili 公式プレーヤー · '+bv+'</div>';
      html+='<div class="cta-row"><a class="cta primary" href="https://www.bilibili.com/video/'+bv+'" target="_blank" rel="noopener">Bilibili で視聴 ↗</a></div>';
    } else if(k==='interactive'&&p.demo_url){
      html+='<div class="cta-row"><a class="cta primary" href="'+esc(p.demo_url)+'" target="_blank" rel="noopener">フルスクリーンで試す ↗</a><a class="cta" href="'+esc(p.demo_url)+'" target="_blank" rel="noopener">新しいウィンドウで開く ↗</a></div>';
      html+='<div class="embed-note" style="margin-top:10px;">インタラクティブ作品は新しいウィンドウまたはフルスクリーンでの実行が最適です。</div>';
    }
    var tags=String(p.tech_stack||'').split(',').map(function(t){return t.trim();}).filter(Boolean).map(function(t){return '<span class="chip">'+esc(t)+'</span>';}).join('');
    var cover=p.cover_url?'<img src="'+esc(p.cover_url)+'" alt=""/>':'';
    document.getElementById('mdCover').innerHTML=cover||'';
    document.getElementById('mdBody').innerHTML='<div class="eyebrow">プロジェクト詳細</div><h2>'+esc(p.title)+'</h2><p style="color:var(--muted)">'+esc(p.description)+'</p><div class="chips" style="margin:14px 0;">'+tags+'</div>'+html+(p.repo_url?'<div class="cta-row" style="margin-top:12px;"><a class="cta" href="'+esc(p.repo_url)+'" target="_blank" rel="noopener">ソースを見る ↗</a></div>':'');
    document.getElementById('projModal').classList.add('open');
  }
  window.__projModal=openModal;
  var mask=document.getElementById('projModal');
  if(mask){mask.addEventListener('click',function(e){if(e.target===mask)mask.classList.remove('open');});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')mask.classList.remove('open');});}
})();`;
// ---------- 博客列表 ----------
function renderBlog(settings, posts) {
  const tags = [...new Set(posts.flatMap((p) => String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean)))];
  const clientPosts = posts.map((p) => ({ title: p.title, slug: p.slug, summary: p.summary, tags: p.tags, created_at: p.created_at, read: estimateReadTime(p.content) }));
  const data = JSON.stringify(clientPosts).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const body = String.raw`<h1 class="page-title">ブログ</h1>
<p class="page-sub">思考と実践、残しておきたい瞬間を綴ります。</p>
<div class="toolbar"><input class="search" id="searchInput" placeholder="タイトル・概要・タグで検索…" oninput="filterPosts()" /></div>
<div class="filter-chips" id="tagBar" style="margin-bottom:22px;">
  <button class="filter-chip active" data-tag="" onclick="setTag(this,'')">すべて</button>
  ${tags.map((t) => '<button class="filter-chip" data-tag="' + escapeHtml(t) + '" onclick="setTag(this,\'' + escapeHtml(t).replace(/'/g, "\\'") + '\')">' + escapeHtml(t) + '</button>').join("")}
</div>
<div class="post-list" id="postList"></div>
<script type="application/json" id="postsData">${data}</script>
<script>
var ALL_POSTS=JSON.parse(document.getElementById('postsData').textContent);var ACTIVE_TAG='';
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function setTag(el,t){ACTIVE_TAG=t;document.querySelectorAll('#tagBar .filter-chip').forEach(function(x){x.classList.remove('active');});el.classList.add('active');filterPosts();}
function filterPosts(){var q=document.getElementById('searchInput').value.toLowerCase().trim();var list=ALL_POSTS.filter(function(p){var tagOk=!ACTIVE_TAG||String(p.tags||'').split(',').map(function(x){return x.trim();}).indexOf(ACTIVE_TAG)>=0;var s=(p.title+' '+p.summary+' '+p.tags).toLowerCase();return tagOk&&(!q||s.indexOf(q)>=0);});document.getElementById('postList').innerHTML=list.map(function(p){return '<article class="post-item"><h3><a href="/blog/'+encodeURIComponent(p.slug)+'">'+esc(p.title)+'</a></h3><div class="meta">'+esc(String(p.created_at||'').slice(0,10))+(p.tags?' · '+esc(p.tags):'')+' · 約 '+p.read+' 分</div><p>'+esc(p.summary)+'</p></article>';}).join('')||'<div class="empty">一致する記事がありません</div>';}
filterPosts();
</script>`;
  return layout("ブログ", settings, body, "blog");
}

// ---------- 博客详情 ----------
function renderBlogDetail(settings, post, likeCount, prevPost, nextPost) {
  const rendered = renderMarkdown(post.content);
  const read = estimateReadTime(post.content);
  const pn = '<div class="prevnext">' +
    (prevPost ? '<a class="pn" href="/blog/' + encodeURIComponent(prevPost.slug) + '"><div class="l">← 前の記事</div><div class="t">' + escapeHtml(prevPost.title) + '</div></a>' : '<div></div>') +
    (nextPost ? '<a class="pn" href="/blog/' + encodeURIComponent(nextPost.slug) + '"><div class="l">次の記事 →</div><div class="t">' + escapeHtml(nextPost.title) + '</div></a>' : '<div></div>') +
    '</div>';
  const body = String.raw`<a class="cta" href="/blog" style="display:inline-flex;margin-top:30px;">← ブログに戻る</a>
<div class="article-layout" style="margin-top:20px;">
  <article class="prose">
    <div class="meta">${escapeHtml((post.created_at || "").slice(0, 10))}${post.tags ? ' · ' + escapeHtml(post.tags) : ''} ・約 ${read} 分で読めます</div>
    <h1>${escapeHtml(post.title)}</h1>
    ${post.summary ? '<p style="color:var(--muted);font-size:1.05rem;">' + escapeHtml(post.summary) + '</p>' : ''}
    <div id="postBody">${rendered.html}</div>
    <div class="like-row">
      <button class="like-btn" id="likeBtn" type="button" data-id="${post.id}"><span class="heart">♡</span> いいね <b id="likeCount">${likeCount}</b></button>
      <span class="meta">役に立ったら、いいねで応援してください。</span>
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
    if(liked){window.__toast('すでにいいね済みです');return;}
    fetch('/api/posts/${post.id}/like',{method:'POST'}).then(function(r){return r.json();}).then(function(d){
      if(d.ok){liked=true;try{localStorage.setItem('liked-post-${post.id}','1');}catch(e){}
        btn.classList.add('liked');btn.querySelector('.heart').textContent='♥';
        document.getElementById('likeCount').textContent=d.count;window.__toast('いいねをありがとうございます！');
      }else{window.__toast(d.error||'いいねに失敗しました');}
    }).catch(function(){window.__toast('通信エラーが発生しました');});
  });
})();
</script>`;
  return layout(post.title, settings, body, "blog", { progress: true });
}

// ---------- 作品集 ----------
function renderProjects(settings, projects) {
  const client = projects.map((p) => ({ id: p.id, title: p.title, description: p.description, tech_stack: p.tech_stack, demo_url: p.demo_url, repo_url: p.repo_url, cover_url: p.cover_url, sort_order: p.sort_order }));
  const data = JSON.stringify(client).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const body = String.raw`<h1 class="page-title">制作実績</h1>
<p class="page-sub">着想から形へ。ひとつひとつのプロジェクトを丁寧に表現しています。カードをクリックすると詳細と動画を確認できます。</p>
<div class="toolbar"><input class="search" id="projSearch" placeholder="プロジェクト名・技術スタックで検索…" oninput="filterProjects()" /></div>
<div class="filter-chips" id="projCats" style="margin-bottom:16px;">
  <button class="filter-chip active" data-cat="all" onclick="setCat(this,'all')">すべて</button>
  <button class="filter-chip" data-cat="web" onclick="setCat(this,'web')">Web・開発</button>
  <button class="filter-chip" data-cat="video" onclick="setCat(this,'video')">動画作品</button>
  <button class="filter-chip" data-cat="interactive" onclick="setCat(this,'interactive')">3D・インタラクティブ</button>
</div>
<div class="grid-projects" id="projGrid"></div>
<div class="modal-mask" id="projModal"><div class="modal"><div class="modal-cover" id="mdCover"></div><div class="modal-body" id="mdBody"></div></div></div>
<script type="application/json" id="projectsData">${data}</script>
<script>
var PROJECTS=JSON.parse(document.getElementById('projectsData').textContent);var CAT='all';
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function bvid(s){var m=String(s||'').match(/BV([0-9A-Za-z]{10})/);return m?'BV'+m[1]:'';}
function kindOf(p){var t=String(p.tech_stack||'').toLowerCase();if(bvid(p.demo_url)||t.indexOf('视频')>=0||t.indexOf('動画')>=0||t.indexOf('video')>=0)return 'video';if(/(\/playground|\/game|three|interactive|demo)/i.test(String(p.demo_url||''))||t.indexOf('3d')>=0||t.indexOf('互动')>=0||t.indexOf('インタラクティブ')>=0||t.indexOf('webgl')>=0)return 'interactive';return 'web';}
function badge(k){if(k==='video')return '<span class="badge video">動画</span>';if(k==='interactive')return '<span class="badge interactive">インタラクティブ</span>';return '<span class="badge live">LIVE</span>';}
function cover(t,id,k){var h=2166136261;var s=String(t||'')+'|'+id;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}h=h>>>0;var pal=[['#f472b6','#c084fc'],['#c084fc','#38bdf8'],['#38bdf8','#f472b6'],['#f9d5a1','#c084fc']];var p=pal[h%pal.length];var gid='mg'+(h%99999);return '<svg class="gen-cover" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+p[0]+'"/><stop offset="1" stop-color="'+p[1]+'"/></linearGradient></defs><rect width="400" height="160" fill="url(#'+gid+')"/><circle cx="200" cy="80" r="'+(34+h%30)+'" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2"/><circle cx="200" cy="80" r="'+(64+h%24)+'" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5"/><path d="M0 130 Q 100 80 200 130 T 400 130" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/></svg>';}
function tagsOf(t){return String(t||'').split(',').map(function(x){return x.trim();}).filter(function(x){return x&&!/^(wip|oss|open source|视频|動画|video|3d|互动|インタラクティブ|interactive)$/i.test(x);});}
function render(){
  var q=document.getElementById('projSearch').value.toLowerCase().trim();
  var list=PROJECTS.filter(function(p){var k=kindOf(p);var ok=CAT==='all'||k===CAT;var s=(p.title+' '+p.description+' '+p.tech_stack).toLowerCase();return ok&&(!q||s.indexOf(q)>=0);});
  document.getElementById('projGrid').innerHTML=list.map(function(p){var k=kindOf(p);var tags=tagsOf(p.tech_stack).slice(0,4).map(function(t){return '<span class="chip">'+esc(t)+'</span>';}).join('');
    return '<article class="pcard" data-open="'+p.id+'"><div class="pcover">'+(p.cover_url?'<img src="'+esc(p.cover_url)+'" alt="" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';"/><div style="display:none;width:100%;height:100%">'+cover(p.title,p.id,k)+'</div>':cover(p.title,p.id,k))+badge(k)+'</div><div class="pbody"><h3>'+esc(p.title)+'</h3><p>'+esc(p.description)+'</p>'+(tags?'<div class="chips">'+tags+'</div>':'')+'</div></article>';
  }).join('')||'<div class="empty">一致するプロジェクトがありません</div>';
}
function setCat(el,c){CAT=c;document.querySelectorAll('#projCats .filter-chip').forEach(function(x){x.classList.remove('active');});el.classList.add('active');render();}
document.getElementById('projGrid').addEventListener('click',function(e){var c=e.target.closest('[data-open]');if(!c)return;if(e.target.closest('a'))return;if(window.__projModal)window.__projModal(PROJECTS,Number(c.getAttribute('data-open')));});
render();
</script>
<script>${PROJ_MODAL_JS}</script>`;
  return layout("制作実績", settings, body, "projects");
}

// ---------- 创意实验室 ----------
function renderPlayground(settings) {
  const body = String.raw`<h1 class="page-title">ラボ</h1>
<p class="page-sub">気軽に触れる 3D の星海。ドラッグで視点を回し、形を切り替え、色とリズムを自分好みに。</p>
<div class="pg-stage">
  <canvas id="pgCanvas" aria-label="インタラクティブな 3D 粒子の星海"></canvas>
  <div class="pg-hud">
    <span class="pill"><span class="dot"></span>リアルタイム描画</span>
    <span class="pill">ドラッグで回転</span>
  </div>
</div>
<div class="pg-tools">
  <span class="pg-label">フォルム</span>
  <button class="pg-btn on" data-form="ring">リング</button>
  <button class="pg-btn" data-form="crystal">クリスタル</button>
  <button class="pg-btn" data-form="spiral">スパイラル</button>
  <span class="pg-label" style="margin-left:10px;">スピード</span>
  <input class="pg-range" id="pgSpeed" type="range" min="0" max="3" step="0.1" value="1" />
  <span class="pg-label">色相</span>
  <input class="pg-range" id="pgHue" type="range" min="0" max="360" step="1" value="320" />
  <button class="pg-btn" id="pgFull">フルスクリーン ⛶</button>
</div>
<p class="page-sub" style="margin-top:20px;font-size:.86rem;">このページ自体がビジュアルの実験場です。今後 Three.js のミニゲームやインタラクティブ作品を追加していきます。</p>
<script>${PLAYGROUND_JS}</script>
<script>${PLAYGROUND_BIND}</script>`;
  return layout("ラボ", settings, body, "playground");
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
  const body = '<h1 class="page-title">プロフィール</h1><p class="page-sub">わたしについて。何をしているか、どんな道を歩いてきたか、日々使っている道具。</p>' +
    '<section class="b reveal" style="margin-bottom:18px;"><div class="eyebrow">自己紹介</div>' +
    '<div style="display:flex;gap:22px;align-items:flex-start;flex-wrap:wrap;">' + renderAvatar(settings) +
    '<div style="flex:1;min-width:240px;"><h2 style="margin:0 0 8px;">' + escapeHtml(settings.role || settings.headline) + '</h2>' +
    '<p style="color:var(--muted);margin:0 0 14px;">' + escapeHtml(settings.bio) + '</p>' +
    (settings.bio_long ? '<p style="color:var(--muted);margin:0 0 14px;">' + escapeHtml(settings.bio_long) + '</p>' : '') +
    '<div class="chips">' + String(settings.skills || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => '<span class="chip">' + escapeHtml(s) + '</span>').join("") + '</div></div></div></section>' +
    '<section class="b reveal" style="margin-bottom:18px;"><div class="eyebrow">経歴・タイムライン</div><div class="timeline">' + tl + '</div></section>' +
    '<section class="b reveal"><div class="eyebrow">Uses & Links · ツール＆環境</div><div class="tool-grid">' + tools + '</div></section>';
  return layout("プロフィール", settings, body, "about");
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
  const body = String.raw`<h1 class="page-title">ゲストブック</h1>
<p class="page-sub">ひとことでも、考えでも、あいさつだけでも。あなたの足あとがここに残ります。</p>
<section class="b reveal">
  <div class="eyebrow">メッセージを書く</div>
  <form class="gb-form" id="gbForm">
    <input class="search" id="gbNick" placeholder="ニックネーム *" maxlength="24" required />
    <textarea class="search" id="gbMsg" placeholder="メッセージ… *" maxlength="500" style="min-height:110px;resize:vertical;" required></textarea>
    <input class="search" id="gbWeb" placeholder="Web サイト（任意）" maxlength="120" />
    <div><button class="cta primary" type="submit">投稿する</button> <span class="meta" id="gbHint">ニックネーム 2〜24 文字、本文 2〜500 文字</span></div>
  </form>
</section>
<div class="gb-list" id="gbList">${list || '<div class="empty">まだメッセージはありません。最初のひとことをどうぞ。</div>'}</div>
<script>
(function(){
  var form=document.getElementById('gbForm');
  form.addEventListener('submit',function(e){e.preventDefault();
    var nick=document.getElementById('gbNick').value.trim();var msg=document.getElementById('gbMsg').value.trim();var web=document.getElementById('gbWeb').value.trim();
    if(nick.length<2||nick.length>24){window.__toast('ニックネームは 2〜24 文字で入力してください');return;}
    if(msg.length<2||msg.length>500){window.__toast('本文は 2〜500 文字で入力してください');return;}
    var btn=form.querySelector('button[type=submit]');btn.disabled=true;btn.textContent='送信中…';
    fetch('/api/guestbook',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname:nick,message:msg,website:web})})
      .then(function(r){return r.json().then(function(d){return {s:r.status,d:d};});})
      .then(function(x){if(x.s===201){window.__toast('メッセージを投稿しました');form.reset();setTimeout(function(){location.reload();},700);}else{window.__toast(x.d.error||'投稿に失敗しました');btn.disabled=false;btn.textContent='投稿する';}})
      .catch(function(){window.__toast('通信エラーが発生しました');btn.disabled=false;btn.textContent='投稿する';});
  });
})();
</script>`;
  return layout("ゲストブック", settings, body, "guestbook");
}
// ---------- 后台 ----------
function renderAdmin(settings) {
  return String.raw`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>管理画面 · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>
${STYLE}
.tabs{display:flex;gap:8px;margin:20px 0;flex-wrap:wrap;}
.btn{background:linear-gradient(120deg,var(--pink),var(--purple));color:#0b0a16;border:0;padding:9px 16px;border-radius:11px;font-weight:700;cursor:pointer;font-size:.9rem;}
.btn:hover{filter:brightness(1.08);}
.btn.secondary{background:rgba(192,132,252,.1);color:var(--text);border:1px solid var(--border);}
.btn.danger{background:transparent;color:var(--danger);border:1px solid var(--danger);}
.btn.sm{padding:5px 11px;font-size:.79rem;}
.panel{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:22px;margin-bottom:18px;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);}
.panel h3{margin:0 0 14px;}
label{display:block;font-size:.85rem;color:var(--muted);margin:12px 0 5px;}
input,textarea,select{width:100%;background:var(--bg2);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-family:inherit;font-size:.93rem;}
input:focus,textarea:focus{outline:none;border-color:var(--border-hi);}
textarea{min-height:150px;font-family:ui-monospace,Menlo,monospace;line-height:1.6;}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);}
.item:last-child{border-bottom:0;}
.actions{display:flex;gap:8px;flex-wrap:wrap;}
.hidden{display:none!important;}
.preview{border:1px solid var(--border);border-radius:12px;padding:14px;background:var(--bg2);margin-top:12px;min-height:70px;}
.edit-row{display:grid;gap:8px;padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:rgba(192,132,252,.05);}
.edit-row .row>div{min-width:0;}
.subhead{display:flex;justify-content:space-between;align-items:center;margin:18px 0 8px;}
.subhead h4{margin:0;font-size:.94rem;}
.hint{font-size:.8rem;color:var(--pink);background:rgba(244,114,182,.1);border:1px solid rgba(244,114,182,.3);border-radius:10px;padding:9px 12px;margin:10px 0;line-height:1.6;}
@media(max-width:760px){.row{grid-template-columns:1fr;}}
</style>
</head>
<body>
<div class="wrap" style="padding-top:26px;">
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-bottom:1px solid var(--border);padding-bottom:14px;">
    <div style="font-size:1.2rem;font-weight:700;">管理画面 · <a href="/">サイトへ戻る ↗</a></div>
    <button class="btn secondary hidden" id="logoutBtn" onclick="logout()">ログアウト</button>
  </div>
  <div id="loginBox" class="panel" style="max-width:420px;margin:70px auto;">
    <h3>管理者ログイン</h3>
    <label>パスワード（ADMIN_PASSWORD）</label>
    <input id="pwdInput" type="password" placeholder="管理パスワードを入力" onkeydown="if(event.key==='Enter')login()"/>
    <div style="margin-top:14px;"><button class="btn" onclick="login()">ログイン</button></div>
    <p id="loginMsg" style="color:var(--danger);font-size:.86rem;"></p>
  </div>
  <div id="appBox" class="hidden">
    <div class="tabs">
      <button class="btn" onclick="showTab('posts')">ブログ</button>
      <button class="btn secondary" onclick="showTab('projects')">制作実績</button>
      <button class="btn secondary" onclick="showTab('guestbook')">ゲストブック</button>
      <button class="btn secondary" onclick="showTab('profile')">プロフィール</button>
      <button class="btn secondary" onclick="showTab('settings')">サイト設定</button>
    </div>

    <section id="tab-posts">
      <div class="panel">
        <h3 id="postFormTitle">新規記事</h3>
        <input type="hidden" id="postId"/>
        <div class="row"><div><label>タイトル</label><input id="postTitle"/></div><div><label>Slug（空欄なら自動生成）</label><input id="postSlug"/></div></div>
        <div class="row"><div><label>タグ（カンマ区切り）</label><input id="postTags"/></div><div><label>公開状態</label><select id="postPub"><option value="1">公開中</option><option value="0">下書き</option></select></div></div>
        <label>概要</label><input id="postSummary"/>
        <label>本文（Markdown）</label><textarea id="postContent" oninput="renderPreview()" placeholder="# タイトル..."></textarea>
        <div class="actions" style="margin-top:12px;"><button class="btn" onclick="savePost()">記事を保存</button><button class="btn secondary" onclick="resetPostForm()">リセット</button><button class="btn secondary" onclick="togglePreview()">プレビュー</button></div>
        <div id="previewBox" class="preview hidden"><div class="meta">リアルタイムプレビュー</div><div id="previewContent" class="prose"></div></div>
      </div>
      <div class="panel"><h3>すべての記事</h3><div id="postList"></div></div>
    </section>

    <section id="tab-projects" class="hidden">
      <div class="panel">
        <h3 id="projFormTitle">新規作品</h3>
        <input type="hidden" id="projId"/>
        <div class="row"><div><label>プロジェクト名</label><input id="projTitle"/></div><div><label>技術スタック（カンマ区切り）</label><input id="projTech"/></div></div>
        <label>概要</label><input id="projDesc"/>
        <label>プレビューリンク / 動画リンク</label><input id="projDemo" placeholder="https://... または BV 番号"/>
        <div class="hint">プレビューリンクは通常の URL、Three.js のデモページ、Bilibili の動画リンクに対応しています（Bilibili の URL または BV 番号を入れると自動でプレーヤーを埋め込みます）。技術スタックに「動画」と書くと動画作品、「3D / インタラクティブ」と書くとインタラクティブ作品に分類されます。</div>
        <div class="row"><div><label>ソース URL</label><input id="projRepo"/></div><div><label>カバー画像 URL（空欄なら自動生成）</label><input id="projCover"/></div></div>
        <label>並び順（小さいほど上）</label><input id="projOrder" type="number" value="0"/>
        <div class="actions" style="margin-top:12px;"><button class="btn" onclick="saveProject()">作品を保存</button><button class="btn secondary" onclick="resetProjForm()">リセット</button></div>
      </div>
      <div class="panel"><h3>すべての作品</h3><div id="projList"></div></div>
    </section>

    <section id="tab-guestbook" class="hidden">
      <div class="panel"><h3>メッセージ管理</h3><div id="gbAdminList"></div><div class="actions" style="margin-top:14px;"><button class="btn secondary" onclick="loadGuestbook()">一覧を更新</button></div></div>
    </section>

    <section id="tab-profile" class="hidden">
      <div class="panel">
        <h3>プロフィール（フォーム編集）</h3>
        <div class="subhead"><h4>ステータス · Now / スキル / 経歴 / ツール / 言葉</h4><button class="btn sm secondary" onclick="loadProfile()">サーバーから再読み込み</button></div>
        <label>ステータス文言</label><input id="pfStatus" placeholder="オンライン · 制作中"/>
        <div class="subhead"><h4>詳細プロフィール（プロフィールページ）</h4></div>
        <textarea id="pfBioLong" style="min-height:70px;"></textarea>
        <div class="subhead"><h4>ひらめきの言葉（1 行に 1 つ）</h4></div>
        <textarea id="pfQuotes" style="min-height:90px;" placeholder="複雑さはシステムに、シンプルさは使い手に。"></textarea>
        <div class="subhead"><h4>Now · 取り組み中</h4><button class="btn sm secondary" onclick="addRow('nowWrap',rowNow)">+ 追加</button></div>
        <div id="nowWrap"></div>
        <div class="subhead"><h4>スキルマトリクス</h4><button class="btn sm secondary" onclick="addRow('skillWrap',rowSkill)">+ グループを追加</button></div>
        <div id="skillWrap"></div>
        <div class="subhead"><h4>経歴タイムライン</h4><button class="btn sm secondary" onclick="addRow('tlWrap',rowTl)">+ 項目を追加</button></div>
        <div id="tlWrap"></div>
        <div class="subhead"><h4>ツールボックス</h4><button class="btn sm secondary" onclick="addRow('toolWrap',rowTool)">+ ツールを追加</button></div>
        <div id="toolWrap"></div>
        <div class="actions" style="margin-top:18px;"><button class="btn" onclick="saveProfile()">プロフィールを保存</button><span id="pfMsg" class="meta"></span></div>
      </div>
    </section>

    <section id="tab-settings" class="hidden">
      <div class="panel">
        <h3>サイト設定</h3>
        <div class="row"><div><label>サイト名</label><input id="setSiteName"/></div><div><label>メインキャッチ</label><input id="setHeadline"/></div></div>
        <div class="row"><div><label>肩書き</label><input id="setRole"/></div><div><label>所在地</label><input id="setLocation"/></div></div>
        <label>自己紹介（ヒーローに表示）</label><textarea id="setBio" style="min-height:80px;"></textarea>
        <label>スキルタグ（カンマ区切り）</label><input id="setSkills"/>
        <div class="row"><div><label>アバター URL（空欄なら SVG エンブレム）</label><input id="setAvatar"/></div><div><label>GitHub リンク</label><input id="setGithub"/></div></div>
        <div class="row"><div><label>Bilibili チャンネル</label><input id="setBili" placeholder="https://space.bilibili.com/..."/></div><div><label>連絡先メール</label><input id="setEmail"/></div></div>
        <div class="actions" style="margin-top:14px;"><button class="btn" onclick="saveSettings()">設定を保存</button><span id="setMsg" class="meta"></span></div>
      </div>
    </section>
  </div>
</div>
<script>
var postsCache=[],projectsCache=[],profile={now_items:[],skill_groups:[],timeline_items:[],toolkit_items:[]};
async function apiReq(url,opts){opts=opts||{};opts.headers=Object.assign({'Content-Type':'application/json'},opts.headers||{});var res=await fetch(url,opts);var d=await res.json().catch(function(){return{};});if(!res.ok)throw new Error(d.error||'リクエストに失敗しました');return d;}
async function init(){try{var me=await apiReq('/api/auth/me');if(me.authenticated)showApp();}catch(e){}}
async function login(){try{await apiReq('/api/auth/login',{method:'POST',body:JSON.stringify({password:document.getElementById('pwdInput').value})});showApp();}catch(e){document.getElementById('loginMsg').textContent=e.message;}}
async function logout(){await apiReq('/api/auth/logout',{method:'POST'});location.reload();}
async function showApp(){document.getElementById('loginBox').classList.add('hidden');document.getElementById('appBox').classList.remove('hidden');document.getElementById('logoutBtn').classList.remove('hidden');await Promise.all([loadPosts(),loadProjects(),loadGuestbook(),loadSettings(),loadProfile()]);}
function showTab(n){['posts','projects','guestbook','profile','settings'].forEach(function(t){document.getElementById('tab-'+t).classList.toggle('hidden',t!==n);});}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function mdPreview(md){var t=String(md||'').replace(/\r\n/g,'\n');var bs=[];t=t.replace(/\x60\x60\x60([a-zA-Z0-9_-]*)\n([\s\S]*?)\x60\x60\x60/g,function(_,l,c){bs.push('<pre>'+esc(c.trimEnd())+'</pre>');return '@@C'+(bs.length-1)+'@@';});var inl=function(s){return esc(s).replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');};var o=[];t.split('\n').forEach(function(line){if(/^@@C\d+@@$/.test(line.trim())){o.push(line.trim());return;}var h=line.match(/^(#{1,3})\s+(.*)$/);if(h){o.push('<h'+h[1].length+'>'+inl(h[2])+'</h'+h[1].length+'>');return;}if(/^>\s?/.test(line)){o.push('<blockquote>'+inl(line.replace(/^>\s?/,''))+'</blockquote>');return;}if(/^[-*]\s+/.test(line)){o.push('<li>'+inl(line.replace(/^[-*]\s+/,''))+'</li>');return;}if(line.trim())o.push('<p>'+inl(line)+'</p>');});return o.join('\n').replace(/@@C(\d+)@@/g,function(_,i){return bs[Number(i)]||'';});}
function togglePreview(){document.getElementById('previewBox').classList.toggle('hidden');}
function renderPreview(){document.getElementById('previewContent').innerHTML=mdPreview(document.getElementById('postContent').value);}
async function loadPosts(){var d=await apiReq('/api/posts?all=1');postsCache=d.posts;document.getElementById('postList').innerHTML=postsCache.map(function(p){return '<div class="item"><div><strong>'+esc(p.title)+'</strong> <span class="meta">['+(p.published?'公開中':'下書き')+']</span><div class="meta">/'+esc(p.slug)+'</div></div><div class="actions"><button class="btn sm secondary" onclick="editPost('+p.id+')">編集</button><button class="btn sm danger" onclick="deletePost('+p.id+')">削除</button></div></div>';}).join('')||'<div class="meta">記事はまだありません</div>';}
function editPost(id){var p=postsCache.find(function(x){return x.id===id;});if(!p)return;document.getElementById('postFormTitle').textContent='記事を編集 #'+id;var m={postId:p.id,postTitle:p.title,postSlug:p.slug,postTags:p.tags,postSummary:p.summary,postContent:p.content};Object.keys(m).forEach(function(k){document.getElementById(k).value=m[k];});document.getElementById('postPub').value=String(p.published);renderPreview();window.scrollTo({top:0,behavior:'smooth'});}
function resetPostForm(){document.getElementById('postFormTitle').textContent='新規記事';['postId','postTitle','postSlug','postTags','postSummary','postContent'].forEach(function(id){document.getElementById(id).value='';});document.getElementById('postPub').value='1';document.getElementById('previewContent').innerHTML='';}
async function savePost(){var id=document.getElementById('postId').value;var p={title:document.getElementById('postTitle').value,slug:document.getElementById('postSlug').value,tags:document.getElementById('postTags').value,published:Number(document.getElementById('postPub').value),summary:document.getElementById('postSummary').value,content:document.getElementById('postContent').value};try{await apiReq(id?'/api/posts/'+id:'/api/posts',{method:id?'PUT':'POST',body:JSON.stringify(p)});resetPostForm();await loadPosts();window.__toast('保存しました');}catch(e){alert(e.message);}}
async function deletePost(id){if(!confirm('削除しますか？'))return;await apiReq('/api/posts/'+id,{method:'DELETE'});await loadPosts();}
async function loadProjects(){var d=await apiReq('/api/projects');projectsCache=d.projects;document.getElementById('projList').innerHTML=projectsCache.map(function(p){return '<div class="item"><div><strong>'+esc(p.title)+'</strong><div class="meta">'+esc(p.tech_stack||'')+' · 並び順 '+p.sort_order+'</div></div><div class="actions"><button class="btn sm secondary" onclick="editProject('+p.id+')">編集</button><button class="btn sm danger" onclick="deleteProject('+p.id+')">削除</button></div></div>';}).join('')||'<div class="meta">作品はまだありません</div>';}
function editProject(id){var p=projectsCache.find(function(x){return x.id===id;});if(!p)return;document.getElementById('projFormTitle').textContent='作品を編集 #'+id;var m={projId:p.id,projTitle:p.title,projTech:p.tech_stack,projDesc:p.description,projDemo:p.demo_url,projRepo:p.repo_url,projCover:p.cover_url,projOrder:p.sort_order};Object.keys(m).forEach(function(k){document.getElementById(k).value=m[k];});window.scrollTo({top:0,behavior:'smooth'});}
function resetProjForm(){document.getElementById('projFormTitle').textContent='新規作品';['projId','projTitle','projTech','projDesc','projDemo','projRepo','projCover'].forEach(function(id){document.getElementById(id).value='';});document.getElementById('projOrder').value='0';}
async function saveProject(){var id=document.getElementById('projId').value;var p={title:document.getElementById('projTitle').value,tech_stack:document.getElementById('projTech').value,description:document.getElementById('projDesc').value,demo_url:document.getElementById('projDemo').value,repo_url:document.getElementById('projRepo').value,cover_url:document.getElementById('projCover').value,sort_order:Number(document.getElementById('projOrder').value||0)};try{await apiReq(id?'/api/projects/'+id:'/api/projects',{method:id?'PUT':'POST',body:JSON.stringify(p)});resetProjForm();await loadProjects();window.__toast('保存しました');}catch(e){alert(e.message);}}
async function deleteProject(id){if(!confirm('削除しますか？'))return;await apiReq('/api/projects/'+id,{method:'DELETE'});await loadProjects();}
async function loadGuestbook(){var d=await apiReq('/api/guestbook');document.getElementById('gbAdminList').innerHTML=d.messages.map(function(m){var web=m.website?' · <a href="'+esc(m.website)+'" target="_blank" rel="noopener">サイト ↗</a>':'';return '<div class="item"><div><strong>'+esc(m.nickname)+'</strong> <span class="meta">'+esc(String(m.created_at||'').slice(0,16))+'</span><div class="meta">'+esc(m.message)+web+'</div></div><button class="btn sm danger" onclick="delMsg('+m.id+')">削除</button></div>';}).join('')||'<div class="meta">メッセージはまだありません</div>';}
async function delMsg(id){if(!confirm('このメッセージを削除しますか？'))return;await apiReq('/api/guestbook/'+id,{method:'DELETE'});await loadGuestbook();}
function rowNow(){return '<div class="edit-row"><div class="row"><div><label>アイコン</label><input class="f-icon" value="◈"/></div><div><label>内容</label><input class="f-label"/></div></div><label>補足</label><input class="f-detail"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">項目を削除</button></div></div>';}
function rowSkill(){return '<div class="edit-row"><div class="row"><div><label>グループ名</label><input class="f-name"/></div><div><label>色（violet/cyan/pink/gold）</label><input class="f-color" value="violet"/></div></div><label>スキル（カンマ区切り）</label><input class="f-items"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">グループを削除</button></div></div>';}
function rowTl(){return '<div class="edit-row"><div class="row"><div><label>時期</label><input class="f-date"/></div><div><label>ラベル</label><input class="f-tag"/></div></div><label>タイトル</label><input class="f-title"/><label>説明</label><input class="f-desc"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">項目を削除</button></div></div>';}
function rowTool(){return '<div class="edit-row"><div class="row"><div><label>アイコン</label><input class="f-icon" value="◈"/></div><div><label>名称</label><input class="f-name"/></div></div><label>説明</label><input class="f-desc"/><label>URL</label><input class="f-url"/><div><button class="btn sm danger" onclick="this.parentElement.remove()">ツールを削除</button></div></div>';}
function addRow(wrapId,fn){document.getElementById(wrapId).insertAdjacentHTML('beforeend',fn());}
function fillRows(wrapId,items,fn,mapper){var w=document.getElementById(wrapId);w.innerHTML='';(items||[]).forEach(function(it){w.insertAdjacentHTML('beforeend',fn());var row=w.lastElementChild;Object.keys(mapper).forEach(function(k){var el=row.querySelector('.'+k);if(el)el.value=it[mapper[k]]==null?'':it[mapper[k]];});});}
async function loadProfile(){var s=await apiReq('/api/settings');document.getElementById('pfStatus').value=s.status_text||'';document.getElementById('pfBioLong').value=s.bio_long||'';document.getElementById('pfQuotes').value=(s.quotes||[]).join('\n');profile={now_items:s.now_items,skill_groups:s.skill_groups,timeline_items:s.timeline_items,toolkit_items:s.toolkit_items};fillRows('nowWrap',profile.now_items,rowNow,{'f-icon':'icon','f-label':'label','f-detail':'detail'});fillRows('skillWrap',profile.skill_groups,rowSkill,{'f-name':'name','f-color':'color','f-items':'items'});var sw=document.getElementById('skillWrap');Array.from(sw.querySelectorAll('.f-items')).forEach(function(el,i){var g=profile.skill_groups[i];if(g&&Array.isArray(g.items))el.value=g.items.join(',');});fillRows('tlWrap',profile.timeline_items,rowTl,{'f-date':'date','f-tag':'tag','f-title':'title','f-desc':'desc'});fillRows('toolWrap',profile.toolkit_items,rowTool,{'f-icon':'icon','f-name':'name','f-desc':'desc','f-url':'url'});}
function readRows(wrapId,mapper){return Array.from(document.querySelectorAll('#'+wrapId+' .edit-row')).map(function(row){var o={};Object.keys(mapper).forEach(function(k){var el=row.querySelector('.'+k);o[mapper[k]]=el?el.value:'';});return o;});}
async function saveProfile(){
  var now=readRows('nowWrap',{'f-icon':'icon','f-label':'label','f-detail':'detail'}).filter(function(x){return x.label;});
  var skills=readRows('skillWrap',{'f-name':'name','f-color':'color','f-items':'items'}).filter(function(x){return x.name;}).map(function(x){return {name:x.name,color:x.color||'violet',items:String(x.items||'').split(',').map(function(s){return s.trim();}).filter(Boolean)};});
  var tl=readRows('tlWrap',{'f-date':'date','f-tag':'tag','f-title':'title','f-desc':'desc'}).filter(function(x){return x.title;});
  var tools=readRows('toolWrap',{'f-icon':'icon','f-name':'name','f-desc':'desc','f-url':'url'}).filter(function(x){return x.name;});
  var quotes=String(document.getElementById('pfQuotes').value||'').split('\n').map(function(s){return s.trim();}).filter(Boolean);
  await apiReq('/api/settings',{method:'PUT',body:JSON.stringify({status_text:document.getElementById('pfStatus').value,bio_long:document.getElementById('pfBioLong').value,quotes:JSON.stringify(quotes),now_items:JSON.stringify(now),skill_groups:JSON.stringify(skills),timeline_items:JSON.stringify(tl),toolkit_items:JSON.stringify(tools)})});
  var m=document.getElementById('pfMsg');m.textContent='保存しました';setTimeout(function(){m.textContent='';},2000);window.__toast('プロフィールを保存しました');
}
async function loadSettings(){var s=await apiReq('/api/settings');var map={setSiteName:'site_name',setHeadline:'headline',setRole:'role',setLocation:'location',setBio:'bio',setSkills:'skills',setAvatar:'avatar_url',setGithub:'github_url',setBili:'bilibili_url',setEmail:'email'};Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el)el.value=s[map[id]]||'';});}
async function saveSettings(){var s={site_name:document.getElementById('setSiteName').value,headline:document.getElementById('setHeadline').value,role:document.getElementById('setRole').value,location:document.getElementById('setLocation').value,bio:document.getElementById('setBio').value,skills:document.getElementById('setSkills').value,avatar_url:document.getElementById('setAvatar').value,github_url:document.getElementById('setGithub').value,bilibili_url:document.getElementById('setBili').value,email:document.getElementById('setEmail').value};await apiReq('/api/settings',{method:'PUT',body:JSON.stringify(s)});var m=document.getElementById('setMsg');m.textContent='保存しました';setTimeout(function(){m.textContent='';},2000);}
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

export { extractBvid, isBilibiliVideo, projectKind };

export default {
  async fetch(request, env) {
    if (!env.DB) return html('<div class="wrap"><h2>データベース未接続</h2><p>Cloudflare Worker の Settings → Bindings で D1 Database を追加し、変数名を <b>DB</b> に設定してください。</p></div>', 500, CACHE_PRIVATE);
    await ensureSchema(env);
    await ensureJaDefaults(env);
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const priv = { "Cache-Control": CACHE_PRIVATE };

    try {
      // ===== 鉴权 =====
      if (path === "/api/auth/login" && method === "POST") {
        if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD が未設定です。Worker の Settings → Secrets で設定してください" }, 500, priv);
        const body = await request.json().catch(() => ({}));
        if (!(await verifyPassword(body.password || "", env.ADMIN_PASSWORD))) return json({ error: "パスワードが違います" }, 401, priv);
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
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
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
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
        const b = await request.json().catch(() => ({}));
        const title = String(b.title || "").trim();
        if (!title) return json({ error: "タイトルは必須です" }, 400, priv);
        const slug = slugify(b.slug || title);
        try {
          const r = await env.DB.prepare("INSERT INTO posts (slug,title,summary,content,tags,published) VALUES (?,?,?,?,?,?)")
            .bind(slug, title, String(b.summary || "").trim(), String(b.content || ""), String(b.tags || "").trim(), b.published === 0 ? 0 : 1).run();
          return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(r.meta.last_row_id).first() }, 201, priv);
        } catch { return json({ error: "作成に失敗しました（slug が重複している可能性があります）" }, 400, priv); }
      }
      const postIdMatch = path.match(/^\/api\/posts\/(\d+)$/);
      if (postIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
        const id = Number(postIdMatch[1]);
        const ex = await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(id).first();
        if (!ex) return json({ error: "記事が見つかりません" }, 404, priv);
        const b = await request.json().catch(() => ({}));
        await env.DB.prepare("UPDATE posts SET slug=?,title=?,summary=?,content=?,tags=?,published=?,updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=?")
          .bind(slugify(b.slug ?? ex.slug), String(b.title ?? ex.title).trim(), String(b.summary ?? ex.summary).trim(), b.content ?? ex.content, String(b.tags ?? ex.tags).trim(), b.published === undefined ? ex.published : (b.published ? 1 : 0), id).run();
        return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id=?").bind(id).first() }, 200, priv);
      }
      if (postIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
        await env.DB.prepare("DELETE FROM posts WHERE id=?").bind(Number(postIdMatch[1])).run();
        return json({ ok: true }, 200, priv);
      }
      const likeMatch = path.match(/^\/api\/posts\/(\d+)\/like$/);
      if (likeMatch && method === "POST") {
        const id = Number(likeMatch[1]);
        const ex = await env.DB.prepare("SELECT id FROM posts WHERE id=?").bind(id).first();
        if (!ex) return json({ error: "記事が見つかりません" }, 404, priv);
        const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
        const key = "like:" + id + ":" + hashStr(ip);
        const dup = await env.DB.prepare("SELECT token FROM sessions WHERE token=?").bind(key).first();
        if (dup) return json({ ok: false, error: "すでにいいね済みです" }, 429, priv);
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
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
        const b = await request.json().catch(() => ({}));
        const title = String(b.title || "").trim();
        if (!title) return json({ error: "プロジェクト名は必須です" }, 400, priv);
        const r = await env.DB.prepare("INSERT INTO projects (title,description,tech_stack,demo_url,repo_url,cover_url,featured,sort_order) VALUES (?,?,?,?,?,?,?,?)")
          .bind(title, String(b.description || "").trim(), String(b.tech_stack || "").trim(), String(b.demo_url || "").trim(), String(b.repo_url || "").trim(), String(b.cover_url || "").trim(), b.featured === 0 ? 0 : 1, Number(b.sort_order ?? 0)).run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(r.meta.last_row_id).first() }, 201, priv);
      }
      const projIdMatch = path.match(/^\/api\/projects\/(\d+)$/);
      if (projIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
        const id = Number(projIdMatch[1]);
        const ex = await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(id).first();
        if (!ex) return json({ error: "プロジェクトが見つかりません" }, 404, priv);
        const b = await request.json().catch(() => ({}));
        await env.DB.prepare("UPDATE projects SET title=?,description=?,tech_stack=?,demo_url=?,repo_url=?,cover_url=?,featured=?,sort_order=? WHERE id=?")
          .bind(String(b.title ?? ex.title).trim(), String(b.description ?? ex.description).trim(), String(b.tech_stack ?? ex.tech_stack).trim(), String(b.demo_url ?? ex.demo_url).trim(), String(b.repo_url ?? ex.repo_url).trim(), String(b.cover_url ?? ex.cover_url).trim(), b.featured === undefined ? ex.featured : (b.featured ? 1 : 0), b.sort_order === undefined ? ex.sort_order : Number(b.sort_order), id).run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id=?").bind(id).first() }, 200, priv);
      }
      if (projIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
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
        if (nickname.length < 2 || nickname.length > 24) return json({ error: "ニックネームは 2〜24 文字で入力してください" }, 400, priv);
        if (message.length < 2 || message.length > 500) return json({ error: "メッセージは 2〜500 文字で入力してください" }, 400, priv);
        if (website && !/^https?:\/\//i.test(website)) return json({ error: "URL の形式が正しくありません" }, 400, priv);
        if (website.length > 200) return json({ error: "URL が長すぎます" }, 400, priv);
        const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
        const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM guestbook WHERE created_at > datetime('now','-10 seconds')").first();
        if (recent && recent.n >= 3) return json({ error: "投稿が続いています。しばらくしてからお試しください" }, 429, priv);
        const key = "gb:" + hashStr(ip);
        const dup = await env.DB.prepare("SELECT token FROM sessions WHERE token=?").bind(key).first();
        if (dup) return json({ error: "すでに投稿済みです。しばらくしてからお試しください" }, 429, priv);
        await env.DB.prepare("INSERT INTO sessions (token,expires_at) VALUES (?,?)").bind(key, Math.floor(Date.now() / 1000) + 60).run().catch(() => {});
        await env.DB.prepare("INSERT INTO guestbook (nickname,message,website) VALUES (?,?,?)").bind(nickname, message, website).run();
        return json({ ok: true }, 201, priv);
      }
      const gbIdMatch = path.match(/^\/api\/guestbook\/(\d+)$/);
      if (gbIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "ログインが必要です" }, 401, priv);
        await env.DB.prepare("DELETE FROM guestbook WHERE id=?").bind(Number(gbIdMatch[1])).run();
        return json({ ok: true }, 200, priv);
      }

      // ===== 页面 =====
      const settings = await getSettings(env);

      if (path === "/" && method === "GET") {
        const [postsRes, projectsRes, msgRes, cntRes, tagCount] = await Promise.all([
          env.DB.prepare("SELECT * FROM posts WHERE published=1 ORDER BY created_at DESC,id DESC LIMIT ?").bind(8).all(),
          env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(8).all(),
          env.DB.prepare("SELECT nickname,message FROM guestbook ORDER BY id DESC LIMIT ?").bind(3).all(),
          env.DB.prepare("SELECT COUNT(*) AS n FROM guestbook").first(),
          collectTagCount(env),
        ]);
        return html(renderHome(settings, {
          posts: postsRes.results || [], projects: projectsRes.results || [], messages: msgRes.results || [],
          stats: { posts: (postsRes.results || []).length, projects: (projectsRes.results || []).length, messages: cntRes ? cntRes.n : 0, tags: tagCount },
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
        if (idx < 0) return html(layout("404", settings, '<h1 class="page-title">404 · 記事が見つかりません</h1><p><a class="cta" href="/blog">← ブログに戻る</a></p>', "blog"), 404);
        const post = posts[idx];
        const likeRow = await env.DB.prepare("SELECT count FROM post_likes WHERE post_id=?").bind(post.id).first();
        return html(renderBlogDetail(settings, post, likeRow ? likeRow.count : 0, posts[idx + 1], posts[idx - 1]));
      }
      if (path === "/projects" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC,id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
        return html(renderProjects(settings, results || []));
      }
      if (path === "/playground" && method === "GET") return html(renderPlayground(settings), 200, CACHE_PUBLIC);
      if (path === "/about" && method === "GET") return html(renderAbout(settings), 200, CACHE_PUBLIC);
      if (path === "/guestbook" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM guestbook ORDER BY id DESC LIMIT ?").bind(LIMIT_GUESTBOOK).all();
        return html(renderGuestbook(settings, results || []));
      }
      if (path === "/admin" && method === "GET") return html(renderAdmin(settings), 200, CACHE_PRIVATE);

      return html(layout("404", settings, '<h1 class="page-title">404 · ページが見つかりません</h1><p><a class="cta" href="/">← ホームに戻る</a></p>'), 404);
    } catch (err) {
      return html('<div class="wrap"><h2>エラーが発生しました</h2><pre>' + escapeHtml(String(err)) + '</pre></div>', 500, CACHE_PRIVATE);
    }
  },
};








