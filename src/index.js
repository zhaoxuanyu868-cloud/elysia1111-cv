// elysia1111.cv — 零依赖单文件 Cloudflare Worker
// 绑定：D1 Database -> env.DB；Secret -> env.ADMIN_PASSWORD
// 公开页面走轻量缓存，管理接口始终 no-store。

const SESSION_COOKIE = "elysia_admin_session";
const SESSION_TTL = 60 * 60 * 24 * 7; // 7 天
const VERSION = "2026.12.10a";

// 单次查询上限，控制 D1 读量
const LIMIT_POSTS = 200;
const LIMIT_PROJECTS = 200;

const CACHE_PUBLIC = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";
const CACHE_PRIVATE = "no-store";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 仅允许安全 URL，避免 javascript: 注入
function safeUrl(str) {
  const s = String(str || "").trim();
  return /^(https?:\/\/|mailto:|\/)/i.test(s) ? s : "";
}

function estimateReadTime(md) {
  const text = String(md || "");
  const cjk = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const words = (text.replace(/[\u4e00-\u9fa5]/g, " ").match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(1, Math.ceil(cjk / 350 + words / 200));
}

function slugifyHeading(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[`*_\[\]()#]/g, "")
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "") || "section";
}

function renderMarkdown(md) {
  const src = String(md ?? "").replace(/\r\n/g, "\n");
  const codeBlocks = [];
  let text = src.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const label = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : "";
    codeBlocks.push(`<pre class="code-block">${label}<code>${escapeHtml(code.trimEnd())}</code></pre>`);
    return `@@CODEBLOCK_${idx}@@`;
  });

  const lines = text.split("\n");
  const out = [];
  const toc = [];
  let inList = false;
  let headingIndex = 0;

  const formatInline = (s) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
      .replace(/~~([^~]+)~~/g, "<del>$1</del>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^@@CODEBLOCK_\d+@@$/.test(line.trim())) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(line.trim());
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      if (inList) { out.push("</ul>"); inList = false; }
      const level = h[1].length;
      const content = h[2];
      const id = `h-${headingIndex++}-${slugifyHeading(content)}`;
      if (level >= 2) toc.push({ level, id, title: content.replace(/[`*]/g, "") });
      out.push(`<h${level} id="${id}">${formatInline(content)}</h${level}>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<blockquote>${formatInline(line.replace(/^>\s?/, ""))}</blockquote>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ""))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<p>${formatInline(line)}</p>`);
    } else if (line.trim() === "") {
      if (inList) { out.push("</ul>"); inList = false; }
    } else {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<p>${formatInline(line)}</p>`);
    }
  }
  if (inList) out.push("</ul>");

  return {
    html: out.join("\n").replace(/@@CODEBLOCK_(\d+)@@/g, (_, i) => codeBlocks[Number(i)] || ""),
    toc,
  };
}

function tocHtml(toc) {
  if (!toc.length) return "";
  return `<nav class="toc"><div class="toc-title">目录</div><ul>${toc
    .map((t) => `<li class="toc-lv${t.level}"><a href="#${t.id}">${escapeHtml(t.title)}</a></li>`)
    .join("")}</ul></nav>`;
}

function slugify(input) {
  const base = String(input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `post-${Date.now()}`;
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", ...extraHeaders },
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

function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

async function sha256(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return new Uint8Array(buf);
}

async function verifyPassword(input, expected) {
  if (!expected) return false;
  const a = await sha256(input);
  const b = await sha256(expected);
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
  await env.DB.prepare("INSERT INTO sessions (token, expires_at) VALUES (?, ?)")
    .bind(token, Math.floor(Date.now() / 1000) + SESSION_TTL)
    .run();
  return token;
}

const SETTINGS_KEYS = ["site_name", "headline", "bio", "github_url", "email", "avatar_url", "skills", "role", "location"];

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
  };
}

const STYLE = `
:root{color-scheme:dark;--bg:#0b0d12;--surface:#141821;--surface-2:#1b2130;--border:#262d3d;--text:#e8ecf5;--muted:#9aa5bb;--accent:#a78bfa;--accent-2:#22d3ee;--grad:linear-gradient(120deg,#a78bfa,#22d3ee);--shadow:0 12px 40px rgba(0,0,0,.35);--code:#0a0c11;}
:root[data-theme="light"]{color-scheme:light;--bg:#f7f8fc;--surface:#ffffff;--surface-2:#f0f2f8;--border:#e2e6f0;--text:#1b2130;--muted:#5f6b82;--accent:#7c3aed;--accent-2:#0891b2;--grad:linear-gradient(120deg,#7c3aed,#0891b2);--shadow:0 12px 40px rgba(30,40,80,.10);--code:#f4f6fb;}
*{box-sizing:border-box;}
html{scroll-behavior:smooth;}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans SC","PingFang SC",sans-serif;background:var(--bg);color:var(--text);line-height:1.75;-webkit-font-smoothing:antialiased;}
a{color:var(--accent);text-decoration:none;}
a:hover{text-decoration:underline;}
img{max-width:100%;}
.wrap{max-width:1080px;margin:0 auto;padding:0 24px;}
.site-header{position:sticky;top:0;z-index:20;backdrop-filter:blur(14px);background:color-mix(in srgb,var(--bg) 82%,transparent);border-bottom:1px solid var(--border);}
.nav{display:flex;align-items:center;justify-content:space-between;height:66px;gap:16px;}
.brand{font-weight:800;font-size:1.15rem;letter-spacing:.3px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap;}
.nav-links{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.nav-links a{color:var(--muted);padding:8px 12px;border-radius:10px;font-size:.94rem;font-weight:500;}
.nav-links a:hover,.nav-links a.active{color:var(--text);background:var(--surface-2);text-decoration:none;}
.theme-btn{border:1px solid var(--border);background:var(--surface);color:var(--text);border-radius:10px;padding:7px 11px;cursor:pointer;font-size:1rem;line-height:1;transition:.2s;}
.theme-btn:hover{border-color:var(--accent);}
main{min-height:60vh;}
.hero{padding:64px 0 48px;display:grid;grid-template-columns:auto 1fr;gap:32px;align-items:center;}
.avatar{width:132px;height:132px;border-radius:28px;background:var(--grad);padding:3px;box-shadow:var(--shadow);flex:none;}
.avatar-inner{width:100%;height:100%;border-radius:25px;background:var(--surface);display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:3rem;font-weight:800;color:var(--accent);}
.avatar-inner img{width:100%;height:100%;object-fit:cover;}
.hero h1{font-size:clamp(1.9rem,4vw,2.9rem);line-height:1.25;margin:0 0 14px;letter-spacing:-.5px;}
.hero .role{display:inline-block;font-size:.9rem;color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);padding:4px 12px;border-radius:999px;margin-bottom:12px;}
.hero p{color:var(--muted);max-width:660px;margin:0 0 18px;font-size:1.02rem;}
.social{display:flex;gap:10px;flex-wrap:wrap;}
.social a{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border:1px solid var(--border);border-radius:12px;color:var(--text);background:var(--surface);font-size:.9rem;font-weight:600;transition:.2s;}
.social a:hover{border-color:var(--accent);transform:translateY(-2px);text-decoration:none;box-shadow:var(--shadow);}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px;}
.chip{font-size:.82rem;padding:5px 12px;border-radius:999px;background:var(--surface-2);border:1px solid var(--border);color:var(--muted);cursor:default;}
.section{margin:44px 0;}
.section-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:20px;padding-bottom:12px;border-bottom:1px solid var(--border);}
.section-head h2{margin:0;font-size:1.4rem;letter-spacing:-.3px;}
.section-head a{font-size:.9rem;color:var(--muted);}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(272px,1fr));gap:18px;}
.card{background:var(--surface);border:1px solid var(--border);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;transition:.25s;box-shadow:0 2px 10px rgba(0,0,0,.04);}
.card:hover{transform:translateY(-4px);box-shadow:var(--shadow);border-color:color-mix(in srgb,var(--accent) 40%,var(--border));}
.cover{height:150px;width:100%;object-fit:cover;display:block;}
.cover-fallback{height:150px;width:100%;display:flex;align-items:center;justify-content:center;font-size:2.6rem;font-weight:800;color:rgba(255,255,255,.9);background:linear-gradient(135deg,#7c3aed,#0891b2,#f472b6);background-size:200% 200%;animation:grad 8s ease infinite;}
@keyframes grad{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
.card-body{padding:18px;display:flex;flex-direction:column;gap:10px;flex:1;}
.card h3{margin:0;font-size:1.08rem;}
.card p{margin:0;color:var(--muted);font-size:.92rem;flex:1;}
.tags{display:flex;gap:6px;flex-wrap:wrap;}
.tag{font-size:.76rem;padding:3px 9px;border-radius:999px;background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent);}
.links-row{display:flex;gap:14px;font-size:.88rem;padding-top:4px;}
.post-list{display:flex;flex-direction:column;gap:14px;}
.post-item{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:20px;transition:.2s;}
.post-item:hover{border-color:color-mix(in srgb,var(--accent) 40%,var(--border));transform:translateY(-2px);}
.post-item h3{margin:0 0 6px;font-size:1.12rem;}
.post-item h3 a{color:var(--text);}
.post-item h3 a:hover{color:var(--accent);}
.meta{font-size:.82rem;color:var(--muted);}
.post-item p{margin:8px 0 0;color:var(--muted);font-size:.94rem;}
.page-title{font-size:2rem;letter-spacing:-.5px;margin:44px 0 24px;}
.toolbar{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:22px;}
.search{background:var(--surface);border:1px solid var(--border);color:var(--text);border-radius:12px;padding:11px 14px;font-size:.94rem;min-width:240px;flex:1;}
.filter-chips{display:flex;gap:8px;flex-wrap:wrap;}
.filter-chip{border:1px solid var(--border);background:var(--surface);color:var(--muted);border-radius:999px;padding:7px 14px;font-size:.84rem;cursor:pointer;transition:.2s;}
.filter-chip:hover,.filter-chip.active{background:var(--accent);border-color:var(--accent);color:#0b0d12;font-weight:600;}
.prose{max-width:780px;font-size:1.02rem;}
.prose h1,.prose h2,.prose h3{line-height:1.35;margin:1.7em 0 .6em;scroll-margin-top:90px;}
.prose h1{font-size:2rem;}
.prose h2{font-size:1.55rem;padding-bottom:8px;border-bottom:1px solid var(--border);}
.prose h3{font-size:1.22rem;}
.prose p{margin:0 0 1.1em;}
.prose a{text-decoration:underline;text-underline-offset:3px;}
.prose ul{padding-left:22px;margin:0 0 1.1em;}
.prose li{margin:5px 0;}
.prose blockquote{border-left:3px solid var(--accent);margin:1.2em 0;padding:6px 16px;color:var(--muted);background:var(--surface);border-radius:0 10px 10px 0;}
.code-block{position:relative;background:var(--code);border:1px solid var(--border);padding:18px 16px;border-radius:12px;overflow-x:auto;font-size:.9rem;line-height:1.6;margin:0 0 1.2em;}
.code-block code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--text);}
.code-lang{position:absolute;top:8px;right:12px;font-size:.72rem;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;}
:not(pre)>code{background:var(--surface-2);padding:2px 6px;border-radius:6px;font-family:ui-monospace,Menlo,monospace;font-size:.88em;color:var(--accent);}
.article-layout{display:grid;grid-template-columns:1fr 220px;gap:40px;align-items:start;}
.toc{position:sticky;top:90px;background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px 18px;font-size:.86rem;}
.toc-title{font-weight:700;margin-bottom:8px;}
.toc ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:4px;}
.toc a{color:var(--muted);}
.toc a:hover{color:var(--accent);}
.toc .toc-lv3{padding-left:12px;}
.backlink{display:inline-block;margin:40px 0 8px;color:var(--muted);font-size:.9rem;}
footer{margin-top:80px;padding:32px 0;border-top:1px solid var(--border);color:var(--muted);font-size:.85rem;}
.footer-inner{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.empty{color:var(--muted);padding:24px;text-align:center;border:1px dashed var(--border);border-radius:14px;}
.toast{position:fixed;bottom:24px;right:24px;background:var(--surface);border:1px solid var(--border);color:var(--text);padding:12px 18px;border-radius:12px;box-shadow:var(--shadow);z-index:50;opacity:0;transform:translateY(10px);transition:.25s;pointer-events:none;}
.toast.show{opacity:1;transform:none;}
@media(max-width:760px){
  .wrap{padding:0 16px;}
  .hero{grid-template-columns:1fr;text-align:left;padding:40px 0 28px;gap:20px;}
  .avatar{width:96px;height:96px;border-radius:22px;}
  .hero h1{font-size:1.8rem;}
  .article-layout{grid-template-columns:1fr;}
  .toc{position:static;order:-1;}
  .nav-links{gap:2px;}
  .nav-links a{padding:6px 8px;font-size:.86rem;}
  .brand{font-size:1rem;}
}
`;

const THEME_INIT = `(function(){try{var t=localStorage.getItem('elysia-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

function layout(title, settings, body, active = "") {
  const navItem = (href, label, key) =>
    `<a href="${href}" class="${active === key ? "active" : ""}">${label}</a>`;
  const social = [
    settings.github_url ? `<a href="${escapeHtml(safeUrl(settings.github_url))}" target="_blank" rel="noopener">GitHub ↗</a>` : "",
    settings.email ? `<a href="mailto:${escapeHtml(settings.email)}">Email ✉</a>` : "",
  ].filter(Boolean).join("");
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#0b0d12" />
<title>${escapeHtml(title)} · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>${STYLE}</style>
</head>
<body>
<header class="site-header">
  <div class="wrap nav">
    <a class="brand" href="/">${escapeHtml(settings.site_name)}</a>
    <div class="nav-links">
      ${navItem("/", "首页", "home")}
      ${navItem("/blog", "博客", "blog")}
      ${navItem("/projects", "作品集", "projects")}
      ${navItem("/admin", "管理", "admin")}
      <button class="theme-btn" id="themeToggle" title="切换主题" aria-label="切换深浅主题">◐</button>
    </div>
  </div>
</header>
<main class="wrap">${body}</main>
<footer><div class="wrap footer-inner">
  <span>© ${new Date().getFullYear()} ${escapeHtml(settings.site_name)}</span>
  <span>Powered by Cloudflare Workers + D1 · v${VERSION}</span>
</div></footer>
<div class="toast" id="toast"></div>
<script>
(function(){
  var btn=document.getElementById('themeToggle');
  function apply(t){document.documentElement.setAttribute('data-theme',t);try{localStorage.setItem('elysia-theme',t);}catch(e){}var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'#f7f8fc':'#0b0d12');}
  var cur=document.documentElement.getAttribute('data-theme')||'dark';
  btn.addEventListener('click',function(){apply(cur==='dark'?'light':'dark');cur=cur==='dark'?'light':'dark';});
  window.__toast=function(msg){var el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(window.__tt);window.__tt=setTimeout(function(){el.classList.remove('show');},2200);};
})();
</script>
</body>
</html>`;
}

function renderProjectCard(p) {
  const tags = String(p.tech_stack || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
    .join("");
  const cover = safeUrl(p.cover_url)
    ? `<div class="cover-wrap"><img class="cover" src="${escapeHtml(p.cover_url)}" alt="${escapeHtml(p.title)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><div class="cover-fallback" style="display:none;">${escapeHtml(String(p.title || "?").slice(0, 1))}</div></div>`
    : `<div class="cover-fallback">${escapeHtml(String(p.title || "?").slice(0, 1))}</div>`;
  const links = [
    safeUrl(p.demo_url) ? `<a href="${escapeHtml(p.demo_url)}" target="_blank" rel="noopener">在线预览 ↗</a>` : "",
    safeUrl(p.repo_url) ? `<a href="${escapeHtml(p.repo_url)}" target="_blank" rel="noopener">源码 ↗</a>` : "",
  ].filter(Boolean).join("");
  return `<article class="card">
    ${cover}
    <div class="card-body">
      <h3>${escapeHtml(p.title)}</h3>
      <p>${escapeHtml(p.description)}</p>
      ${tags ? `<div class="tags">${tags}</div>` : ""}
      ${links ? `<div class="links-row">${links}</div>` : ""}
    </div>
  </article>`;
}

function renderPostItem(post) {
  const read = estimateReadTime(post.content);
  return `<article class="post-item">
    <h3><a href="/blog/${encodeURIComponent(post.slug)}">${escapeHtml(post.title)}</a></h3>
    <div class="meta">${escapeHtml((post.created_at || "").slice(0, 10))}${post.tags ? ` · ${escapeHtml(post.tags)}` : ""} · 约 ${read} 分钟</div>
    <p>${escapeHtml(post.summary)}</p>
  </article>`;
}

function renderAdmin(settings) {
  return String.raw`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>后台管理 · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>
${STYLE}
.tabs{display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap;}
.btn{background:var(--grad);color:#fff;border:0;padding:9px 16px;border-radius:10px;font-weight:600;cursor:pointer;font-size:.9rem;}
.btn:hover{opacity:.9;}
.btn.secondary{background:var(--surface-2);color:var(--text);border:1px solid var(--border);}
.btn.danger{background:transparent;color:#f87171;border:1px solid #f87171;}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:20px;margin-bottom:18px;}
.panel h3{margin:0 0 14px;}
label{display:block;font-size:.86rem;color:var(--muted);margin:12px 0 4px;}
input,textarea,select{width:100%;background:var(--code);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-family:inherit;font-size:.94rem;}
textarea{min-height:170px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;line-height:1.6;}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);}
.item:last-child{border-bottom:0;}
.item .muted{font-size:.8rem;}
.hidden{display:none!important;}
.actions{display:flex;gap:8px;flex-wrap:wrap;}
.preview{border:1px solid var(--border);border-radius:12px;padding:14px;background:var(--bg);margin-top:12px;min-height:80px;}
.preview h1,.preview h2,.preview h3{margin:.6em 0 .3em;}
.preview pre{background:var(--code);padding:12px;border-radius:8px;overflow-x:auto;}
.two-col{display:grid;grid-template-columns:1fr 1fr;gap:16px;}
@media(max-width:760px){.row,.two-col{grid-template-columns:1fr;}}
</style>
</head>
<body>
<div class="wrap" style="padding-top:28px;">
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:22px;border-bottom:1px solid var(--border);padding-bottom:14px;flex-wrap:wrap;gap:12px;">
    <div><strong style="font-size:1.2rem;">后台管理</strong> · <a href="/">返回前台 ↗</a></div>
    <button class="btn secondary hidden" id="logoutBtn" onclick="logout()">退出登录</button>
  </div>

  <div id="loginBox" class="panel" style="max-width:420px;margin:60px auto;">
    <h3>管理员登录</h3>
    <label for="pwdInput">密码（ADMIN_PASSWORD）</label>
    <input id="pwdInput" type="password" placeholder="输入后台密码" onkeydown="if(event.key==='Enter')login()" />
    <div style="margin-top:14px;"><button class="btn" onclick="login()">登录</button></div>
    <p id="loginMsg" class="meta" style="color:#f87171;"></p>
  </div>

  <div id="appBox" class="hidden">
    <div class="tabs">
      <button class="btn" onclick="showTab('posts')">博客管理</button>
      <button class="btn secondary" onclick="showTab('projects')">作品集管理</button>
      <button class="btn secondary" onclick="showTab('settings')">站点设置</button>
    </div>

    <section id="tab-posts">
      <div class="panel">
        <h3 id="postFormTitle">新建文章</h3>
        <input type="hidden" id="postId" />
        <div class="row">
          <div><label>标题</label><input id="postTitle" placeholder="文章标题" /></div>
          <div><label>URL Slug（留空自动生成）</label><input id="postSlug" placeholder="my-first-post" /></div>
        </div>
        <div class="row">
          <div><label>标签（逗号分隔）</label><input id="postTags" placeholder="技术,随笔" /></div>
          <div><label>状态</label><select id="postPub"><option value="1">已发布</option><option value="0">草稿</option></select></div>
        </div>
        <label>摘要</label><input id="postSummary" placeholder="一句话简介" />
        <label>正文（Markdown）</label><textarea id="postContent" placeholder="# 标题..." oninput="renderPreview()"></textarea>
        <div class="actions" style="margin-top:12px;">
          <button class="btn" onclick="savePost()">保存文章</button>
          <button class="btn secondary" onclick="resetPostForm()">重置</button>
          <button class="btn secondary" onclick="togglePreview()">预览 / 隐藏</button>
        </div>
        <div id="previewBox" class="preview hidden"><div class="meta">实时预览</div><div id="previewContent" class="prose"></div></div>
      </div>
      <div class="panel"><h3>全部文章</h3><div id="postList"></div></div>
    </section>

    <section id="tab-projects" class="hidden">
      <div class="panel">
        <h3 id="projFormTitle">新建作品</h3>
        <input type="hidden" id="projId" />
        <div class="row">
          <div><label>项目名称</label><input id="projTitle" placeholder="项目名称" /></div>
          <div><label>技术栈（逗号分隔）</label><input id="projTech" placeholder="TypeScript, React" /></div>
        </div>
        <label>项目简介</label><input id="projDesc" placeholder="简短介绍" />
        <div class="row">
          <div><label>在线预览 URL</label><input id="projDemo" placeholder="https://..." /></div>
          <div><label>源码仓库 URL</label><input id="projRepo" placeholder="https://github.com/..." /></div>
        </div>
        <div class="row">
          <div><label>封面图 URL（可选）</label><input id="projCover" placeholder="https://..." /></div>
          <div><label>排序（数字越小越靠前）</label><input id="projOrder" type="number" value="0" /></div>
        </div>
        <div class="actions" style="margin-top:12px;">
          <button class="btn" onclick="saveProject()">保存作品</button>
          <button class="btn secondary" onclick="resetProjForm()">重置</button>
        </div>
      </div>
      <div class="panel"><h3>全部作品</h3><div id="projList"></div></div>
    </section>

    <section id="tab-settings" class="hidden">
      <div class="panel">
        <h3>个人主页信息</h3>
        <div class="row">
          <div><label>站点名称</label><input id="setSiteName" /></div>
          <div><label>主页大标题</label><input id="setHeadline" /></div>
        </div>
        <div class="row">
          <div><label>个人定位 / 头衔</label><input id="setRole" placeholder="全栈开发者" /></div>
          <div><label>所在地</label><input id="setLocation" placeholder="中国 · 上海" /></div>
        </div>
        <label>个人简介</label><textarea id="setBio" style="min-height:90px;"></textarea>
        <label>技能标签（逗号分隔）</label><input id="setSkills" placeholder="JavaScript, Cloudflare, Python" />
        <div class="row">
          <div><label>头像 URL（外链）</label><input id="setAvatar" placeholder="https://..." /></div>
          <div><label>GitHub 链接</label><input id="setGithub" placeholder="https://github.com/..." /></div>
        </div>
        <label>联系邮箱</label><input id="setEmail" placeholder="you@example.com" />
        <div class="actions" style="margin-top:14px;"><button class="btn" onclick="saveSettings()">保存设置</button><span id="setMsg" class="meta"></span></div>
      </div>
    </section>
  </div>
</div>
<script>
let postsCache=[],projectsCache=[];
async function apiReq(url,opts){opts=opts||{};opts.headers=Object.assign({'Content-Type':'application/json'},opts.headers||{});const res=await fetch(url,opts);const data=await res.json().catch(function(){return{};});if(!res.ok)throw new Error(data.error||'请求失败');return data;}
async function init(){try{var me=await apiReq('/api/auth/me');if(me.authenticated)showApp();}catch(e){}}
async function login(){try{await apiReq('/api/auth/login',{method:'POST',body:JSON.stringify({password:document.getElementById('pwdInput').value})});showApp();}catch(e){document.getElementById('loginMsg').textContent=e.message;}}
async function logout(){await apiReq('/api/auth/logout',{method:'POST'});location.reload();}
async function showApp(){document.getElementById('loginBox').classList.add('hidden');document.getElementById('appBox').classList.remove('hidden');document.getElementById('logoutBtn').classList.remove('hidden');await Promise.all([loadPosts(),loadProjects(),loadSettings()]);}
function showTab(name){['posts','projects','settings'].forEach(function(t){document.getElementById('tab-'+t).classList.toggle('hidden',t!==name);});}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function mdPreview(md){
  var text=String(md||'').replace(/\r\n/g,'\n');var blocks=[];
  text=text.replace(/\x60\x60\x60([a-zA-Z0-9_-]*)\n([\s\S]*?)\x60\x60\x60/g,function(_,lang,code){blocks.push('<pre>'+esc(code.trimEnd())+'</pre>');return '@@C'+(blocks.length-1)+'@@';});
  var inline=function(s){return esc(s).replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');};
  var out=[];text.split('\n').forEach(function(line){if(/^@@C\d+@@$/.test(line.trim())){out.push(line.trim());return;}var h=line.match(/^(#{1,3})\s+(.*)$/);if(h){out.push('<h'+h[1].length+'>'+inline(h[2])+'</h'+h[1].length+'>');return;}if(/^>\s?/.test(line)){out.push('<blockquote>'+inline(line.replace(/^>\s?/,''))+'</blockquote>');return;}if(/^[-*]\s+/.test(line)){out.push('<li>'+inline(line.replace(/^[-*]\s+/,''))+'</li>');return;}if(line.trim())out.push('<p>'+inline(line)+'</p>');});
  return out.join('\n').replace(/@@C(\d+)@@/g,function(_,i){return blocks[Number(i)]||'';});
}
function togglePreview(){document.getElementById('previewBox').classList.toggle('hidden');}
function renderPreview(){document.getElementById('previewContent').innerHTML=mdPreview(document.getElementById('postContent').value);}
async function loadPosts(){var d=await apiReq('/api/posts?all=1');postsCache=d.posts;document.getElementById('postList').innerHTML=postsCache.map(function(p){return '<div class="item"><div><strong>'+esc(p.title)+'</strong> <span class="meta">['+(p.published?'已发布':'草稿')+']</span><div class="meta">/'+esc(p.slug)+' · '+String(p.created_at||'').slice(0,10)+'</div></div><div class="actions"><button class="btn secondary" onclick="editPost('+p.id+')">编辑</button><button class="btn danger" onclick="deletePost('+p.id+')">删除</button></div></div>';}).join('')||'<p class="meta">暂无文章</p>';}
function editPost(id){var p=postsCache.find(function(x){return x.id===id;});if(!p)return;document.getElementById('postFormTitle').textContent='编辑文章 #'+id;['postId','postTitle','postSlug','postTags','postSummary','postContent'].forEach(function(k){document.getElementById(k).value=p[k.replace('post','').toLowerCase()]!=null?p[k.replace('post','').toLowerCase()]:'';});document.getElementById('postId').value=p.id;document.getElementById('postTitle').value=p.title;document.getElementById('postSlug').value=p.slug;document.getElementById('postTags').value=p.tags;document.getElementById('postSummary').value=p.summary;document.getElementById('postContent').value=p.content;document.getElementById('postPub').value=String(p.published);renderPreview();window.scrollTo({top:0,behavior:'smooth'});}
function resetPostForm(){document.getElementById('postFormTitle').textContent='新建文章';['postId','postTitle','postSlug','postTags','postSummary','postContent'].forEach(function(id){document.getElementById(id).value='';});document.getElementById('postPub').value='1';document.getElementById('previewContent').innerHTML='';}
async function savePost(){var id=document.getElementById('postId').value;var payload={title:document.getElementById('postTitle').value,slug:document.getElementById('postSlug').value,tags:document.getElementById('postTags').value,published:Number(document.getElementById('postPub').value),summary:document.getElementById('postSummary').value,content:document.getElementById('postContent').value};try{await apiReq(id?'/api/posts/'+id:'/api/posts',{method:id?'PUT':'POST',body:JSON.stringify(payload)});resetPostForm();await loadPosts();window.__toast('文章已保存');}catch(e){alert(e.message);}}
async function deletePost(id){if(!confirm('确认删除这篇文章？'))return;await apiReq('/api/posts/'+id,{method:'DELETE'});await loadPosts();}
async function loadProjects(){var d=await apiReq('/api/projects');projectsCache=d.projects;document.getElementById('projList').innerHTML=projectsCache.map(function(p){return '<div class="item"><div><strong>'+esc(p.title)+'</strong><div class="meta">'+esc(p.tech_stack||'')+' · 排序 '+p.sort_order+'</div></div><div class="actions"><button class="btn secondary" onclick="editProject('+p.id+')">编辑</button><button class="btn danger" onclick="deleteProject('+p.id+')">删除</button></div></div>';}).join('')||'<p class="meta">暂无作品</p>';}
function editProject(id){var p=projectsCache.find(function(x){return x.id===id;});if(!p)return;document.getElementById('projFormTitle').textContent='编辑作品 #'+id;document.getElementById('projId').value=p.id;document.getElementById('projTitle').value=p.title;document.getElementById('projTech').value=p.tech_stack;document.getElementById('projDesc').value=p.description;document.getElementById('projDemo').value=p.demo_url;document.getElementById('projRepo').value=p.repo_url;document.getElementById('projCover').value=p.cover_url;document.getElementById('projOrder').value=p.sort_order;window.scrollTo({top:0,behavior:'smooth'});}
function resetProjForm(){document.getElementById('projFormTitle').textContent='新建作品';['projId','projTitle','projTech','projDesc','projDemo','projRepo','projCover'].forEach(function(id){document.getElementById(id).value='';});document.getElementById('projOrder').value='0';}
async function saveProject(){var id=document.getElementById('projId').value;var payload={title:document.getElementById('projTitle').value,tech_stack:document.getElementById('projTech').value,description:document.getElementById('projDesc').value,demo_url:document.getElementById('projDemo').value,repo_url:document.getElementById('projRepo').value,cover_url:document.getElementById('projCover').value,sort_order:Number(document.getElementById('projOrder').value||0)};try{await apiReq(id?'/api/projects/'+id:'/api/projects',{method:id?'PUT':'POST',body:JSON.stringify(payload)});resetProjForm();await loadProjects();window.__toast('作品已保存');}catch(e){alert(e.message);}}
async function deleteProject(id){if(!confirm('确认删除这个作品？'))return;await apiReq('/api/projects/'+id,{method:'DELETE'});await loadProjects();}
async function loadSettings(){var s=await apiReq('/api/settings');var map={setSiteName:'site_name',setHeadline:'headline',setRole:'role',setLocation:'location',setBio:'bio',setSkills:'skills',setAvatar:'avatar_url',setGithub:'github_url',setEmail:'email'};Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el)el.value=s[map[id]]||'';});}
async function saveSettings(){var s={site_name:document.getElementById('setSiteName').value,headline:document.getElementById('setHeadline').value,role:document.getElementById('setRole').value,location:document.getElementById('setLocation').value,bio:document.getElementById('setBio').value,skills:document.getElementById('setSkills').value,avatar_url:document.getElementById('setAvatar').value,github_url:document.getElementById('setGithub').value,email:document.getElementById('setEmail').value};await apiReq('/api/settings',{method:'PUT',body:JSON.stringify(s)});var m=document.getElementById('setMsg');m.textContent='已保存';setTimeout(function(){m.textContent='';},2000);}
init();
</script>
</body>
</html>`;
}

function renderAvatar(settings) {
  const url = safeUrl(settings.avatar_url);
  const initial = escapeHtml(String(settings.headline || settings.site_name || "E").slice(0, 1));
  return `<div class="avatar"><div class="avatar-inner">${url ? `<img src="${escapeHtml(settings.avatar_url)}" alt="avatar" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" /><span style="display:none;">${initial}</span>` : initial}</div></div>`;
}

export default {
  async fetch(request, env) {
    if (!env.DB) {
      return html("<div class='wrap'><h2>尚未绑定数据库</h2><p>请在 Cloudflare Worker 的 Settings → Bindings 中添加 D1 Database，变量名填 <b>DB</b>。</p></div>", 500, CACHE_PRIVATE);
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      // ---------- API ----------
      if (path === "/api/auth/login" && method === "POST") {
        if (!env.ADMIN_PASSWORD) {
          return json({ error: "尚未设置 ADMIN_PASSWORD，请在 Worker Settings → Secrets 中添加" }, 500, { "Cache-Control": CACHE_PRIVATE });
        }
        const body = await request.json().catch(() => ({}));
        const ok = await verifyPassword(body.password || "", env.ADMIN_PASSWORD);
        if (!ok) return json({ error: "密码错误" }, 401, { "Cache-Control": CACHE_PRIVATE });
        const token = await createSession(env);
        const secure = url.protocol === "https:" ? "; Secure" : "";
        return json({ ok: true, token }, 200, {
          "Cache-Control": CACHE_PRIVATE,
          "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL}${secure}`,
        });
      }

      if (path === "/api/auth/logout" && method === "POST") {
        const token = extractToken(request);
        if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
        return json({ ok: true }, 200, {
          "Cache-Control": CACHE_PRIVATE,
          "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
        });
      }

      if (path === "/api/auth/me" && method === "GET") {
        return json({ authenticated: await isAuthed(request, env) }, 200, { "Cache-Control": CACHE_PRIVATE });
      }

      if (path === "/api/settings" && method === "GET") {
        return json(await getSettings(env), 200, { "Cache-Control": CACHE_PRIVATE });
      }

      if (path === "/api/settings" && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, { "Cache-Control": CACHE_PRIVATE });
        const body = await request.json().catch(() => ({}));
        const stmts = SETTINGS_KEYS
          .filter((k) => typeof body[k] === "string")
          .map((k) =>
            env.DB.prepare("INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
              .bind(k, body[k].trim())
          );
        if (stmts.length) await env.DB.batch(stmts);
        return json(await getSettings(env), 200, { "Cache-Control": CACHE_PRIVATE });
      }

      if (path === "/api/posts" && method === "GET") {
        const includeAll = url.searchParams.get("all") === "1" && (await isAuthed(request, env));
        const q = includeAll
          ? "SELECT * FROM posts ORDER BY created_at DESC, id DESC LIMIT ?"
          : "SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC LIMIT ?";
        const { results } = await env.DB.prepare(q).bind(LIMIT_POSTS).all();
        return json({ posts: results || [] }, 200, { "Cache-Control": includeAll ? CACHE_PRIVATE : CACHE_PUBLIC });
      }

      if (path === "/api/posts" && method === "POST") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, { "Cache-Control": CACHE_PRIVATE });
        const body = await request.json().catch(() => ({}));
        const title = String(body.title || "").trim();
        if (!title) return json({ error: "标题不能为空" }, 400);
        const slug = slugify(body.slug || title);
        try {
          const res = await env.DB.prepare(
            "INSERT INTO posts (slug, title, summary, content, tags, published) VALUES (?, ?, ?, ?, ?, ?)"
          ).bind(slug, title, String(body.summary || "").trim(), String(body.content || ""), String(body.tags || "").trim(), body.published === 0 ? 0 : 1).run();
          const post = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(res.meta.last_row_id).first();
          return json({ post }, 201, { "Cache-Control": CACHE_PRIVATE });
        } catch (err) {
          return json({ error: "创建失败（可能是 slug 重复）" }, 400, { "Cache-Control": CACHE_PRIVATE });
        }
      }

      const postIdMatch = path.match(/^\/api\/posts\/(\d+)$/);
      if (postIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, { "Cache-Control": CACHE_PRIVATE });
        const id = Number(postIdMatch[1]);
        const existing = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first();
        if (!existing) return json({ error: "文章不存在" }, 404);
        const body = await request.json().catch(() => ({}));
        await env.DB.prepare(
          "UPDATE posts SET slug=?, title=?, summary=?, content=?, tags=?, published=?, updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=?"
        ).bind(
          slugify(body.slug ?? existing.slug),
          String(body.title ?? existing.title).trim(),
          String(body.summary ?? existing.summary).trim(),
          body.content ?? existing.content,
          String(body.tags ?? existing.tags).trim(),
          body.published === undefined ? existing.published : body.published ? 1 : 0,
          id
        ).run();
        return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first() }, 200, { "Cache-Control": CACHE_PRIVATE });
      }

      if (postIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, { "Cache-Control": CACHE_PRIVATE });
        await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(Number(postIdMatch[1])).run();
        return json({ ok: true }, 200, { "Cache-Control": CACHE_PRIVATE });
      }

      if (path === "/api/projects" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
        return json({ projects: results || [] }, 200, { "Cache-Control": CACHE_PUBLIC });
      }

      if (path === "/api/projects" && method === "POST") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, { "Cache-Control": CACHE_PRIVATE });
        const body = await request.json().catch(() => ({}));
        const title = String(body.title || "").trim();
        if (!title) return json({ error: "项目名称不能为空" }, 400);
        const res = await env.DB.prepare(
          "INSERT INTO projects (title, description, tech_stack, demo_url, repo_url, cover_url, featured, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(
          title, String(body.description || "").trim(), String(body.tech_stack || "").trim(),
          String(body.demo_url || "").trim(), String(body.repo_url || "").trim(), String(body.cover_url || "").trim(),
          body.featured === 0 ? 0 : 1, Number(body.sort_order ?? 0)
        ).run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(res.meta.last_row_id).first() }, 201, { "Cache-Control": CACHE_PRIVATE });
      }

      const projIdMatch = path.match(/^\/api\/projects\/(\d+)$/);
      if (projIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, { "Cache-Control": CACHE_PRIVATE });
        const id = Number(projIdMatch[1]);
        const existing = await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(id).first();
        if (!existing) return json({ error: "项目不存在" }, 404);
        const body = await request.json().catch(() => ({}));
        await env.DB.prepare(
          "UPDATE projects SET title=?, description=?, tech_stack=?, demo_url=?, repo_url=?, cover_url=?, featured=?, sort_order=? WHERE id=?"
        ).bind(
          String(body.title ?? existing.title).trim(), String(body.description ?? existing.description).trim(),
          String(body.tech_stack ?? existing.tech_stack).trim(), String(body.demo_url ?? existing.demo_url).trim(),
          String(body.repo_url ?? existing.repo_url).trim(), String(body.cover_url ?? existing.cover_url).trim(),
          body.featured === undefined ? existing.featured : body.featured ? 1 : 0,
          body.sort_order === undefined ? existing.sort_order : Number(body.sort_order), id
        ).run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(id).first() }, 200, { "Cache-Control": CACHE_PRIVATE });
      }

      if (projIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401, { "Cache-Control": CACHE_PRIVATE });
        await env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(Number(projIdMatch[1])).run();
        return json({ ok: true }, 200, { "Cache-Control": CACHE_PRIVATE });
      }

      // ---------- Pages ----------
      const settings = await getSettings(env);

      if (path === "/" && method === "GET") {
        const [postsRes, projectsRes] = await Promise.all([
          env.DB.prepare("SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC LIMIT ?").bind(5).all(),
          env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, id DESC LIMIT ?").bind(4).all(),
        ]);
        const skills = String(settings.skills || "").split(",").map((s) => s.trim()).filter(Boolean)
          .map((s) => `<span class="chip">${escapeHtml(s)}</span>`).join("");
        const body = `
          <section class="hero">
            ${renderAvatar(settings)}
            <div>
              ${settings.role ? `<span class="role">${escapeHtml(settings.role)}</span>` : ""}
              <h1>${escapeHtml(settings.headline)}</h1>
              <p>${escapeHtml(settings.bio)}</p>
              ${settings.location ? `<div class="meta" style="margin-bottom:12px;">📍 ${escapeHtml(settings.location)}</div>` : ""}
              <div class="social">
                ${safeUrl(settings.github_url) ? `<a href="${escapeHtml(settings.github_url)}" target="_blank" rel="noopener">GitHub ↗</a>` : ""}
                ${settings.email ? `<a href="mailto:${escapeHtml(settings.email)}">Email ✉</a>` : ""}
              </div>
              ${skills ? `<div class="chips">${skills}</div>` : ""}
            </div>
          </section>
          <section class="section">
            <div class="section-head"><h2>精选作品</h2><a href="/projects">查看全部 →</a></div>
            <div class="grid">${(projectsRes.results || []).map(renderProjectCard).join("") || '<div class="empty">暂无作品，前往 /admin 添加。</div>'}</div>
          </section>
          <section class="section">
            <div class="section-head"><h2>最新文章</h2><a href="/blog">查看全部 →</a></div>
            <div class="post-list">${(postsRes.results || []).map(renderPostItem).join("") || '<div class="empty">暂无文章，前往 /admin 发布。</div>'}</div>
          </section>`;
        return html(layout("首页", settings, body, "home"));
      }

      if (path === "/blog" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC LIMIT ?").bind(LIMIT_POSTS).all();
        const posts = results || [];
        const tags = [...new Set(posts.flatMap((p) => String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean)))];
        const clientPosts = posts.map((p) => ({ title: p.title, slug: p.slug, summary: p.summary, tags: p.tags, created_at: p.created_at, read: estimateReadTime(p.content) }));
        const safeJson = JSON.stringify(clientPosts).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
        const body = `
          <h1 class="page-title">博客文章</h1>
          <div class="toolbar">
            <input class="search" id="searchInput" placeholder="搜索标题、摘要或标签…" oninput="filterPosts()" />
          </div>
          <div class="filter-chips" style="margin-bottom:22px;">
            <button class="filter-chip active" data-tag="" onclick="setTag(this,'')">全部</button>
            ${tags.map((t) => `<button class="filter-chip" data-tag="${escapeHtml(t)}" onclick="setTag(this,'${escapeHtml(t).replace(/'/g, "\\'")}')">${escapeHtml(t)}</button>`).join("")}
          </div>
          <div class="post-list" id="postList"></div>
          <script>
          var ALL_POSTS=${safeJson};var ACTIVE_TAG='';
          function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
          function setTag(el,t){ACTIVE_TAG=t;document.querySelectorAll('.filter-chip').forEach(function(x){x.classList.remove('active');});el.classList.add('active');filterPosts();}
          function filterPosts(){var q=document.getElementById('searchInput').value.toLowerCase().trim();var list=ALL_POSTS.filter(function(p){var tagOk=!ACTIVE_TAG||String(p.tags||'').split(',').map(function(x){return x.trim();}).indexOf(ACTIVE_TAG)>=0;var s=(p.title+' '+p.summary+' '+p.tags).toLowerCase();return tagOk&&(!q||s.indexOf(q)>=0);});document.getElementById('postList').innerHTML=list.map(function(p){return '<article class="post-item"><h3><a href="/blog/'+encodeURIComponent(p.slug)+'">'+esc(p.title)+'</a></h3><div class="meta">'+esc(String(p.created_at||'').slice(0,10))+(p.tags?' · '+esc(p.tags):'')+' · 约 '+p.read+' 分钟</div><p>'+esc(p.summary)+'</p></article>';}).join('')||'<div class="empty">没有匹配的文章</div>';}
          filterPosts();
          </script>`;
        return html(layout("博客", settings, body, "blog"));
      }

      const blogMatch = path.match(/^\/blog\/([^/]+)$/);
      if (blogMatch && method === "GET") {
        const slug = decodeURIComponent(blogMatch[1]);
        const post = await env.DB.prepare("SELECT * FROM posts WHERE slug = ? AND published = 1").bind(slug).first();
        if (!post) return html(layout("404", settings, "<h1 class='page-title'>404 · 文章不存在</h1><p><a href='/blog'>← 返回博客</a></p>", "blog"), 404);
        const rendered = renderMarkdown(post.content);
        const read = estimateReadTime(post.content);
        const body = `
          <a class="backlink" href="/blog">← 返回博客</a>
          <div class="article-layout">
            <article class="prose">
              <div class="meta">${escapeHtml((post.created_at || "").slice(0, 10))}${post.tags ? ` · ${escapeHtml(post.tags)}` : ""} · 约 ${read} 分钟阅读</div>
              <h1>${escapeHtml(post.title)}</h1>
              ${post.summary ? `<p style="color:var(--muted);font-size:1.05rem;">${escapeHtml(post.summary)}</p>` : ""}
              <div>${rendered.html}</div>
            </article>
            ${tocHtml(rendered.toc)}
          </div>`;
        return html(layout(post.title, settings, body, "blog"));
      }

      if (path === "/projects" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, id DESC LIMIT ?").bind(LIMIT_PROJECTS).all();
        const body = `<h1 class="page-title">作品集</h1><div class="grid">${(results || []).map(renderProjectCard).join("") || '<div class="empty">暂无作品。</div>'}</div>`;
        return html(layout("作品集", settings, body, "projects"));
      }

      if (path === "/admin" && method === "GET") {
        return html(renderAdmin(settings), 200, CACHE_PRIVATE);
      }

      return html(layout("404", settings, "<h1 class='page-title'>404 · 页面不存在</h1><p><a href='/'>← 返回首页</a></p>"), 404);
    } catch (err) {
      return html(`<div class='wrap'><h2>运行出错</h2><pre>${escapeHtml(String(err))}</pre></div>`, 500, CACHE_PRIVATE);
    }
  },
};
