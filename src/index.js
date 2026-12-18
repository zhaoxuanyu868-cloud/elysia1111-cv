// elysia1111.cv — Single-file ES Module Worker
// Binding: D1 -> env.DB ; Secret -> env.ADMIN_PASSWORD
// All HTML templates containing inline JS/regex use String.raw.

const SESSION_COOKIE = "elysia_admin_session";
const SESSION_TTL = 60 * 60 * 24 * 7;
const VERSION = "2026.12.18b";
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

// ---------- Bilibili BV & Media Helpers ----------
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
  const t = String((p && p.tech_stack) || "").toLowerCase();
  if (isBilibiliVideo(p && p.demo_url) || isDirectVideoUrl(p && p.demo_url) || t.includes("视频") || t.includes("動画") || t.includes("video")) return "video";
  if (isPlaygroundUrl(p && p.demo_url) || t.includes("3d") || t.includes("互动") || t.includes("インタラクティブ") || t.includes("webgl") || t.includes("three")) return "interactive";
  return "web";
}
function classifyCategory(p) {
  const explicit = String((p && p.category) || "").toLowerCase().trim();
  if (["video", "3d", "aigc", "interactive"].includes(explicit)) return explicit;
  const t = String((p && p.tech_stack) || "").toLowerCase();
  if (isBilibiliVideo(p && p.demo_url) || isDirectVideoUrl(p && p.demo_url) || t.includes("video") || t.includes("動画") || t.includes("视频") || t.includes("150bpm")) return "video";
  if (t.includes("live2d") || t.includes("interactive") || t.includes("インタラクティブ") || t.includes("互动")) return "interactive";
  if (t.includes("three") || t.includes("webgl") || t.includes("glsl") || t.includes("3d") || t.includes("点云") || t.includes("点群")) return "3d";
  if (t.includes("aigc") || t.includes("comfyui") || t.includes("qwen") || t.includes("2k") || t.includes("multi-view")) return "aigc";
  return "interactive";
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
    const label = lang ? '<span class="code-lang">' + escapeHtml(lang) + "</span>" : "";
    codeBlocks.push('<div class="code-wrap"><pre class="code-block">' + label + "<code>" + escapeHtml(code.trimEnd()) + '</code></pre><button class="copy-btn" type="button" data-copy="' + idx + '" data-i18n="copy_code">COPY</button></div>');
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

// ---------- Curatorial Defaults & 5 Real Project Slots ----------
const SETTINGS_KEYS = [
  "site_name", "headline", "bio", "github_url", "email", "avatar_url",
  "skills", "role", "location", "status_text", "now_items", "skill_groups",
  "timeline_items", "toolkit_items", "bio_long", "quotes", "bilibili_url",
  "portfolio_pdf_url", "media_cdn_base",
  "live2d_enabled", "live2d_model_url", "assistant_api_url"
];
const DEFAULT_HEADLINE = "こんにちは。わたしのデジタル空間へ。";
const DEFAULT_BIO = "ブログ記事と制作実績をまとめています。管理画面からいつでも編集できます。";

const CURATED_SLOTS = [
  {
    sort_order: 1,
    category: "video",
    status_badge: "",
    title: "《サイバー竹簡 / Cyber Bamboo》",
    title_zh: "《赛博竹简 / Cyber Bamboo》",
    description: "Playwright と Chromium を用いた 9 パート構成のプロシージャル・コードアニメーション短編映像（30fps / 150BPM）。",
    description_zh: "9 段式程序化代码动画短片，使用 Playwright 驱动 Chromium 帧渲染实现（30fps / 150BPM）。",
    tech_stack: "Playwright, Chromium, Procedural Animation, 30fps / 150BPM",
    detail_ja: "背景：古典的な竹簡の縦書配列リズムを、ブラウザ自動制御による映像フレーム生成で再解釈した実験的短編作品。\n\n中核技術：Playwright + Chromium ヘッドレス環境上で 150BPM の拍節に同期した 9 つの視覚シーンを 30fps で決定論的レンダリング。\n\n成果：非線形編集に頼らない純コード生成映像パイプラインを確立。",
    detail_zh: "背景：以竹简的纵向编排秩序为灵感，探索纯前端程序化代码作为影像创作媒介的可能性。\n\n核心技术：利用 Playwright + Chromium 在确定性时间轴上逐帧输出 30fps / 150BPM 节拍同步的 9 段视觉序列。\n\n产出：验证了无需传统非线性软件介入的纯代码短片生产管线。",
    demo_url: "",
    repo_url: "",
    cover_url: ""
  },
  {
    sort_order: 2,
    category: "3d",
    status_badge: "",
    title: "《一平方メートルの星海》",
    title_zh: "《一平方的星海》",
    description: "キャンパス微ドキュメンタリーと Three.js / GLSL 3D シーン、Depth-Anything-V2 深度点群を融合した映像・空間作品。",
    description_zh: "校园微纪录片与 Three.js / GLSL 3D 场景、Depth-Anything-V2 深度点云融合的空间视觉作品。",
    tech_stack: "Three.js, GLSL, Depth-Anything-V2, Point Cloud",
    detail_ja: "背景：日常的なキャンパス空間の記録映像と三次元点群空間を接続し、ミクロな視点から広がる空間表現を探究。\n\n中核技術：実写フレームから Depth-Anything-V2 で推定した深度マップを Three.js とカスタム GLSL シェーダーでリアルタイム点群空間へ再構築。\n\n成果：実写ドキュメンタリーとリアルタイム 3D 空間演出の統合。",
    detail_zh: "背景：将校园微纪录片的写实记录与三维深度点云重构结合，探讨有限日常空间中的尺度延展。\n\n核心技术：通过 Depth-Anything-V2 提取实拍画面深度信息，并在 Three.js 与自定义 GLSL 着色器中转换为可交互 3D 点云场景。\n\n产出：完成实拍影像与实时 WebGL 空间场融合的视听实验。",
    demo_url: "",
    repo_url: "",
    cover_url: ""
  },
  {
    sort_order: 3,
    category: "aigc",
    status_badge: "",
    title: "《蜀韻文心》漢文 AIGC デジタル学習プラットフォーム",
    title_zh: "《蜀韵文心》初中文言文 AIGC 数字学习平台",
    description: "WeChat ミニプログラムと仮想案内役「蜀小韻」、全4話の『出師表』AIGC 情景動画、3D 三国マップおよび Qwen 対話モジュールを統合。",
    description_zh: "集微信小程序与虚拟形象「蜀小韵」、4 集《出师表》AIGC 情景教学视频、3D 三国地图与 Qwen 智能问答于一体的数字学习平台。",
    tech_stack: "WeChat Mini Program, AIGC Video, 3D Map, Qwen",
    detail_ja: "背景：中学古典学習における没入感と双方向性を高めるため、生成 AI 映像・3D 地理可視化・対話学習を一体化。\n\n中核技術：案内キャラクター「蜀小韻」、全4話『出師表』AIGC 情景映像、インタラクティブ 3D 三国マップ、Qwen 基盤の解説対話モジュールを連携。\n\n成果：古典テキストの空間的・視覚的理解を支援する実践的学習体験を構築。",
    detail_zh: "背景：针对初中文言文学习中的时空理解痛点，打造融合虚拟人、生成式影像与空间地理可视化的数字教育产品。\n\n核心技术：构建虚拟形象「蜀小韵」、制作 4 集《出师表》AIGC 情景教学短片，并集成 3D 三国历史地图与 Qwen 大模型问答模块。\n\n产出：形成可落地的微信小程序端多模态文言文学习闭环。",
    demo_url: "",
    repo_url: "",
    cover_url: ""
  },
  {
    sort_order: 4,
    category: "aigc",
    status_badge: "",
    title: "《妖怪名単》第3期 2K キャラクター多視点設定パイプライン",
    title_zh: "《妖怪名单》第三季 2K 角色多视角设定管线",
    description: "2K 解像度におけるキャラクター三面図の一貫性生成と品質検査に特化した制作パイプライン。",
    description_zh: "专注于 2K 分辨率角色三视图一致性生成与自动化质检的生产工作流。",
    tech_stack: "AIGC Pipeline, 2K Multi-View, Consistency QA",
    detail_ja: "背景：アニメーション制作の前工程において、高精細な 2K キャラクター三面図を安定した造形一貫性のもとで生成する実務要件への対応。\n\n中核技術：多視点制御条件と段階的アップスケールを組み合わせた 2K 設定画生成フロー、および姿勢・細部の整合性チェック工程を設計。\n\n成果：制作ラインにおけるキャラクター設定資産の生成安定性と検収効率を向上。",
    detail_zh: "背景：面向商业动画制作前期设定需求，解决高分辨率多视角角色设定图在跨角度下服饰、五官与比例漂移问题。\n\n核心技术：设计多视角约束控制与分阶段 2K 高清放大流程，并建立标准化的一致性校验与质检节点。\n\n产出：独立沉淀为可复用的 2K 角色三视图工程化制作管线。",
    demo_url: "",
    repo_url: "",
    cover_url: ""
  },
  {
    sort_order: 5,
    category: "interactive",
    status_badge: "WIP",
    title: "Live2D キャラクターパーツ分割・日中バイリンガル小規模モデル連動",
    title_zh: "Live2D 角色拆层与双语小模型联动助手",
    description: "Live2D 向けキャラクターパーツ分割・モーション連動と、軽量な日中バイリンガル対話小規模モデルの実験（継続開発中）。",
    description_zh: "Live2D 角色精细拆层制作与轻量级中日双语小模型对话联动实验（持续开发中）。",
    tech_stack: "Live2D, Layer Rigging, Small LLM, JP/ZH Dialogue",
    detail_ja: "背景：2D キャラクター表現の即時性と、軽量な日中バイリンガル対話モデルをウェブ上で自然に結びつけるインタラクティブ研究。\n\n中核技術：Live2D 用の精密なパーツ分割・表情パラメータ設計と、低遅延な日中バイリンガル小規模モデル API のストリーミング連動を検証中。\n\nステータス：継続開発中（モデル・対話 API の公開統合に向けて段階実装中）。",
    detail_zh: "背景：探索细腻的 2D 角色骨骼表现与轻量级本地/边缘双语对话小模型在网页端的低延迟情感交互。\n\n核心技术：推进 Live2D 角色精细拆层与表情参数绑定，并验证中日双语小模型接口与实时动作状态机的联动机制。\n\n状态：持续开发中，后续将通过独立配置直接挂载至网页右下角交互层。",
    demo_url: "",
    repo_url: "",
    cover_url: ""
  }
];

const DEFAULT_TIMELINE = [
  {
    date: "2026 —",
    tag: "INTERACTIVE",
    title: "Live2D × 日中バイリンガル対話インタラクション研究",
    title_zh: "Live2D 角色拆层与双语小模型交互实验",
    desc: "Live2D パーツ分割設計と軽量小規模モデルのリアルタイム連動プロトタイプを継続開発中。",
    desc_zh: "持续推进 Live2D 角色精细拆层制作与轻量级中日双语对话小模型的前端交互整合。"
  },
  {
    date: "2025",
    tag: "AIGC / 3D",
    title: "《蜀韻文心》・《妖怪名単》2K 多視点パイプライン・《一平方メートルの星海》",
    title_zh: "《蜀韵文心》平台、2K 多视角设定管线与《一平方的星海》",
    desc: "生成式 AI 映像教材・2K 三面図一貫性管線、および Depth-Anything-V2 点群と Three.js の空間映像作品を制作。",
    desc_zh: "完成文言文 AIGC 学习小程序、2K 角色三视图一致性管线，以及融合深度点云与 Three.js 的空间微纪录片。"
  },
  {
    date: "2024",
    tag: "VIDEO",
    title: "《サイバー竹簡》プロシージャル・コードアニメーション制作",
    title_zh: "《赛博竹简》程序化代码动画短片创作",
    desc: "Playwright + Chromium による 30fps / 150BPM 同期の 9 パートコード映像表現を構築。",
    desc_zh: "利用 Playwright 驱动 Chromium 完成 9 段式 30fps / 150BPM 节拍同步代码动画短片。"
  }
];

const DEFAULT_SKILLS = [
  { name: "3D・リアルタイムグラフィックス", name_zh: "3D 与实时图形", items: ["Three.js", "WebGL / GLSL", "Depth-Anything-V2", "Point Cloud"] },
  { name: "映像・プロシージャルアニメーション", name_zh: "影像与程序化动画", items: ["Playwright / Chromium", "Procedural Video (30fps)", "Motion Direction", "Audio-Sync Rhythm"] },
  { name: "AIGC パイプライン・表現設計", name_zh: "AIGC 制作管线", items: ["2K Multi-View Consistency", "AIGC Scenario Video", "Live2D Layering", "Qwen / Small LLM"] },
  { name: "Web・インタラクティブ実装", name_zh: "Web 与交互开发", items: ["TypeScript / JavaScript", "WeChat Mini Program", "Interactive UI", "Python"] }
];

const DEFAULT_TOOLKIT = [
  { name: "Three.js / GLSL", desc: "Real-time 3D & Shader Rendering", url: "https://threejs.org", icon: "3D" },
  { name: "Playwright", desc: "Deterministic Frame Animation", url: "https://playwright.dev", icon: "PW" },
  { name: "Live2D Cubism", desc: "2D Character Layering & Rigging", url: "https://www.live2d.com", icon: "L2" },
  { name: "Python", desc: "AIGC Pipelines & Depth Estimation", url: "https://www.python.org", icon: "PY" }
];

// ---------- Idempotent Schema & One-Time Safe Migration ----------
const schemaCache = new WeakMap();
function ensureSchema(env) {
  const db = env.DB;
  if (!schemaCache.has(db)) {
    schemaCache.set(db, Promise.all([
      db.prepare("CREATE TABLE IF NOT EXISTS guestbook (id INTEGER PRIMARY KEY AUTOINCREMENT, nickname TEXT NOT NULL, message TEXT NOT NULL, website TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))").run(),
      db.prepare("CREATE TABLE IF NOT EXISTS post_likes (post_id INTEGER PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0)").run(),
      db.prepare("CREATE TABLE IF NOT EXISTS project_meta (project_id INTEGER PRIMARY KEY, title_zh TEXT NOT NULL DEFAULT '', description_zh TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '', status_badge TEXT NOT NULL DEFAULT '', detail_ja TEXT NOT NULL DEFAULT '', detail_zh TEXT NOT NULL DEFAULT '')").run(),
    ]).catch(() => null));
  }
  return schemaCache.get(db);
}

const seedCache = new WeakMap();
function ensureCuratorialSeed(env) {
  const db = env.DB;
  if (!seedCache.has(db)) {
    seedCache.set(db, (async () => {
      const marker = await db.prepare("SELECT value FROM site_settings WHERE key = ?").bind("curatorial_slots_v1").first();
      if (marker) return;

      // Keep legacy starter row intact in D1 while hiding it from public gallery
      await db.prepare("UPDATE projects SET featured = 0 WHERE title = ?").bind("个人博客与作品集系统").run().catch(() => {});

      const existing = await db.prepare("SELECT id, title FROM projects LIMIT 200").all();
      const titleSet = new Set((existing.results || []).map((r) => String(r.title || "").trim()));

      for (const slot of CURATED_SLOTS) {
        if (!titleSet.has(slot.title)) {
          const ins = await db.prepare("INSERT INTO projects (title, description, tech_stack, demo_url, repo_url, cover_url, featured, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)")
            .bind(slot.title, slot.description, slot.tech_stack, slot.demo_url, slot.repo_url, slot.cover_url, slot.sort_order).run();
          const pid = ins && ins.meta && ins.meta.last_row_id;
          if (pid) {
            await db.prepare("INSERT OR REPLACE INTO project_meta (project_id, title_zh, description_zh, category, status_badge, detail_ja, detail_zh) VALUES (?, ?, ?, ?, ?, ?, ?)")
              .bind(pid, slot.title_zh, slot.description_zh, slot.category, slot.status_badge, slot.detail_ja, slot.detail_zh).run();
          }
        }
      }

      // Clean legacy starter boilerplate from site_settings if untouched
      const sRows = await db.prepare("SELECT key, value FROM site_settings").all();
      const sMap = {};
      for (const r of sRows.results || []) sMap[r.key] = r.value;
      const updates = [
        db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('curatorial_slots_v1', '1')"),
      ];
      if (!sMap.ja_migrated) {
        updates.push(
          db.prepare("UPDATE site_settings SET value = ? WHERE key = 'headline' AND value = ?").bind(DEFAULT_HEADLINE, "你好，欢迎来到我的个人空间"),
          db.prepare("UPDATE site_settings SET value = ? WHERE key = 'bio' AND value = ?").bind(DEFAULT_BIO, "这里记录我的博客文章与精选作品。登录 /admin 后台即可随时编辑这段简介。"),
          db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('ja_migrated', '1')")
        );
      }
      if (sMap.timeline_items && (/Cloudflare Workers|サイトを全面リニューアル|個人テックブログを構築/.test(sMap.timeline_items))) {
        updates.push(db.prepare("INSERT INTO site_settings (key, value) VALUES ('timeline_items', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(DEFAULT_TIMELINE)));
      }
      if (sMap.skill_groups && (/Cloudflare Workers|D1 SQLite|Zero-Dep/.test(sMap.skill_groups))) {
        updates.push(db.prepare("INSERT INTO site_settings (key, value) VALUES ('skill_groups', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(DEFAULT_SKILLS)));
      }
      if (sMap.toolkit_items && (/Cloudflare|Google Cloud Storage/.test(sMap.toolkit_items))) {
        updates.push(db.prepare("INSERT INTO site_settings (key, value) VALUES ('toolkit_items', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(DEFAULT_TOOLKIT)));
      }
      if (sMap.location === "TOKYO // JST+9") {
        updates.push(db.prepare("INSERT INTO site_settings (key, value) VALUES ('location', 'Tokyo, Japan') ON CONFLICT(key) DO UPDATE SET value=excluded.value"));
      }
      if (sMap.status_text === "EXHIBITION OPEN // RESEARCHING" || sMap.status_text === "オンライン · 制作中") {
        updates.push(db.prepare("INSERT INTO site_settings (key, value) VALUES ('status_text', '') ON CONFLICT(key) DO UPDATE SET value=excluded.value"));
      }
      await db.batch(updates);
    })().catch(() => null));
  }
  return seedCache.get(db);
}

function parseList(raw, fallback) {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
function isLegacyBoilerplate(raw) {
  return /Cloudflare|D1 SQLite|Zero-Dep|サイトを全面リニューアル|個人テックブログを構築/.test(String(raw || ""));
}

async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM site_settings").all();
  const map = {};
  for (const r of results || []) map[r.key] = r.value;
  const rawSkills = map.skill_groups && !isLegacyBoilerplate(map.skill_groups) ? parseList(map.skill_groups, DEFAULT_SKILLS) : DEFAULT_SKILLS;
  const rawTimeline = map.timeline_items && !isLegacyBoilerplate(map.timeline_items) ? parseList(map.timeline_items, DEFAULT_TIMELINE) : DEFAULT_TIMELINE;
  const rawToolkit = map.toolkit_items && !isLegacyBoilerplate(map.toolkit_items) ? parseList(map.toolkit_items, DEFAULT_TOOLKIT) : DEFAULT_TOOLKIT;

  return {
    site_name: map.site_name || "elysia1111.cv",
    headline: map.headline || DEFAULT_HEADLINE,
    bio: map.bio || DEFAULT_BIO,
    github_url: map.github_url || "",
    email: map.email || "",
    avatar_url: map.avatar_url || "",
    skills: map.skills || "",
    role: map.role || "",
    location: map.location === "TOKYO // JST+9" ? "Tokyo, Japan" : (map.location || "Tokyo, Japan"),
    status_text: map.status_text || "",
    now_items: parseList(map.now_items, []),
    skill_groups: rawSkills,
    timeline_items: rawTimeline,
    toolkit_items: rawToolkit,
    bio_long: map.bio_long || "",
    quotes: parseList(map.quotes, []),
    bilibili_url: map.bilibili_url || "",
    portfolio_pdf_url: map.portfolio_pdf_url || "",
    media_cdn_base: map.media_cdn_base || "",
    live2d_enabled: map.live2d_enabled === "1" ? "1" : "0",
    live2d_model_url: map.live2d_model_url || "",
    assistant_api_url: map.assistant_api_url || "",
  };
}

function normalizeProject(p, i) {
  const cat = classifyCategory(p);
  return {
    id: p.id ?? (i + 1),
    index_str: String(i + 1).padStart(2, "0"),
    title: p.title || "",
    title_zh: p.title_zh || p.title || "",
    description: p.description || "",
    description_zh: p.description_zh || p.description || "",
    tech_stack: p.tech_stack || "",
    demo_url: p.demo_url || "",
    repo_url: p.repo_url || "",
    cover_url: p.cover_url || "",
    featured: p.featured === 0 ? 0 : 1,
    sort_order: Number(p.sort_order ?? i + 1),
    category: cat,
    status_badge: p.status_badge || (cat === "interactive" && String(p.title || "").includes("Live2D") ? "WIP" : ""),
    detail_ja: p.detail_ja || p.description || "",
    detail_zh: p.detail_zh || p.description_zh || p.description || "",
  };
}

async function fetchProjects(env, includeDrafts = false) {
  const q = includeDrafts
    ? "SELECT p.*, m.title_zh, m.description_zh, m.category, m.status_badge, m.detail_ja, m.detail_zh FROM projects p LEFT JOIN project_meta m ON m.project_id = p.id ORDER BY p.sort_order ASC, p.id ASC LIMIT ?"
    : "SELECT p.*, m.title_zh, m.description_zh, m.category, m.status_badge, m.detail_ja, m.detail_zh FROM projects p LEFT JOIN project_meta m ON m.project_id = p.id WHERE p.featured != 0 ORDER BY p.sort_order ASC, p.id ASC LIMIT ?";
  const { results } = await env.DB.prepare(q).bind(LIMIT_PROJECTS).all();
  const rows = results || [];
  if (!includeDrafts && rows.length === 0) {
    return CURATED_SLOTS.map((s, i) => normalizeProject({ ...s, id: i + 1 }, i));
  }
  return rows.map((r, i) => normalizeProject(r, i));
}

// ---------- CSS Design System (Minimal Tokyo Gallery · High Whitespace · Zero Noise) ----------
const STYLE = String.raw`
:root{
  color-scheme:dark;
  --bg:#0B0C10;
  --surface:#111319;
  --surface-2:#161820;
  --header-bg:rgba(11,12,16,0.88);
  --line:rgba(255,255,255,0.10);
  --line-hi:rgba(255,255,255,0.24);
  --text:#F2F3F5;
  --muted:#9A9FA8;
  --faint:#676C77;
  --accent:#7AB8E8;
  --ok:#34D399;
  --danger:#FB7185;
  --mono:ui-monospace,"SFMono-Regular","JetBrains Mono",Menlo,Consolas,monospace;
  --sans:"Inter","Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans SC","Yu Gothic",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
}
:root[data-theme="light"]{
  color-scheme:light;
  --bg:#F6F5F1;
  --surface:#FFFFFF;
  --surface-2:#ECEAE3;
  --header-bg:rgba(246,245,241,0.92);
  --line:rgba(17,19,24,0.11);
  --line-hi:rgba(17,19,24,0.28);
  --text:#14161B;
  --muted:#525763;
  --faint:#808694;
  --accent:#1D5F96;
  --ok:#059669;
  --danger:#E11D48;
}
*{box-sizing:border-box;border-radius:0;}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;}
body{
  margin:0;min-height:100vh;background:var(--bg);color:var(--text);
  font-family:var(--sans);font-size:15px;line-height:1.72;
  letter-spacing:0.01em;overflow-x:hidden;-webkit-font-smoothing:antialiased;
}
a{color:inherit;text-decoration:none;transition:color .18s,border-color .18s,background .18s;}
button,input,textarea,select{font-family:inherit;color:inherit;}
img,svg{max-width:100%;display:block;}
.mono{font-family:var(--mono);}
.hidden{display:none!important;}
.wrap{width:min(1160px,100% - 48px);margin:0 auto;}

/* Minimal Header */
.site-header{
  position:sticky;top:0;z-index:50;height:60px;
  background:var(--header-bg);
  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  border-bottom:1px solid var(--line);
}
.nav{
  width:min(1160px,100% - 48px);height:100%;margin:0 auto;
  display:flex;align-items:center;justify-content:space-between;gap:20px;
}
.brand{
  font-family:var(--mono);font-size:.92rem;font-weight:700;
  letter-spacing:.06em;white-space:nowrap;flex:none;
}
.nav-links{display:flex;align-items:center;gap:26px;}
.nav-links a{
  font-family:var(--mono);font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;
  color:var(--muted);padding:6px 0;border-bottom:1px solid transparent;white-space:nowrap;
}
.nav-links a:hover,.nav-links a.active{color:var(--text);border-bottom-color:var(--accent);}
.nav-controls{display:flex;align-items:center;gap:8px;flex:none;}
.seg{display:inline-flex;border:1px solid var(--line);background:var(--surface);}
.seg-btn{
  border:0;background:transparent;color:var(--muted);padding:5px 9px;cursor:pointer;
  font-family:var(--mono);font-size:.72rem;letter-spacing:.05em;transition:.16s;
}
.seg-btn.on{background:var(--text);color:var(--bg);font-weight:700;}
.ctrl-btn{
  border:1px solid var(--line);background:var(--surface);color:var(--text);
  height:29px;padding:0 10px;cursor:pointer;font-family:var(--mono);font-size:.72rem;
  display:inline-flex;align-items:center;gap:5px;white-space:nowrap;transition:.16s;
}
.ctrl-btn:hover{border-color:var(--line-hi);}

/* Buttons & Inputs */
.btn-min{
  display:inline-flex;align-items:center;gap:8px;padding:11px 20px;
  border:1px solid var(--line-hi);background:var(--surface);color:var(--text);
  font-family:var(--mono);font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;
  cursor:pointer;white-space:nowrap;transition:.18s;
}
.btn-min:hover{border-color:var(--accent);color:var(--accent);}
.btn-min.primary{background:var(--text);color:var(--bg);border-color:var(--text);font-weight:700;}
.btn-min.primary:hover{background:var(--accent);border-color:var(--accent);color:#0B0C10;}
.btn-min.sm{padding:7px 12px;font-size:.72rem;}
.btn-min.danger{border-color:var(--danger);color:var(--danger);}
.btn-min.danger:hover{background:var(--danger);color:#fff;}
.input-min{
  width:100%;background:var(--surface);border:1px solid var(--line);color:var(--text);
  padding:10px 12px;font-size:.9rem;outline:none;transition:border-color .16s;
}
.input-min:focus{border-color:var(--accent);}

/* Sections */
.section{padding:84px 0;border-bottom:1px solid var(--line);}
.section:last-of-type{border-bottom:0;}
.sec-kicker{
  font-family:var(--mono);font-size:.73rem;letter-spacing:.12em;
  color:var(--faint);text-transform:uppercase;margin-bottom:12px;
}
.sec-heading{
  margin:0;font-size:clamp(1.55rem,2.8vw,2.15rem);line-height:1.22;
  letter-spacing:-0.025em;font-weight:700;
}
.sec-head-row{
  display:flex;align-items:flex-end;justify-content:space-between;gap:20px;flex-wrap:wrap;
  margin-bottom:32px;
}

/* Section 1: Luminous Exhibition Hero */
.hero{
  position:relative;padding:108px 0 96px;border-bottom:1px solid var(--line);overflow:hidden;
}
.hero::before{
  content:"";position:absolute;inset:-40% -15% auto -15%;height:560px;pointer-events:none;z-index:0;
  background:
    radial-gradient(ellipse 52% 48% at 76% 32%, rgba(56,189,248,.22), transparent 68%),
    radial-gradient(ellipse 46% 44% at 24% 62%, rgba(192,132,252,.18), transparent 70%),
    radial-gradient(ellipse 36% 36% at 54% 45%, rgba(244,114,182,.12), transparent 72%);
  filter:blur(26px);
  animation:heroGlow 14s ease-in-out infinite alternate;
}
.hero::after{
  content:"";position:absolute;inset:0;pointer-events:none;z-index:0;
  background-image:
    linear-gradient(to right, var(--line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--line) 1px, transparent 1px);
  background-size:80px 80px;
  opacity:.35;
  -webkit-mask-image:radial-gradient(ellipse 75% 75% at 72% 38%, #000 10%, transparent 80%);
  mask-image:radial-gradient(ellipse 75% 75% at 72% 38%, #000 10%, transparent 80%);
}
:root[data-theme="light"] .hero::before{
  background:
    radial-gradient(ellipse 52% 48% at 76% 32%, rgba(2,132,199,.14), transparent 68%),
    radial-gradient(ellipse 46% 44% at 24% 62%, rgba(124,58,237,.11), transparent 70%),
    radial-gradient(ellipse 36% 36% at 54% 45%, rgba(219,39,119,.08), transparent 72%);
}
@keyframes heroGlow{
  0%{transform:translate3d(0,0,0) scale(1);}
  100%{transform:translate3d(-2%,3%,0) scale(1.06);}
}
.hero > *{position:relative;z-index:1;}
.hero-h1{
  margin:0 0 22px;max-width:860px;
  font-size:clamp(2.3rem,5vw,4.1rem);line-height:1.12;
  letter-spacing:-0.03em;font-weight:700;word-break:auto-phrase;
  background:linear-gradient(135deg, var(--text) 38%, var(--accent) 78%, #c084fc 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
:root[data-theme="light"] .hero-h1{
  background:linear-gradient(135deg, #11131a 42%, #0284c7 82%, #7c3aed 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
.hero-lead{
  margin:0 0 34px;max-width:680px;color:var(--muted);
  font-size:1.02rem;line-height:1.8;text-wrap:balance;
}
.hero-actions{display:flex;flex-wrap:wrap;gap:12px;}

/* Section 2: 2-Column 16:9 Works Grid */
.filter-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:28px;}
.f-tab{
  border:1px solid var(--line);background:transparent;color:var(--muted);
  padding:7px 14px;font-family:var(--mono);font-size:.73rem;letter-spacing:.06em;
  text-transform:uppercase;cursor:pointer;transition:.16s;
}
.f-tab:hover{border-color:var(--line-hi);color:var(--text);}
.f-tab.active{background:var(--text);color:var(--bg);border-color:var(--text);font-weight:700;}
.works-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px;}
@media(min-width:821px){
  .works-grid>.w-card:last-child:nth-child(odd){grid-column:1 / -1;display:grid;grid-template-columns:1.15fr 0.85fr;}
  .works-grid>.w-card:last-child:nth-child(odd) .w-media{border-bottom:none;border-right:1px solid var(--line);height:100%;}
  .works-grid>.w-card:last-child:nth-child(odd) .w-body{padding:28px 30px;justify-content:center;}
}
.w-card{
  position:relative;border:1px solid var(--line);background:var(--surface);cursor:pointer;
  display:flex;flex-direction:column;overflow:hidden;
  transition:border-color .28s ease,transform .28s cubic-bezier(.2,.7,.2,1),box-shadow .28s ease;
}
.w-card::after{
  content:"";position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s ease;z-index:3;
  background:radial-gradient(360px circle at var(--mx,50%) var(--my,50%), rgba(56,189,248,.13), rgba(192,132,252,.06) 42%, transparent 70%);
}
.w-card:hover::after{opacity:1;}
.w-card:hover{
  border-color:rgba(56,189,248,.48);
  transform:translateY(-4px);
  box-shadow:0 22px 48px rgba(0,0,0,.38);
}
:root[data-theme="light"] .w-card:hover{
  border-color:rgba(2,132,199,.45);
  box-shadow:0 18px 40px rgba(17,19,26,.11);
}
.w-media{
  position:relative;aspect-ratio:16 / 9;overflow:hidden;
  border-bottom:1px solid var(--line);background:#08090f;
}
.w-media img,.w-media .art-svg{
  width:100%;height:100%;object-fit:cover;display:block;
  transition:transform .55s cubic-bezier(.2,.7,.2,1);
}
.w-card:hover .w-media img,.w-card:hover .w-media .art-svg{transform:scale(1.045);}
.plate{
  position:relative;width:100%;height:100%;padding:20px 22px;display:flex;flex-direction:column;
  justify-content:space-between;background:#090b12;color:#f3f4f8;overflow:hidden;
}
.plate .art-svg{position:absolute;inset:0;width:100%;height:100%;z-index:0;}
.plate-top,.plate-title{position:relative;z-index:2;}
.plate-top{color:rgba(243,244,248,.78)!important;text-shadow:0 1px 10px rgba(0,0,0,.65);}
.plate-title{color:rgba(243,244,248,.92)!important;text-shadow:0 2px 14px rgba(0,0,0,.75);font-weight:600;}
.plate-top{
  display:flex;justify-content:space-between;align-items:center;
  font-family:var(--mono);font-size:.72rem;letter-spacing:.1em;color:var(--faint);
  text-transform:uppercase;
}
.plate-num{
  font-family:var(--mono);font-size:clamp(2.4rem,4vw,3.4rem);font-weight:700;
  line-height:1;letter-spacing:-0.04em;color:var(--text);opacity:0.22;
}
.plate-title{font-size:.94rem;color:var(--muted);font-weight:500;}
.w-badge{
  position:absolute;bottom:16px;right:18px;z-index:2;
  padding:3px 9px;background:var(--bg);border:1px solid var(--line-hi);
  color:var(--accent);font-family:var(--mono);font-size:.67rem;letter-spacing:.08em;text-transform:uppercase;
}
.w-body{padding:22px 22px 24px;display:flex;flex-direction:column;gap:10px;flex:1;}
.w-meta{
  display:flex;justify-content:space-between;align-items:center;gap:10px;
  font-family:var(--mono);font-size:.72rem;color:var(--faint);letter-spacing:.08em;text-transform:uppercase;
}
.w-title{margin:0;font-size:1.12rem;line-height:1.4;font-weight:700;}
.w-desc{margin:0;color:var(--muted);font-size:.89rem;line-height:1.68;flex:1;}
.w-tags{display:flex;flex-wrap:wrap;gap:6px;padding-top:6px;}
.tag{
  display:inline-block;padding:2px 8px;border:1px solid var(--line);
  color:var(--muted);font-family:var(--mono);font-size:.69rem;letter-spacing:.03em;
}

/* Section 3: About (Timeline + Static Core Skills) */
.about-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,0.9fr);gap:52px;align-items:start;}
.tl-list{border-top:1px solid var(--line);}
.tl-item{
  display:grid;grid-template-columns:96px minmax(0,1fr);gap:18px;
  padding:20px 0;border-bottom:1px solid var(--line);
}
.tl-year{font-family:var(--mono);font-size:.82rem;color:var(--accent);font-weight:700;}
.tl-tag{font-family:var(--mono);font-size:.68rem;color:var(--faint);letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px;display:block;}
.tl-title{font-weight:700;font-size:1rem;margin-bottom:4px;}
.tl-desc{color:var(--muted);font-size:.88rem;line-height:1.68;}
.skills-box{border-top:1px solid var(--line);}
.sk-group{padding:18px 0;border-bottom:1px solid var(--line);}
.sk-name{font-family:var(--mono);font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;color:var(--text);margin:0 0 10px;}
.sk-items{display:flex;flex-wrap:wrap;gap:7px;}

/* Section 4: Contact & Guestbook */
.contact-grid{display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr);gap:52px;align-items:start;}
.contact-card{border:1px solid var(--line);background:var(--surface);padding:26px;}
.email-row{
  display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  padding:12px 14px;border:1px solid var(--line);background:var(--bg);margin:18px 0;
}
.gb-form{display:grid;gap:10px;margin-bottom:22px;}
.gb-list{display:flex;flex-direction:column;gap:10px;}
.gb-item{padding:14px 16px;border:1px solid var(--line);background:var(--surface);}
.gb-head{display:flex;justify-content:space-between;gap:10px;font-family:var(--mono);font-size:.74rem;margin-bottom:6px;}
.gb-name{color:var(--accent);font-weight:700;}
.gb-time{color:var(--faint);}
.gb-msg{font-size:.9rem;color:var(--text);white-space:pre-wrap;overflow-wrap:anywhere;}
.gb-site{margin-top:6px;font-family:var(--mono);font-size:.74rem;color:var(--muted);}

/* Work Detail Modal */
.modal-mask{
  position:fixed;inset:0;z-index:80;background:rgba(7,8,12,0.84);
  -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
  display:none;align-items:center;justify-content:center;padding:20px;
}
.modal-mask.open{display:flex;}
.modal{
  background:var(--surface);border:1px solid var(--line-hi);
  width:min(860px,100%);max-height:90vh;overflow:auto;
}
.modal-bar{
  position:sticky;top:0;z-index:4;background:var(--surface);border-bottom:1px solid var(--line);
  padding:12px 20px;display:flex;justify-content:space-between;align-items:center;gap:12px;
}
.modal-body{padding:24px;}
.embed{position:relative;width:100%;padding-top:56.25%;border:1px solid var(--line);background:#000;margin-bottom:20px;}
.embed iframe,.embed video,.embed img{position:absolute;inset:0;width:100%;height:100%;border:0;object-fit:cover;}
.detail-text{margin:14px 0 18px;color:var(--muted);font-size:.93rem;line-height:1.78;white-space:pre-line;}

/* Secondary Pages (Blog / Playground / Admin) */
.prose{max-width:760px;font-size:1rem;line-height:1.8;}
.prose h1,.prose h2,.prose h3{line-height:1.3;margin:1.5em 0 .55em;scroll-margin-top:84px;}
.prose h2{font-size:1.4rem;padding-bottom:8px;border-bottom:1px solid var(--line);}
.prose p{margin:0 0 1em;}
.prose a{color:var(--accent);text-decoration:underline;text-underline-offset:3px;}
.prose ul{padding-left:20px;margin:0 0 1em;}
.prose blockquote{border-left:2px solid var(--accent);margin:1em 0;padding:8px 16px;background:var(--surface-2);color:var(--muted);}
.code-wrap{position:relative;margin:0 0 1.2em;}
.code-block{background:var(--surface-2);border:1px solid var(--line);padding:34px 16px 16px;overflow-x:auto;margin:0;font-family:var(--mono);font-size:.86rem;}
.code-lang{position:absolute;top:9px;left:12px;font-family:var(--mono);font-size:.68rem;color:var(--accent);text-transform:uppercase;}
.copy-btn{position:absolute;top:7px;right:7px;border:1px solid var(--line);background:var(--surface);color:var(--muted);font-family:var(--mono);font-size:.68rem;padding:3px 9px;cursor:pointer;}
.note-row{display:grid;grid-template-columns:130px minmax(0,1fr) auto;gap:18px;align-items:center;padding:20px 0;border-bottom:1px solid var(--line);}
.note-row:hover .note-title{color:var(--accent);}
.note-title{margin:0 0 4px;font-size:1.05rem;font-weight:700;}
.note-sum{margin:0;color:var(--muted);font-size:.88rem;}
.article-layout{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:36px;padding:48px 0;align-items:start;}
.toc{position:sticky;top:82px;border:1px solid var(--line);background:var(--surface);padding:16px;}
.toc-title{font-family:var(--mono);font-size:.73rem;letter-spacing:.1em;color:var(--accent);margin-bottom:10px;}
.toc ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:4px;}
.toc a{font-size:.83rem;color:var(--muted);}
.progress-bar{position:fixed;top:0;left:0;height:3px;width:0;background:var(--accent);z-index:90;}
.like-row{display:flex;align-items:center;gap:12px;margin:26px 0 18px;padding:14px 16px;border:1px solid var(--line);background:var(--surface);}
.like-btn{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border:1px solid var(--line-hi);background:var(--bg);color:var(--text);font-family:var(--mono);font-size:.8rem;cursor:pointer;}
.like-btn.liked{border-color:var(--accent);color:var(--accent);}
.prevnext{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:20px;}
.pn{border:1px solid var(--line);background:var(--surface);padding:14px;}
.pn .l{font-family:var(--mono);font-size:.7rem;color:var(--faint);}
.pn .t{font-weight:700;margin-top:4px;}

/* Admin Helpers */
.adm-tabs{display:flex;gap:8px;flex-wrap:wrap;padding:20px 0;border-bottom:1px solid var(--line);}
.adm-panel{padding:24px 0;border-bottom:1px solid var(--line);}
.adm-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.adm-item{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line);}
.edit-row{display:grid;gap:8px;padding:14px;border:1px solid var(--line);margin-bottom:10px;background:var(--surface);}
label.fl{display:block;font-family:var(--mono);font-size:.72rem;color:var(--muted);margin:10px 0 4px;text-transform:uppercase;}
textarea.code-ed{min-height:150px;font-family:var(--mono);font-size:.85rem;}

/* Live2D Dock (Rendered ONLY when enabled and model URL set) */
.l2d-dock{position:fixed;right:24px;bottom:24px;z-index:70;}

/* Footer & Toast */
.site-footer{
  border-top:1px solid var(--line);padding:26px 0;
  font-family:var(--mono);font-size:.75rem;color:var(--faint);
}
.footer-in{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;}
.toast{
  position:fixed;bottom:24px;right:24px;z-index:110;background:var(--surface);
  border:1px solid var(--accent);color:var(--text);padding:11px 16px;
  font-family:var(--mono);font-size:.78rem;opacity:0;transform:translateY(10px);
  pointer-events:none;transition:.2s;max-width:min(360px,calc(100vw - 32px));
}
.toast.show{opacity:1;transform:none;}
.toast.err{border-color:var(--danger);color:var(--danger);}
.empty{padding:28px;text-align:center;color:var(--muted);border:1px dashed var(--line);font-family:var(--mono);font-size:.84rem;}

/* Responsive */
@media(max-width:900px){
  .works-grid,.about-grid,.contact-grid,.article-layout{grid-template-columns:1fr;gap:24px;}
  .section{padding:60px 0;}
  .hero{padding:68px 0 60px;}
}
@media(max-width:680px){
  .wrap{width:calc(100% - 32px);}
  .site-header{height:auto;}
  .nav{width:calc(100% - 32px);flex-wrap:wrap;height:auto;padding:10px 0;gap:8px;}
  .brand{order:1;font-size:.88rem;}
  .nav-controls{order:2;margin-left:auto;}
  .nav-links{order:3;flex:0 0 100%;width:100%;border-top:1px solid var(--line);padding-top:8px;gap:18px;}
  .tl-item,.note-row,.adm-row,.prevnext{grid-template-columns:1fr;gap:6px;}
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

// ---------- Global Bilingual Dictionary, Theme Toggle, & Clipboard ----------
const GLOBAL_JS = String.raw`(function(){
  var DICT={
    ja:{
      nav_works:'Works',nav_about:'About',nav_contact:'Contact',
      hero_kicker:'DIGITAL MEDIA PORTFOLIO',
      hero_h1:'視覚表現と知覚計算の設計。',
      hero_lead:'リアルタイム 3D グラフィックス、プロシージャル映像、そして AIGC 制作パイプラインを通じたデジタルメディア研究と作品アーカイブ。',
      cta_works:'作品を見る ↓',cta_pdf:'Portfolio PDF ↗',
      w_kicker:'SELECTED WORKS',w_title:'制作実績',w_lead:'映像表現、空間 3D、生成 AI ワークフロー、対話型システムの 5 つの制作・研究プロジェクト。',
      cat_all:'ALL',cat_video:'VIDEO',cat_3d:'3D・WEBGL',cat_aigc:'AIGC',cat_interactive:'INTERACTIVE',
      badge_wip:'開発中',close:'閉じる',view_demo:'デモ / 映像を開く ↗',view_repo:'リポジトリ ↗',
      ab_kicker:'ABOUT & BACKGROUND',ab_title:'経歴・研究スキル',
      ab_tl_title:'タイムライン',ab_sk_title:'コア技術領域',
      ct_kicker:'CONTACT & GUESTBOOK',ct_title:'連絡先・芳名録',
      ct_lead:'研究計画・制作に関するお問い合わせは下記メールアドレスまでご連絡ください。',
      ct_copy:'メールをコピー',ct_copied:'メールアドレスをコピーしました',
      gb_title:'芳名録',gb_nick_ph:'お名前 / ご所属 *',gb_msg_ph:'メッセージ（2〜500 文字）*',gb_web_ph:'Web サイト / GitHub（任意）',
      gb_submit:'送信する →',gb_sending:'送信中…',gb_empty:'まだメッセージはありません。',
      toast_lang:'日本語表示に切り替えました',toast_theme_dark:'ダークテーマに切り替えました',toast_theme_light:'ライトテーマに切り替えました',
      toast_gb_ok:'メッセージを投稿しました',toast_gb_len:'お名前は 2〜24 文字、本文は 2〜500 文字で入力してください',
      toast_liked:'いいね済みです',toast_like_ok:'いいねを記録しました',
      copy_code:'COPY',copied_code:'COPIED',toc_title:'目次',notes_like:'いいね',
      footer_sub:'Digital Media Portfolio'
    },
    zh:{
      nav_works:'Works',nav_about:'About',nav_contact:'Contact',
      hero_kicker:'DIGITAL MEDIA PORTFOLIO',
      hero_h1:'视觉叙事与空间计算的实践。',
      hero_lead:'聚焦实时 3D 图形、程序化代码影像与 AIGC 多模态管线的数字媒体研究与个人作品档案。',
      cta_works:'浏览作品 ↓',cta_pdf:'Portfolio PDF ↗',
      w_kicker:'SELECTED WORKS',w_title:'精选作品',w_lead:'涵盖程序化代码短片、实时 3D 空间、AIGC 制作管线与交互式角色实验的 5 个代表项目。',
      cat_all:'ALL',cat_video:'VIDEO',cat_3d:'3D・WEBGL',cat_aigc:'AIGC',cat_interactive:'INTERACTIVE',
      badge_wip:'持续开发中',close:'关闭',view_demo:'查看演示 / 视频 ↗',view_repo:'源码仓库 ↗',
      ab_kicker:'ABOUT & BACKGROUND',ab_title:'个人履历与核心能力',
      ab_tl_title:'学术与项目时间轴',ab_sk_title:'核心技能结构',
      ct_kicker:'CONTACT & GUESTBOOK',ct_title:'联系与留言',
      ct_lead:'如需研究合作、索取完整作品集资料或交流讨论，欢迎通过下方邮箱联系。',
      ct_copy:'一键复制邮箱',ct_copied:'已复制联系邮箱',
      gb_title:'访客留言板',gb_nick_ph:'昵称 / 所属机构 *',gb_msg_ph:'留言内容（2–500 字）*',gb_web_ph:'个人主页 / GitHub（选填）',
      gb_submit:'提交留言 →',gb_sending:'提交中…',gb_empty:'暂无访客留言。',
      toast_lang:'已切换为简体中文',toast_theme_dark:'已切换为深炭黑主题',toast_theme_light:'已切换为纸感亮色主题',
      toast_gb_ok:'留言已发布',toast_gb_len:'昵称需 2–24 字，正文需 2–500 字',
      toast_liked:'已经点赞过了',toast_like_ok:'已记录点赞',
      copy_code:'复制',copied_code:'已复制',toc_title:'目录',notes_like:'点赞',
      footer_sub:'数字媒体作品集'
    }
  };

  function getLang(){return document.documentElement.getAttribute('data-lang')==='zh'?'zh':'ja';}
  function getTheme(){return document.documentElement.getAttribute('data-theme')==='light'?'light':'dark';}
  window.__t=function(k){var l=getLang();return (DICT[l]&&DICT[l][k])||(DICT.ja[k])||k;};

  function applyI18n(){
    var l=getLang();
    document.documentElement.lang=l==='zh'?'zh-CN':'ja';
    document.querySelectorAll('[data-i18n]').forEach(function(el){
      el.textContent=window.__t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function(el){
      el.setAttribute('placeholder',window.__t(el.getAttribute('data-i18n-ph')));
    });
    document.querySelectorAll('[data-bi-ja]').forEach(function(el){
      el.textContent=el.getAttribute(l==='zh'?'data-bi-zh':'data-bi-ja')||'';
    });
    var jaB=document.getElementById('langJa'),zhB=document.getElementById('langZh');
    if(jaB)jaB.classList.toggle('on',l==='ja');
    if(zhB)zhB.classList.toggle('on',l==='zh');
    var thB=document.getElementById('themeToggle');
    if(thB)thB.textContent=getTheme()==='light'?'☀ Light':'◐ Dark';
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
    if(m)m.setAttribute('content',theme==='light'?'#F6F5F1':'#0B0C10');
    applyI18n();
    if(!silent)window.__toast(window.__t(theme==='light'?'toast_theme_light':'toast_theme_dark'));
  };

  window.__toast=function(msg,isErr){
    var el=document.getElementById('toast');
    if(!el)return;
    el.textContent=String(msg||'');
    el.classList.toggle('err',Boolean(isErr));
    el.classList.add('show');
    clearTimeout(window.__tt);
    window.__tt=setTimeout(function(){el.classList.remove('show');},2200);
  };

  window.__copyText=function(text,okMsg){
    var s=String(text||'');
    if(!s)return;
    var done=function(){window.__toast(okMsg||window.__t('copied_code'));};
    var fallback=function(){
      try{
        var ta=document.createElement('textarea');
        ta.value=s;ta.style.position='fixed';ta.style.opacity='0';
        document.body.appendChild(ta);ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      }catch(e){window.__toast('Copy failed',true);}
    };
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(s).then(done).catch(fallback);
    }else{fallback();}
  };

  var jaBtn=document.getElementById('langJa'),zhBtn=document.getElementById('langZh');
  if(jaBtn)jaBtn.addEventListener('click',function(){window.__setLang('ja');});
  if(zhBtn)zhBtn.addEventListener('click',function(){window.__setLang('zh');});
  var thBtn=document.getElementById('themeToggle');
  if(thBtn)thBtn.addEventListener('click',function(){window.__applyTheme(getTheme()==='dark'?'light':'dark');});

  var copyEmailBtn=document.getElementById('copyEmailBtn');
  if(copyEmailBtn){
    copyEmailBtn.addEventListener('click',function(){
      var em=copyEmailBtn.getAttribute('data-email')||'contact@elysia1111.cv';
      window.__copyText(em,window.__t('ct_copied')+': '+em);
    });
  }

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

  var rp=document.getElementById('readProgress');
  if(rp){
    var upd=function(){
      var h=document.documentElement.scrollHeight-window.innerHeight;
      rp.style.width=(h>0?Math.min(100,Math.max(0,window.scrollY/h*100)):0)+'%';
    };
    window.addEventListener('scroll',upd,{passive:true});upd();
  }

  applyI18n();
})();`;

// ---------- Works Grid & Detail Modal (Pure Numbered Typographic Fallback, Zero SVG Scribbles) ----------
const WORKS_JS = String.raw`(function(){
  var dataEl=document.getElementById('worksData');
  var gridEl=document.getElementById('worksGrid');
  var modal=document.getElementById('projModal');
  if(!dataEl||!gridEl)return;
  var WORKS=[];
  try{WORKS=JSON.parse(dataEl.textContent||'[]');}catch(e){}
  var activeCat='all';

  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function bvid(s){var m=String(s||'').match(/BV([0-9A-Za-z]{10})/);return m?'BV'+m[1]:'';}
  function isVid(s){return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(String(s||'').trim());}
  function catLabel(c){
    if(c==='video')return 'VIDEO';
    if(c==='3d')return '3D・WEBGL';
    if(c==='aigc')return 'AIGC';
    return 'INTERACTIVE';
  }
  function artSvg(idx,cat){
    var n=String(idx||'01');
    if(n==='01'||cat==='video'){
      var slips='';
      for(var i=0;i<11;i++){
        var x=42+i*50,h=170+((i*37)%95),y=48+((i*23)%44);
        var st=i%3===0?'#38bdf8':(i%4===0?'#f59e0b':'rgba(255,255,255,0.24)');
        slips+='<rect x="'+x+'" y="'+y+'" width="22" height="'+h+'" fill="rgba(56,189,248,0.05)" stroke="'+st+'" stroke-width="1"/>';
        slips+='<line x1="'+(x+11)+'" y1="'+(y+14)+'" x2="'+(x+11)+'" y2="'+(y+h-14)+'" stroke="'+st+'" stroke-width="1" stroke-dasharray="5 7" opacity="0.75"/>';
      }
      return '<svg class="art-svg" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="a01" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#060b14"/><stop offset="60%" stop-color="#0a1624"/><stop offset="100%" stop-color="#140f1d"/></linearGradient><radialGradient id="g01" cx="72%" cy="35%" r="55%"><stop offset="0%" stop-color="rgba(56,189,248,0.34)"/><stop offset="100%" stop-color="transparent"/></radialGradient></defs><rect width="640" height="360" fill="url(#a01)"/><rect width="640" height="360" fill="url(#g01)"/><line x1="0" y1="138" x2="640" y2="138" stroke="#38bdf8" stroke-opacity="0.45"/><line x1="0" y1="242" x2="640" y2="242" stroke="#f59e0b" stroke-opacity="0.35"/>'+slips+'</svg>';
    }
    if(n==='02'||cat==='3d'){
      var rings='',stars='';
      for(var r=36;r<=180;r+=36) rings+='<circle cx="340" cy="180" r="'+r+'" fill="none" stroke="rgba(56,189,248,0.28)" stroke-width="1" stroke-dasharray="'+(r%72===0?'4 6':'none')+'"/>';
      for(var s=0;s<48;s++){
        var ang=s*0.48,rad=20+s*3.4,cx=340+Math.cos(ang)*rad*1.35,cy=180+Math.sin(ang)*rad*0.78;
        var col=s%5===0?'#f472b6':(s%2===0?'#38bdf8':'#e2e8f0');
        stars+='<circle cx="'+cx.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="'+(s%4===0?2.6:1.4)+'" fill="'+col+'" opacity="0.9"/>';
      }
      return '<svg class="art-svg" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="g02" cx="54%" cy="50%" r="60%"><stop offset="0%" stop-color="rgba(56,189,248,0.36)"/><stop offset="48%" stop-color="rgba(167,139,250,0.2)"/><stop offset="100%" stop-color="#070812"/></radialGradient></defs><rect width="640" height="360" fill="#070812"/><rect width="640" height="360" fill="url(#g02)"/>'+rings+'<line x1="90" y1="180" x2="590" y2="180" stroke="rgba(255,255,255,0.14)"/><line x1="340" y1="30" x2="340" y2="330" stroke="rgba(255,255,255,0.14)"/>'+stars+'</svg>';
    }
    if(n==='03'){
      return '<svg class="art-svg" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="a03" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#140c0f"/><stop offset="55%" stop-color="#161421"/><stop offset="100%" stop-color="#0a161b"/></linearGradient><radialGradient id="g03" cx="68%" cy="32%" r="48%"><stop offset="0%" stop-color="rgba(245,158,11,0.34)"/><stop offset="55%" stop-color="rgba(244,63,94,0.16)"/><stop offset="100%" stop-color="transparent"/></radialGradient></defs><rect width="640" height="360" fill="url(#a03)"/><rect width="640" height="360" fill="url(#g03)"/><circle cx="435" cy="116" r="46" fill="none" stroke="rgba(245,158,11,0.55)" stroke-width="1.2"/><circle cx="435" cy="116" r="24" fill="rgba(244,63,94,0.22)" stroke="rgba(245,158,11,0.4)"/><path d="M0 270 Q 120 175 240 230 T 480 205 T 640 245 L640 360 L0 360 Z" fill="rgba(45,212,191,0.14)" stroke="rgba(45,212,191,0.5)" stroke-width="1.2"/><path d="M0 305 Q 160 225 320 270 T 640 260 L640 360 L0 360 Z" fill="rgba(245,158,11,0.12)" stroke="rgba(245,158,11,0.45)" stroke-width="1.2"/></svg>';
    }
    if(n==='04'||cat==='aigc'){
      return '<svg class="art-svg" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="a04" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0e0a1a"/><stop offset="100%" stop-color="#170f26"/></linearGradient><radialGradient id="g04" cx="50%" cy="46%" r="55%"><stop offset="0%" stop-color="rgba(244,114,182,0.28)"/><stop offset="55%" stop-color="rgba(167,139,250,0.18)"/><stop offset="100%" stop-color="transparent"/></radialGradient></defs><rect width="640" height="360" fill="url(#a04)"/><rect width="640" height="360" fill="url(#g04)"/><g stroke="rgba(255,255,255,0.18)" fill="rgba(255,255,255,0.03)"><rect x="64" y="66" width="146" height="226"/><rect x="247" y="66" width="146" height="226" stroke="#38bdf8" stroke-opacity="0.7"/><rect x="430" y="66" width="146" height="226"/></g><g stroke="#f472b6" stroke-width="1.4" fill="none" opacity="0.88"><circle cx="137" cy="134" r="20"/><path d="M114 246 L137 162 L160 246"/><circle cx="320" cy="134" r="20" stroke="#38bdf8"/><path d="M303 246 L320 162 L337 246" stroke="#38bdf8"/><circle cx="503" cy="134" r="20" stroke="#a78bfa"/><path d="M480 246 L503 162 L526 246" stroke="#a78bfa"/></g><line x1="64" y1="134" x2="576" y2="134" stroke="rgba(56,189,248,0.4)" stroke-dasharray="4 5"/><line x1="64" y1="246" x2="576" y2="246" stroke="rgba(244,114,182,0.4)" stroke-dasharray="4 5"/></svg>';
    }
    return '<svg class="art-svg" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="a05" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#070c17"/><stop offset="55%" stop-color="#111026"/><stop offset="100%" stop-color="#180c1f"/></linearGradient><radialGradient id="g05" cx="46%" cy="50%" r="55%"><stop offset="0%" stop-color="rgba(56,189,248,0.34)"/><stop offset="52%" stop-color="rgba(244,114,182,0.22)"/><stop offset="100%" stop-color="transparent"/></radialGradient></defs><rect width="640" height="360" fill="url(#a05)"/><rect width="640" height="360" fill="url(#g05)"/><g fill="rgba(56,189,248,0.08)" stroke="#38bdf8" stroke-width="1.2"><polygon points="320,96 470,152 320,208 170,152" opacity="0.9"/><polygon points="320,136 470,192 320,248 170,192" stroke="#a78bfa" fill="rgba(167,139,250,0.09)"/><polygon points="320,176 470,232 320,288 170,232" stroke="#f472b6" fill="rgba(244,114,182,0.09)"/></g><circle cx="320" cy="152" r="10" fill="#38bdf8" opacity="0.9"/><circle cx="320" cy="152" r="28" fill="none" stroke="rgba(56,189,248,0.55)" stroke-dasharray="3 5"/></svg>';
  }
  function plateHtml(idx,cat,title){
    return '<div class="plate">'+artSvg(idx,cat)+'<div class="plate-top"><span>'+esc(idx)+'</span><span>'+catLabel(cat)+'</span></div><div class="plate-title">'+esc(title)+'</div></div>';
  }

  function renderWorks(){
    var lang=document.documentElement.getAttribute('data-lang')==='zh'?'zh':'ja';
    var items=WORKS.filter(function(w){return activeCat==='all'||w.category===activeCat;});
    if(!items.length){
      gridEl.innerHTML='<div class="empty">No matching projects.</div>';
      return;
    }
    gridEl.innerHTML=items.map(function(w,i){
      var idx=w.index_str||String(i+1).padStart(2,'0');
      var ttl=lang==='zh'?(w.title_zh||w.title):w.title;
      var dsc=lang==='zh'?(w.description_zh||w.description):w.description;
      var cLbl=catLabel(w.category);
      var media=w.cover_url
        ?'<img src="'+esc(w.cover_url)+'" alt="'+esc(ttl)+'" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\';"/><div class="plate" style="display:none;"><div class="plate-top"><span>'+esc(idx)+'</span><span>'+cLbl+'</span></div><div class="plate-num">'+esc(idx)+'</div><div class="plate-title">'+esc(ttl)+'</div></div>'
        :plateHtml(idx,w.category,ttl);
      var badge=w.status_badge?'<span class="w-badge">'+esc(w.status_badge==='WIP'?window.__t('badge_wip'):w.status_badge)+'</span>':'';
      var tags=String(w.tech_stack||'').split(',').map(function(t){return t.trim();}).filter(Boolean).slice(0,3).map(function(t){return '<span class="tag">'+esc(t)+'</span>';}).join('');
      return '<article class="w-card" data-open-work="'+esc(w.id)+'">'
        +'<div class="w-media">'+media+badge+'</div>'
        +'<div class="w-body"><div class="w-meta"><span>'+esc(idx)+'</span><span>'+cLbl+'</span></div>'
        +'<h3 class="w-title">'+esc(ttl)+'</h3>'
        +'<p class="w-desc">'+esc(dsc)+'</p>'
        +(tags?'<div class="w-tags">'+tags+'</div>':'')
        +'</div></article>';
    }).join('');
  }
  gridEl.addEventListener('pointermove',function(e){
    var card=e.target.closest('.w-card');
    if(!card)return;
    var r=card.getBoundingClientRect();
    card.style.setProperty('--mx',(e.clientX-r.left)+'px');
    card.style.setProperty('--my',(e.clientY-r.top)+'px');
  });

  function closeModal(){
    if(!modal)return;
    modal.classList.remove('open');
    var mediaEl=document.getElementById('mdMedia');
    if(mediaEl)mediaEl.innerHTML='';
  }

  function openModal(id){
    var w=WORKS.filter(function(x){return String(x.id)===String(id);})[0];
    if(!w||!modal)return;
    var lang=document.documentElement.getAttribute('data-lang')==='zh'?'zh':'ja';
    var ttl=lang==='zh'?(w.title_zh||w.title):w.title;
    var dtl=lang==='zh'?(w.detail_zh||w.description_zh||w.description):(w.detail_ja||w.description);
    var idx=w.index_str||'01';
    var bv=bvid(w.demo_url);
    var mediaHtml='';
    if(bv){
      mediaHtml='<div class="embed"><iframe src="https://player.bilibili.com/player.html?bvid='+bv+'&autoplay=0&high_quality=1&danmaku=0" scrolling="no" frameborder="0" allowfullscreen="true"></iframe></div>';
    }else if(isVid(w.demo_url)){
      mediaHtml='<div class="embed"><video controls playsinline preload="metadata" src="'+esc(w.demo_url)+'"></video></div>';
    }else if(w.cover_url){
      mediaHtml='<div class="embed"><img src="'+esc(w.cover_url)+'" alt="'+esc(ttl)+'"/></div>';
    }else{
      mediaHtml='<div style="aspect-ratio:16/9;border:1px solid var(--line);margin-bottom:20px;">'+plateHtml(idx,w.category,ttl)+'</div>';
    }

    var tags=String(w.tech_stack||'').split(',').map(function(t){return t.trim();}).filter(Boolean).map(function(t){return '<span class="tag">'+esc(t)+'</span>';}).join('');
    var links=[];
    if(bv)links.push('<a class="btn-min primary sm" href="https://www.bilibili.com/video/'+bv+'" target="_blank" rel="noopener">'+window.__t('view_demo')+'</a>');
    else if(w.demo_url)links.push('<a class="btn-min primary sm" href="'+esc(w.demo_url)+'"'+(w.demo_url.charAt(0)==='/'?'':' target="_blank" rel="noopener"')+'>'+window.__t('view_demo')+'</a>');
    if(w.repo_url)links.push('<a class="btn-min sm" href="'+esc(w.repo_url)+'" target="_blank" rel="noopener">'+window.__t('view_repo')+'</a>');

    document.getElementById('mdBarTitle').textContent=idx+' // '+catLabel(w.category);
    document.getElementById('mdMedia').innerHTML=mediaHtml;
    document.getElementById('mdTitle').textContent=ttl;
    document.getElementById('mdDetail').textContent=dtl;
    document.getElementById('mdTags').innerHTML=tags;
    document.getElementById('mdLinks').innerHTML=links.join('');
    modal.classList.add('open');
  }

  document.querySelectorAll('[data-cat]').forEach(function(btn){
    btn.addEventListener('click',function(){
      activeCat=btn.getAttribute('data-cat')||'all';
      document.querySelectorAll('[data-cat]').forEach(function(x){x.classList.remove('active');});
      btn.classList.add('active');
      renderWorks();
    });
  });
  gridEl.addEventListener('click',function(e){
    var card=e.target.closest('[data-open-work]');
    if(card)openModal(card.getAttribute('data-open-work'));
  });
  if(modal){
    modal.addEventListener('click',function(e){if(e.target===modal||e.target.closest('[data-close-modal]'))closeModal();});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal.classList.contains('open'))closeModal();});
  }
  window.addEventListener('langchange',renderWorks);
  renderWorks();
})();`;

// ---------- Live D1 Guestbook Form ----------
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

// ---------- Secondary Page Playground JS (Retained only on /playground) ----------
const PLAYGROUND_JS = String.raw`(function(){
  var cv=document.getElementById('pgCanvas');
  if(!cv)return;
  var ctx=cv.getContext('2d');
  if(!ctx)return;
  var W=0,H=0,DPR=1,mode='fluid',speed=1,rotX=0.45,rotY=0.35,dragging=false,lx=0,ly=0,pts=[];
  function seed(){
    pts=[];
    for(var i=0;i<160;i++){
      var a=i/160*18.85,r=0.25+(i%25)/25*0.7;
      pts.push({x:Math.random()*W,y:Math.random()*H,ax:Math.cos(a)*r,ay:(Math.random()-0.5)*0.8,az:Math.sin(a)*r,ph:Math.random()*6.28});
    }
  }
  function resize(){
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=Math.max(240,cv.clientWidth);H=Math.max(220,cv.clientHeight);
    cv.width=Math.floor(W*DPR);cv.height=Math.floor(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    if(!pts.length)seed();
  }
  resize();window.addEventListener('resize',resize);
  cv.addEventListener('pointerdown',function(e){dragging=true;lx=e.clientX;ly=e.clientY;});
  window.addEventListener('pointerup',function(){dragging=false;});
  window.addEventListener('pointermove',function(e){if(dragging){rotY+=(e.clientX-lx)*0.008;rotX+=(e.clientY-ly)*0.008;lx=e.clientX;ly=e.clientY;}});
  document.querySelectorAll('[data-lab-mode]').forEach(function(b){
    b.addEventListener('click',function(){
      mode=b.getAttribute('data-lab-mode')||'fluid';
      document.querySelectorAll('[data-lab-mode]').forEach(function(x){x.classList.toggle('active',x===b);});
      ctx.clearRect(0,0,W,H);
    });
  });
  var t=0;
  function loop(){
    requestAnimationFrame(loop);
    if(document.hidden)return;
    t+=0.014*speed;
    if(mode==='fluid'){
      ctx.fillStyle='rgba(8,9,13,0.16)';ctx.fillRect(0,0,W,H);
      for(var i=0;i<pts.length;i++){
        var p=pts[i],ang=Math.sin(p.x*0.008+t)*2+Math.cos(p.y*0.008-t)*2;
        var nx=p.x+Math.cos(ang)*1.8,ny=p.y+Math.sin(ang)*1.8;
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(nx,ny);
        ctx.strokeStyle='rgba(122,184,232,0.6)';ctx.lineWidth=1;ctx.stroke();
        p.x=nx;p.y=ny;if(p.x<0||p.x>W||p.y<0||p.y>H){p.x=Math.random()*W;p.y=Math.random()*H;}
      }
    }else{
      ctx.fillStyle='#08090D';ctx.fillRect(0,0,W,H);
      if(!dragging)rotY+=0.004;
      var cy=Math.cos(rotY),sy=Math.sin(rotY),cx=Math.cos(rotX),sx=Math.sin(rotX),R=Math.min(W,H)*0.34;
      for(var i=0;i<pts.length;i++){
        var p=pts[i],x=p.ax,y=p.ay+Math.sin(t+p.ph)*0.12,z=p.az;
        var x1=x*cy-z*sy,z1=x*sy+z*cy,y1=y*cx-z1*sx,z2=y*sx+z1*cx,pr=3/(3-z2);
        ctx.beginPath();ctx.arc(W/2+x1*pr*R,H/2+y1*pr*R,1.6*pr,0,6.28);
        ctx.fillStyle='rgba(122,184,232,0.75)';ctx.fill();
      }
    }
  }
  requestAnimationFrame(loop);
})();`;

// ---------- Shared Minimal Layout (Zero Backend Leaks, Zero /admin Link, Hidden Live2D Hook) ----------
function layout(title, settings, body, active = "", extra = {}) {
  const isHome = active === "home";
  const nav = [
    '<a href="' + (isHome ? "#works" : "/#works") + '" class="' + (active === "projects" ? "active" : "") + '" data-i18n="nav_works">Works</a>',
    '<a href="' + (isHome ? "#about" : "/#about") + '" class="' + (active === "about" ? "active" : "") + '" data-i18n="nav_about">About</a>',
    '<a href="' + (isHome ? "#contact" : "/#contact") + '" class="' + (active === "guestbook" ? "active" : "") + '" data-i18n="nav_contact">Contact</a>',
  ].join("");

  const l2dModel = safeUrl(settings.live2d_model_url);
  const l2dApi = safeUrl(settings.assistant_api_url);
  const l2dHook = (settings.live2d_enabled === "1" && l2dModel)
    ? '<div id="live2d-assistant-root" class="l2d-dock" data-model-url="' + escapeHtml(l2dModel) + '" data-api-url="' + escapeHtml(l2dApi) + '"></div>'
    : '<div id="live2d-assistant-root" hidden></div>';

  return String.raw`<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#0B0C10" />
<link rel="icon" href="/favicon.ico" type="image/svg+xml" />
<title>${escapeHtml(title)} · ${escapeHtml(settings.site_name)}</title>
<script>${THEME_INIT}</script>
<style>${STYLE}</style>
</head>
<body>
${extra.progress ? '<div class="progress-bar" id="readProgress"></div>' : ""}
<header class="site-header">
  <div class="nav">
    <a class="brand" href="/">${escapeHtml(settings.site_name)}</a>
    <nav class="nav-links" aria-label="Primary Navigation">${nav}</nav>
    <div class="nav-controls">
      <div class="seg" role="group" aria-label="Language Switch">
        <button type="button" class="seg-btn on" id="langJa">JP</button>
        <button type="button" class="seg-btn" id="langZh">中文</button>
      </div>
      <button type="button" class="ctrl-btn" id="themeToggle" aria-label="Toggle Theme">◐ Dark</button>
    </div>
  </div>
</header>
<main>${body}</main>
<footer class="site-footer">
  <div class="wrap footer-in">
    <span>© ${new Date().getFullYear()} ${escapeHtml(settings.site_name)}</span>
    <span data-i18n="footer_sub">Digital Media Portfolio</span>
  </div>
</footer>
${l2dHook}
<div class="toast" id="toast"></div>
<script>${GLOBAL_JS}</script>
${extra.extraScript || ""}
</body>
</html>`;
}

// ---------- Home Page (Minimal 4 Sections) ----------
function renderHome(settings, projects, messages) {
  const customHeadline = settings.headline && settings.headline !== DEFAULT_HEADLINE;
  const customBio = settings.bio && settings.bio !== DEFAULT_BIO;
  const pdfUrl = safeUrl(settings.portfolio_pdf_url);
  const emailDisplay = settings.email || "contact@elysia1111.cv";

  const sec1Hero = String.raw`<section class="hero" id="hero">
  <div class="wrap">
    <div class="sec-kicker" data-i18n="hero_kicker">DIGITAL MEDIA PORTFOLIO</div>
    ${customHeadline
    ? '<h1 class="hero-h1">' + escapeHtml(settings.headline) + "</h1>"
    : '<h1 class="hero-h1" data-i18n="hero_h1">視覚表現と知覚計算の設計。</h1>'}
    ${customBio
    ? '<p class="hero-lead">' + escapeHtml(settings.bio) + "</p>"
    : '<p class="hero-lead" data-i18n="hero_lead">リアルタイム 3D グラフィックス、プロシージャル映像、そして AIGC 制作パイプラインを通じたデジタルメディア研究と作品アーカイブ。</p>'}
    <div class="hero-actions">
      <a href="#works" class="btn-min primary" data-i18n="cta_works">作品を見る ↓</a>
      ${pdfUrl ? '<a href="' + escapeHtml(pdfUrl) + '" target="_blank" rel="noopener" class="btn-min" data-i18n="cta_pdf">Portfolio PDF ↗</a>' : ""}
    </div>
  </div>
</section>`;

  const sec2Works = String.raw`<section class="section" id="works">
  <div class="wrap">
    <div class="sec-head-row">
      <div>
        <div class="sec-kicker" data-i18n="w_kicker">SELECTED WORKS</div>
        <h2 class="sec-heading" data-i18n="w_title">制作実績</h2>
      </div>
      <p style="margin:0;max-width:480px;color:var(--muted);font-size:.9rem;" data-i18n="w_lead">映像表現、空間 3D、生成 AI ワークフロー、対話型システムの 5 つの制作・研究プロジェクト。</p>
    </div>
    <div class="filter-tabs" role="tablist">
      <button type="button" class="f-tab active" data-cat="all" data-i18n="cat_all">ALL</button>
      <button type="button" class="f-tab" data-cat="video" data-i18n="cat_video">VIDEO</button>
      <button type="button" class="f-tab" data-cat="3d" data-i18n="cat_3d">3D・WEBGL</button>
      <button type="button" class="f-tab" data-cat="aigc" data-i18n="cat_aigc">AIGC</button>
      <button type="button" class="f-tab" data-cat="interactive" data-i18n="cat_interactive">INTERACTIVE</button>
    </div>
    <div class="works-grid" id="worksGrid"></div>
    <script type="application/json" id="worksData">${jsonSafe(projects)}</script>
  </div>
</section>
<div class="modal-mask" id="projModal">
  <div class="modal">
    <div class="modal-bar">
      <span class="mono" style="font-size:.76rem;color:var(--accent);" id="mdBarTitle">WORK</span>
      <button type="button" class="btn-min sm" data-close-modal="1" data-i18n="close">閉じる</button>
    </div>
    <div class="modal-body">
      <div id="mdMedia"></div>
      <h2 id="mdTitle" style="margin:0;font-size:1.45rem;"></h2>
      <div id="mdDetail" class="detail-text"></div>
      <div id="mdTags" class="w-tags" style="margin-bottom:18px;"></div>
      <div id="mdLinks" style="display:flex;gap:10px;flex-wrap:wrap;"></div>
    </div>
  </div>
</div>`;

  const tlHtml = (settings.timeline_items || DEFAULT_TIMELINE).map((it) =>
    '<div class="tl-item"><div class="tl-year">' + escapeHtml(it.date || "") + '</div><div>' +
    (it.tag ? '<span class="tl-tag">' + escapeHtml(it.tag) + "</span>" : "") +
    '<div class="tl-title" data-bi-ja="' + escapeHtml(it.title || "") + '" data-bi-zh="' + escapeHtml(it.title_zh || it.title || "") + '">' + escapeHtml(it.title || "") + "</div>" +
    '<div class="tl-desc" data-bi-ja="' + escapeHtml(it.desc || "") + '" data-bi-zh="' + escapeHtml(it.desc_zh || it.desc || "") + '">' + escapeHtml(it.desc || "") + "</div></div></div>"
  ).join("");

  const skHtml = (settings.skill_groups || DEFAULT_SKILLS).map((g) =>
    '<div class="sk-group"><h3 class="sk-name" data-bi-ja="' + escapeHtml(g.name || "") + '" data-bi-zh="' + escapeHtml(g.name_zh || g.name || "") + '">' + escapeHtml(g.name || "") + "</h3>" +
    '<div class="sk-items">' + (g.items || []).map((item) => '<span class="tag">' + escapeHtml(item) + "</span>").join("") + "</div></div>"
  ).join("");

  const sec3About = String.raw`<section class="section" id="about">
  <div class="wrap">
    <div class="sec-kicker" data-i18n="ab_kicker">ABOUT &amp; BACKGROUND</div>
    <h2 class="sec-heading" style="margin-bottom:32px;" data-i18n="ab_title">経歴・研究スキル</h2>
    <div class="about-grid">
      <div>
        <div class="mono" style="font-size:.74rem;color:var(--faint);margin-bottom:12px;text-transform:uppercase;" data-i18n="ab_tl_title">タイムライン</div>
        <div class="tl-list">${tlHtml}</div>
      </div>
      <div>
        <div class="mono" style="font-size:.74rem;color:var(--faint);margin-bottom:12px;text-transform:uppercase;" data-i18n="ab_sk_title">コア技術領域</div>
        <div class="skills-box">${skHtml}</div>
      </div>
    </div>
  </div>
</section>`;

  const socialLinks = [
    safeUrl(settings.github_url) ? '<a class="btn-min sm" href="' + escapeHtml(settings.github_url) + '" target="_blank" rel="noopener">GitHub ↗</a>' : "",
    safeUrl(settings.bilibili_url) ? '<a class="btn-min sm" href="' + escapeHtml(settings.bilibili_url) + '" target="_blank" rel="noopener">Bilibili ↗</a>' : "",
  ].filter(Boolean).join("");

  const gbItems = (messages || []).length
    ? messages.slice(0, 12).map((m) => {
      const site = safeUrl(m.website) ? '<div class="gb-site"><a href="' + escapeHtml(m.website) + '" target="_blank" rel="noopener">' + escapeHtml(m.website) + " ↗</a></div>" : "";
      return '<div class="gb-item"><div class="gb-head"><span class="gb-name">' + escapeHtml(m.nickname) + '</span><span class="gb-time">' + escapeHtml(String(m.created_at || "").replace("T", " ").slice(0, 16)) + '</span></div><div class="gb-msg">' + escapeHtml(m.message) + "</div>" + site + "</div>";
    }).join("")
    : '<div class="empty" data-i18n="gb_empty">まだメッセージはありません。</div>';

  const sec4Contact = String.raw`<section class="section" id="contact">
  <div class="wrap">
    <div class="sec-kicker" data-i18n="ct_kicker">CONTACT &amp; GUESTBOOK</div>
    <h2 class="sec-heading" style="margin-bottom:32px;" data-i18n="ct_title">連絡先・芳名録</h2>
    <div class="contact-grid">
      <div class="contact-card">
        <p style="margin:0;color:var(--muted);font-size:.92rem;" data-i18n="ct_lead">研究計画・制作に関するお問い合わせは下記メールアドレスまでご連絡ください。</p>
        <div class="email-row">
          <span class="mono" style="font-size:.86rem;font-weight:700;">${escapeHtml(emailDisplay)}</span>
          <button type="button" class="btn-min primary sm" id="copyEmailBtn" data-email="${escapeHtml(emailDisplay)}" data-i18n="ct_copy">メールをコピー</button>
        </div>
        ${socialLinks ? '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + socialLinks + "</div>" : ""}
      </div>
      <div>
        <div class="mono" style="font-size:.74rem;color:var(--faint);margin-bottom:12px;text-transform:uppercase;" data-i18n="gb_title">芳名録</div>
        <form class="gb-form" id="gbForm">
          <input class="input-min" id="gbNick" data-i18n-ph="gb_nick_ph" placeholder="お名前 / ご所属 *" maxlength="24" required />
          <textarea class="input-min" id="gbMsg" data-i18n-ph="gb_msg_ph" placeholder="メッセージ（2〜500 文字）*" maxlength="500" style="min-height:92px;resize:vertical;" required></textarea>
          <input class="input-min" id="gbWeb" data-i18n-ph="gb_web_ph" placeholder="Web サイト / GitHub（任意）" maxlength="120" />
          <div><button class="btn-min primary" type="submit" data-i18n="gb_submit">送信する →</button></div>
        </form>
        <div class="gb-list" id="gbList">${gbItems}</div>
      </div>
    </div>
  </div>
</section>`;

  return layout("Digital Media Portfolio", settings, sec1Hero + sec2Works + sec3About + sec4Contact, "home", {
    extraScript: "<script>" + WORKS_JS + "</script><script>" + GUESTBOOK_JS + "</script>",
  });
}

// ---------- Secondary Pages (Minimal Gallery Aesthetic, Zero Backend Leaks) ----------
function renderProjects(settings, projects) {
  const body = String.raw`<section class="section">
  <div class="wrap">
    <div class="sec-head-row">
      <div>
        <div class="sec-kicker" data-i18n="w_kicker">SELECTED WORKS</div>
        <h1 class="sec-heading" data-i18n="w_title">制作実績</h1>
      </div>
      <p style="margin:0;max-width:480px;color:var(--muted);font-size:.9rem;" data-i18n="w_lead">映像表現、空間 3D、生成 AI ワークフロー、対話型システムの 5 つの制作・研究プロジェクト。</p>
    </div>
    <div class="filter-tabs" role="tablist">
      <button type="button" class="f-tab active" data-cat="all" data-i18n="cat_all">ALL</button>
      <button type="button" class="f-tab" data-cat="video" data-i18n="cat_video">VIDEO</button>
      <button type="button" class="f-tab" data-cat="3d" data-i18n="cat_3d">3D・WEBGL</button>
      <button type="button" class="f-tab" data-cat="aigc" data-i18n="cat_aigc">AIGC</button>
      <button type="button" class="f-tab" data-cat="interactive" data-i18n="cat_interactive">INTERACTIVE</button>
    </div>
    <div class="works-grid" id="worksGrid"></div>
    <script type="application/json" id="worksData">${jsonSafe(projects)}</script>
  </div>
</section>
<div class="modal-mask" id="projModal">
  <div class="modal">
    <div class="modal-bar">
      <span class="mono" style="font-size:.76rem;color:var(--accent);" id="mdBarTitle">WORK</span>
      <button type="button" class="btn-min sm" data-close-modal="1" data-i18n="close">閉じる</button>
    </div>
    <div class="modal-body">
      <div id="mdMedia"></div>
      <h2 id="mdTitle" style="margin:0;font-size:1.45rem;"></h2>
      <div id="mdDetail" class="detail-text"></div>
      <div id="mdTags" class="w-tags" style="margin-bottom:18px;"></div>
      <div id="mdLinks" style="display:flex;gap:10px;flex-wrap:wrap;"></div>
    </div>
  </div>
</div>`;
  return layout("Works", settings, body, "projects", {
    extraScript: "<script>" + WORKS_JS + "</script>",
  });
}

function renderPlayground(settings) {
  const body = String.raw`<style>.lab-stage{position:relative;height:min(64vh,520px);background:#08090D;border:1px solid var(--line);margin-top:20px;}#pgCanvas{width:100%;height:100%;display:block;touch-action:none;cursor:grab;}.lab-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:16px 0;}</style>
<section class="section">
  <div class="wrap">
    <div class="sec-kicker">INTERACTIVE SKETCH</div>
    <h1 class="sec-heading">Visual Sandbox</h1>
    <div class="lab-stage"><canvas id="pgCanvas"></canvas></div>
    <div class="lab-bar">
      <button type="button" class="f-tab active" data-lab-mode="fluid">01 Fluid Field</button>
      <button type="button" class="f-tab" data-lab-mode="attractor">02 3D Orbit</button>
    </div>
  </div>
</section>`;
  return layout("Sandbox", settings, body, "playground", {
    extraScript: "<script>" + PLAYGROUND_JS + "</script>",
  });
}

function renderBlog(settings, posts) {
  const list = (posts || []).map((p) =>
    '<a class="note-row" href="/blog/' + encodeURIComponent(p.slug) + '">' +
    '<div class="mono" style="font-size:.76rem;color:var(--faint);">' + escapeHtml(String(p.created_at || "").slice(0, 10)) + "</div>" +
    '<div><h3 class="note-title">' + escapeHtml(p.title) + '</h3><p class="note-sum">' + escapeHtml(p.summary) + "</p></div>" +
    '<div class="mono" style="font-size:.74rem;color:var(--accent);">READ →</div></a>'
  ).join("") || '<div class="empty">No articles yet.</div>';
  const body = String.raw`<section class="section">
  <div class="wrap">
    <div class="sec-kicker">ARCHIVE</div>
    <h1 class="sec-heading" style="margin-bottom:28px;">Notes</h1>
    <div style="border-top:1px solid var(--line);">${list}</div>
  </div>
</section>`;
  return layout("Notes", settings, body, "blog");
}

function renderBlogDetail(settings, post, likeCount, prevPost, nextPost) {
  const rendered = renderMarkdown(post.content);
  const read = estimateReadTime(post.content);
  const pn = '<div class="prevnext">' +
    (prevPost ? '<a class="pn" href="/blog/' + encodeURIComponent(prevPost.slug) + '"><div class="l">← PREV</div><div class="t">' + escapeHtml(prevPost.title) + "</div></a>" : "<div></div>") +
    (nextPost ? '<a class="pn" href="/blog/' + encodeURIComponent(nextPost.slug) + '"><div class="l">NEXT →</div><div class="t">' + escapeHtml(nextPost.title) + "</div></a>" : "<div></div>") +
    "</div>";
  const body = String.raw`<section class="section">
  <div class="wrap">
    <a class="mono" style="font-size:.76rem;color:var(--muted);" href="/blog">← ALL NOTES</a>
    <div class="article-layout">
      <article class="prose">
        <div class="mono" style="font-size:.76rem;color:var(--faint);margin-bottom:10px;">${escapeHtml((post.created_at || "").slice(0, 10))} · ${read} MIN READ</div>
        <h1 style="margin:0 0 14px;font-size:clamp(1.7rem,3.4vw,2.4rem);line-height:1.22;">${escapeHtml(post.title)}</h1>
        ${post.summary ? '<p style="color:var(--muted);border-left:2px solid var(--accent);padding-left:14px;">' + escapeHtml(post.summary) + "</p>" : ""}
        <div id="postBody">${rendered.html}</div>
        <div class="like-row">
          <button class="like-btn" id="likeBtn" type="button" data-id="${post.id}">♥ <span data-i18n="notes_like">いいね</span> <b id="likeCount">${likeCount}</b></button>
        </div>
        ${pn}
      </article>
      ${tocHtml(rendered.toc)}
    </div>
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
  return layout(post.title, settings, body, "blog", { progress: true });
}

function renderAbout(settings) {
  const tlHtml = (settings.timeline_items || DEFAULT_TIMELINE).map((it) =>
    '<div class="tl-item"><div class="tl-year">' + escapeHtml(it.date || "") + '</div><div>' +
    (it.tag ? '<span class="tl-tag">' + escapeHtml(it.tag) + "</span>" : "") +
    '<div class="tl-title" data-bi-ja="' + escapeHtml(it.title || "") + '" data-bi-zh="' + escapeHtml(it.title_zh || it.title || "") + '">' + escapeHtml(it.title || "") + "</div>" +
    '<div class="tl-desc" data-bi-ja="' + escapeHtml(it.desc || "") + '" data-bi-zh="' + escapeHtml(it.desc_zh || it.desc || "") + '">' + escapeHtml(it.desc || "") + "</div></div></div>"
  ).join("");
  const skHtml = (settings.skill_groups || DEFAULT_SKILLS).map((g) =>
    '<div class="sk-group"><h3 class="sk-name" data-bi-ja="' + escapeHtml(g.name || "") + '" data-bi-zh="' + escapeHtml(g.name_zh || g.name || "") + '">' + escapeHtml(g.name || "") + "</h3>" +
    '<div class="sk-items">' + (g.items || []).map((item) => '<span class="tag">' + escapeHtml(item) + "</span>").join("") + "</div></div>"
  ).join("");
  const body = String.raw`<section class="section">
  <div class="wrap">
    <div class="sec-kicker" data-i18n="ab_kicker">ABOUT &amp; BACKGROUND</div>
    <h1 class="sec-heading" style="margin-bottom:28px;" data-i18n="ab_title">経歴・研究スキル</h1>
    <div class="about-grid">
      <div class="tl-list">${tlHtml}</div>
      <div class="skills-box">${skHtml}</div>
    </div>
  </div>
</section>`;
  return layout("About", settings, body, "about");
}

function renderGuestbook(settings, messages) {
  const gbItems = (messages || []).length
    ? messages.slice(0, 30).map((m) => {
      const site = safeUrl(m.website) ? '<div class="gb-site"><a href="' + escapeHtml(m.website) + '" target="_blank" rel="noopener">' + escapeHtml(m.website) + " ↗</a></div>" : "";
      return '<div class="gb-item"><div class="gb-head"><span class="gb-name">' + escapeHtml(m.nickname) + '</span><span class="gb-time">' + escapeHtml(String(m.created_at || "").replace("T", " ").slice(0, 16)) + '</span></div><div class="gb-msg">' + escapeHtml(m.message) + "</div>" + site + "</div>";
    }).join("")
    : '<div class="empty" data-i18n="gb_empty">まだメッセージはありません。</div>';
  const emailDisplay = settings.email || "contact@elysia1111.cv";
  const body = String.raw`<section class="section">
  <div class="wrap">
    <div class="sec-kicker" data-i18n="ct_kicker">CONTACT &amp; GUESTBOOK</div>
    <h1 class="sec-heading" style="margin-bottom:28px;" data-i18n="ct_title">連絡先・芳名録</h1>
    <div class="contact-grid">
      <div class="contact-card">
        <p style="margin:0;color:var(--muted);font-size:.92rem;" data-i18n="ct_lead">研究計画・制作に関するお問い合わせは下記メールアドレスまでご連絡ください。</p>
        <div class="email-row">
          <span class="mono" style="font-size:.86rem;font-weight:700;">${escapeHtml(emailDisplay)}</span>
          <button type="button" class="btn-min primary sm" id="copyEmailBtn" data-email="${escapeHtml(emailDisplay)}" data-i18n="ct_copy">メールをコピー</button>
        </div>
      </div>
      <div>
        <form class="gb-form" id="gbForm">
          <input class="input-min" id="gbNick" data-i18n-ph="gb_nick_ph" placeholder="お名前 / ご所属 *" maxlength="24" required />
          <textarea class="input-min" id="gbMsg" data-i18n-ph="gb_msg_ph" placeholder="メッセージ（2〜500 文字）*" maxlength="500" style="min-height:92px;resize:vertical;" required></textarea>
          <input class="input-min" id="gbWeb" data-i18n-ph="gb_web_ph" placeholder="Web サイト / GitHub（任意）" maxlength="120" />
          <div><button class="btn-min primary" type="submit" data-i18n="gb_submit">送信する →</button></div>
        </form>
        <div class="gb-list" id="gbList">${gbItems}</div>
      </div>
    </div>
  </div>
</section>`;
  return layout("Contact", settings, body, "guestbook", {
    extraScript: "<script>" + GUESTBOOK_JS + "</script>",
  });
}

// ---------- /admin CMS Console (Zero alert/confirm/prompt, Full Works & Live2D Settings) ----------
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
    <a class="brand" href="/">${escapeHtml(settings.site_name)} · ADMIN</a>
    <div class="nav-controls">
      <a class="ctrl-btn" href="/">← SITE</a>
      <div class="seg"><button type="button" class="seg-btn on" id="langJa">JP</button><button type="button" class="seg-btn" id="langZh">中文</button></div>
      <button type="button" class="ctrl-btn" id="themeToggle">◐ Dark</button>
      <button type="button" class="ctrl-btn hidden" id="logoutBtn" onclick="logout()">LOGOUT</button>
    </div>
  </div>
</header>
<main class="wrap">
  <div id="loginBox" style="max-width:440px;margin:70px auto;border:1px solid var(--line-hi);background:var(--surface);padding:28px;">
    <div class="sec-kicker">AUTHENTICATION</div>
    <h1 style="margin:0 0 14px;font-size:1.45rem;">ADMIN LOGIN</h1>
    <label class="fl">Password</label>
    <input class="input-min" id="pwdInput" type="password" placeholder="Enter ADMIN_PASSWORD" onkeydown="if(event.key==='Enter')login()" />
    <div style="margin-top:14px;"><button type="button" class="btn-min primary" onclick="login()">LOGIN →</button></div>
    <p id="loginMsg" class="mono" style="color:var(--danger);font-size:.8rem;margin:10px 0 0;"></p>
  </div>

  <div id="appBox" class="hidden">
    <div class="adm-tabs">
      <button type="button" class="btn-min primary sm" data-adm-tab="projects" onclick="showTab('projects')">WORKS / 作品槽位</button>
      <button type="button" class="btn-min sm" data-adm-tab="posts" onclick="showTab('posts')">POSTS / 記事</button>
      <button type="button" class="btn-min sm" data-adm-tab="guestbook" onclick="showTab('guestbook')">GUESTBOOK / 留言</button>
      <button type="button" class="btn-min sm" data-adm-tab="profile" onclick="showTab('profile')">TIMELINE &amp; SKILLS</button>
      <button type="button" class="btn-min sm" data-adm-tab="settings" onclick="showTab('settings')">SETTINGS &amp; LIVE2D</button>
    </div>

    <section id="tab-projects">
      <div class="adm-panel">
        <h3 id="projFormTitle" class="mono" style="margin-top:0;">NEW WORK</h3>
        <input type="hidden" id="projId" />
        <div class="adm-row">
          <div><label class="fl">Title (JA)</label><input class="input-min" id="projTitle" /></div>
          <div><label class="fl">Title (ZH)</label><input class="input-min" id="projTitleZh" /></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">Category</label><select class="input-min" id="projCat"><option value="video">VIDEO</option><option value="3d">3D・WEBGL</option><option value="aigc">AIGC</option><option value="interactive">INTERACTIVE</option></select></div>
          <div><label class="fl">Status</label><select class="input-min" id="projFeatured"><option value="1">Published (Public)</option><option value="0">Draft (Hidden)</option></select></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">Tech Stack (comma separated)</label><input class="input-min" id="projTech" /></div>
          <div><label class="fl">Status Badge (optional, e.g. WIP)</label><input class="input-min" id="projBadge" /></div>
        </div>
        <label class="fl">Summary (JA)</label><input class="input-min" id="projDesc" />
        <label class="fl">Summary (ZH)</label><input class="input-min" id="projDescZh" />
        <label class="fl">Case Detail (JA)</label><textarea class="input-min" id="projDetailJa" style="min-height:90px;"></textarea>
        <label class="fl">Case Detail (ZH)</label><textarea class="input-min" id="projDetailZh" style="min-height:90px;"></textarea>
        <label class="fl">Demo / Video URL (Bilibili BV, .mp4 URL, or Link)</label><input class="input-min" id="projDemo" placeholder="https://... or BV1..." />
        <div class="adm-row">
          <div><label class="fl">Cover Image URL (blank = numbered plate)</label><input class="input-min" id="projCover" /></div>
          <div><label class="fl">Repo URL</label><input class="input-min" id="projRepo" /></div>
        </div>
        <label class="fl">Sort Order</label><input class="input-min" id="projOrder" type="number" value="0" />
        <div style="display:flex;gap:8px;margin-top:14px;">
          <button type="button" class="btn-min primary sm" onclick="saveProject()">SAVE WORK</button>
          <button type="button" class="btn-min sm" onclick="resetProjForm()">RESET</button>
        </div>
      </div>
      <div class="adm-panel"><h3 class="mono" style="margin-top:0;">ALL WORKS</h3><div id="projList"></div></div>
    </section>

    <section id="tab-posts" class="hidden">
      <div class="adm-panel">
        <h3 id="postFormTitle" class="mono" style="margin-top:0;">NEW POST</h3>
        <input type="hidden" id="postId" />
        <div class="adm-row">
          <div><label class="fl">Title</label><input class="input-min" id="postTitle" /></div>
          <div><label class="fl">Slug (auto if blank)</label><input class="input-min" id="postSlug" /></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">Tags (comma separated)</label><input class="input-min" id="postTags" /></div>
          <div><label class="fl">Status</label><select class="input-min" id="postPub"><option value="1">Published</option><option value="0">Draft</option></select></div>
        </div>
        <label class="fl">Summary</label><input class="input-min" id="postSummary" />
        <label class="fl">Content (Markdown)</label><textarea class="input-min code-ed" id="postContent" oninput="renderPreview()"></textarea>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button type="button" class="btn-min primary sm" onclick="savePost()">SAVE POST</button>
          <button type="button" class="btn-min sm" onclick="resetPostForm()">RESET</button>
          <button type="button" class="btn-min sm" onclick="togglePreview()">PREVIEW</button>
        </div>
        <div id="previewBox" class="hidden" style="margin-top:14px;border:1px solid var(--line);padding:16px;background:var(--surface);">
          <div id="previewContent" class="prose"></div>
        </div>
      </div>
      <div class="adm-panel"><h3 class="mono" style="margin-top:0;">ALL POSTS</h3><div id="postList"></div></div>
    </section>

    <section id="tab-guestbook" class="hidden">
      <div class="adm-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 class="mono" style="margin:0;">GUESTBOOK MODERATION</h3>
          <button type="button" class="btn-min sm" onclick="loadGuestbook()">REFRESH</button>
        </div>
        <div id="gbAdminList"></div>
      </div>
    </section>

    <section id="tab-profile" class="hidden">
      <div class="adm-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h3 class="mono" style="margin:0;">TIMELINE &amp; CORE SKILLS</h3>
          <button type="button" class="btn-min sm" onclick="loadProfile()">RELOAD</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;"><span class="mono" style="font-size:.8rem;">TIMELINE ITEMS</span><button type="button" class="btn-min sm" onclick="addRow('tlWrap',rowTl)">+ ADD</button></div>
        <div id="tlWrap" style="margin-top:8px;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;"><span class="mono" style="font-size:.8rem;">SKILL GROUPS</span><button type="button" class="btn-min sm" onclick="addRow('skillWrap',rowSkill)">+ ADD</button></div>
        <div id="skillWrap" style="margin-top:8px;"></div>
        <div style="margin-top:16px;"><button type="button" class="btn-min primary" onclick="saveProfile()">SAVE TIMELINE &amp; SKILLS</button></div>
      </div>
    </section>

    <section id="tab-settings" class="hidden">
      <div class="adm-panel">
        <h3 class="mono" style="margin-top:0;">SITE SETTINGS &amp; LIVE2D ASSISTANT HOOK</h3>
        <div class="adm-row">
          <div><label class="fl">Site Name</label><input class="input-min" id="setSiteName" /></div>
          <div><label class="fl">Headline</label><input class="input-min" id="setHeadline" /></div>
        </div>
        <label class="fl">Hero Positioning Bio</label><textarea class="input-min" id="setBio" style="min-height:74px;"></textarea>
        <div class="adm-row">
          <div><label class="fl">Contact Email</label><input class="input-min" id="setEmail" /></div>
          <div><label class="fl">Portfolio PDF URL (Hero button hidden if blank)</label><input class="input-min" id="setPdfUrl" placeholder="https://..." /></div>
        </div>
        <div class="adm-row">
          <div><label class="fl">GitHub URL</label><input class="input-min" id="setGithub" /></div>
          <div><label class="fl">Bilibili URL</label><input class="input-min" id="setBili" /></div>
        </div>
        <div class="adm-row" style="margin-top:10px;padding-top:14px;border-top:1px solid var(--line);">
          <div><label class="fl">Live2D Assistant Enabled</label><select class="input-min" id="setL2dEn"><option value="0">Disabled (0 — Hidden on Site)</option><option value="1">Enabled (1)</option></select></div>
          <div><label class="fl">Live2D Model URL (.model3.json)</label><input class="input-min" id="setL2dModel" placeholder="https://..." /></div>
        </div>
        <label class="fl">Assistant API URL</label><input class="input-min" id="setL2dApi" placeholder="https://..." />
        <div style="margin-top:16px;"><button type="button" class="btn-min primary" onclick="saveSettings()">SAVE SETTINGS</button></div>
      </div>
    </section>
  </div>
</main>

<div class="modal-mask" id="adminConfirmModal">
  <div class="modal" style="max-width:420px;">
    <div class="modal-bar"><span class="mono" style="font-size:.76rem;">CONFIRM ACTION</span></div>
    <div class="modal-body">
      <p id="admConfirmText" style="margin:0 0 18px;"></p>
      <div style="display:flex;gap:10px;justify-content:flex-end;">
        <button type="button" class="btn-min sm" id="admConfirmNo">CANCEL</button>
        <button type="button" class="btn-min danger sm" id="admConfirmYes">DELETE</button>
      </div>
    </div>
  </div>
</div>

<div class="toast" id="toast"></div>
<script>${GLOBAL_JS}</script>
<script>
var postsCache=[],projectsCache=[],profile={skill_groups:[],timeline_items:[]};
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
  await Promise.all([loadProjects(),loadPosts(),loadGuestbook(),loadSettings(),loadProfile()]);
}
function showTab(n){
  ['projects','posts','guestbook','profile','settings'].forEach(function(t){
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

async function loadProjects(){
  var d=await apiReq('/api/projects?all=1');projectsCache=d.projects||[];
  document.getElementById('projList').innerHTML=projectsCache.map(function(p){
    return '<div class="adm-item"><div><strong>'+esc(p.title)+'</strong> <span class="tag">'+(p.featured?'PUBLIC':'DRAFT')+'</span> <span class="tag">'+esc((p.category||'').toUpperCase())+'</span><div class="mono" style="font-size:.74rem;color:var(--faint);">ORDER '+p.sort_order+' · '+esc(p.tech_stack||'')+'</div></div><div style="display:flex;gap:8px;"><button type="button" class="btn-min sm" onclick="editProject('+p.id+')">EDIT</button><button type="button" class="btn-min danger sm" onclick="deleteProject('+p.id+')">DEL</button></div></div>';
  }).join('')||'<div class="empty">No works yet</div>';
}
function editProject(id){
  var p=projectsCache.find(function(x){return x.id===id;});if(!p)return;
  document.getElementById('projFormTitle').textContent='EDIT WORK #'+id;
  var m={projId:p.id,projTitle:p.title,projTitleZh:p.title_zh||'',projCat:p.category||'video',projFeatured:String(p.featured===0?0:1),projTech:p.tech_stack,projBadge:p.status_badge||'',projDesc:p.description,projDescZh:p.description_zh||'',projDetailJa:p.detail_ja||'',projDetailZh:p.detail_zh||'',projDemo:p.demo_url,projCover:p.cover_url,projRepo:p.repo_url,projOrder:p.sort_order};
  Object.keys(m).forEach(function(k){document.getElementById(k).value=m[k];});
  window.scrollTo({top:0,behavior:'smooth'});
}
function resetProjForm(){
  document.getElementById('projFormTitle').textContent='NEW WORK';
  ['projId','projTitle','projTitleZh','projTech','projBadge','projDesc','projDescZh','projDetailJa','projDetailZh','projDemo','projCover','projRepo'].forEach(function(id){document.getElementById(id).value='';});
  document.getElementById('projCat').value='video';document.getElementById('projFeatured').value='1';document.getElementById('projOrder').value='0';
}
async function saveProject(){
  var id=document.getElementById('projId').value;
  var p={
    title:document.getElementById('projTitle').value,
    title_zh:document.getElementById('projTitleZh').value,
    category:document.getElementById('projCat').value,
    featured:Number(document.getElementById('projFeatured').value),
    tech_stack:document.getElementById('projTech').value,
    status_badge:document.getElementById('projBadge').value,
    description:document.getElementById('projDesc').value,
    description_zh:document.getElementById('projDescZh').value,
    detail_ja:document.getElementById('projDetailJa').value,
    detail_zh:document.getElementById('projDetailZh').value,
    demo_url:document.getElementById('projDemo').value,
    cover_url:document.getElementById('projCover').value,
    repo_url:document.getElementById('projRepo').value,
    sort_order:Number(document.getElementById('projOrder').value||0)
  };
  try{
    await apiReq(id?'/api/projects/'+id:'/api/projects',{method:id?'PUT':'POST',body:JSON.stringify(p)});
    resetProjForm();await loadProjects();window.__toast('Work saved');
  }catch(e){window.__toast(e.message,true);}
}
async function deleteProject(id){if(!(await adminAsk('Delete work #'+id+'?')))return;await apiReq('/api/projects/'+id,{method:'DELETE'});await loadProjects();window.__toast('Work deleted');}

async function loadPosts(){
  var d=await apiReq('/api/posts?all=1');postsCache=d.posts||[];
  document.getElementById('postList').innerHTML=postsCache.map(function(p){
    return '<div class="adm-item"><div><strong>'+esc(p.title)+'</strong> <span class="tag">'+(p.published?'LIVE':'DRAFT')+'</span><div class="mono" style="font-size:.74rem;color:var(--faint);">/'+esc(p.slug)+'</div></div><div style="display:flex;gap:8px;"><button type="button" class="btn-min sm" onclick="editPost('+p.id+')">EDIT</button><button type="button" class="btn-min danger sm" onclick="deletePost('+p.id+')">DEL</button></div></div>';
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

async function loadGuestbook(){
  var d=await apiReq('/api/guestbook');
  document.getElementById('gbAdminList').innerHTML=(d.messages||[]).map(function(m){
    return '<div class="adm-item"><div><strong>'+esc(m.nickname)+'</strong> <span class="mono" style="font-size:.72rem;color:var(--faint);">'+esc(String(m.created_at||'').slice(0,16))+'</span><div style="font-size:.88rem;color:var(--muted);">'+esc(m.message)+'</div></div><button type="button" class="btn-min danger sm" onclick="delMsg('+m.id+')">DEL</button></div>';
  }).join('')||'<div class="empty">No messages</div>';
}
async function delMsg(id){if(!(await adminAsk('Delete message #'+id+'?')))return;await apiReq('/api/guestbook/'+id,{method:'DELETE'});await loadGuestbook();window.__toast('Message deleted');}

function rowTl(){return '<div class="edit-row"><div class="adm-row"><div><label class="fl">Date</label><input class="input-min f-date"/></div><div><label class="fl">Tag</label><input class="input-min f-tag"/></div></div><div class="adm-row"><div><label class="fl">Title (JA)</label><input class="input-min f-title"/></div><div><label class="fl">Title (ZH)</label><input class="input-min f-title-zh"/></div></div><label class="fl">Desc (JA)</label><input class="input-min f-desc"/><label class="fl">Desc (ZH)</label><input class="input-min f-desc-zh"/><div><button type="button" class="btn-min danger sm" onclick="this.closest(\'.edit-row\').remove()">REMOVE</button></div></div>';}
function rowSkill(){return '<div class="edit-row"><div class="adm-row"><div><label class="fl">Group (JA)</label><input class="input-min f-name"/></div><div><label class="fl">Group (ZH)</label><input class="input-min f-name-zh"/></div></div><label class="fl">Items (comma separated)</label><input class="input-min f-items"/><div><button type="button" class="btn-min danger sm" onclick="this.closest(\'.edit-row\').remove()">REMOVE</button></div></div>';}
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
  profile={skill_groups:s.skill_groups,timeline_items:s.timeline_items};
  fillRows('tlWrap',profile.timeline_items,rowTl,{'f-date':'date','f-tag':'tag','f-title':'title','f-title-zh':'title_zh','f-desc':'desc','f-desc-zh':'desc_zh'});
  fillRows('skillWrap',profile.skill_groups,rowSkill,{'f-name':'name','f-name-zh':'name_zh','f-items':'items'});
  Array.from(document.querySelectorAll('#skillWrap .f-items')).forEach(function(el,i){var g=profile.skill_groups[i];if(g&&Array.isArray(g.items))el.value=g.items.join(',');});
}
async function saveProfile(){
  var tl=readRows('tlWrap',{'f-date':'date','f-tag':'tag','f-title':'title','f-title-zh':'title_zh','f-desc':'desc','f-desc-zh':'desc_zh'}).filter(function(x){return x.title;});
  var skills=readRows('skillWrap',{'f-name':'name','f-name-zh':'name_zh','f-items':'items'}).filter(function(x){return x.name;}).map(function(x){return {name:x.name,name_zh:x.name_zh||x.name,items:String(x.items||'').split(',').map(function(s){return s.trim();}).filter(Boolean)};});
  await apiReq('/api/settings',{method:'PUT',body:JSON.stringify({timeline_items:JSON.stringify(tl),skill_groups:JSON.stringify(skills)})});
  window.__toast('Timeline & Skills saved');
}
async function loadSettings(){
  var s=await apiReq('/api/settings');
  var map={setSiteName:'site_name',setHeadline:'headline',setBio:'bio',setEmail:'email',setPdfUrl:'portfolio_pdf_url',setGithub:'github_url',setBili:'bilibili_url',setL2dEn:'live2d_enabled',setL2dModel:'live2d_model_url',setL2dApi:'assistant_api_url'};
  Object.keys(map).forEach(function(id){var el=document.getElementById(id);if(el)el.value=s[map[id]]||'';});
}
async function saveSettings(){
  var s={site_name:document.getElementById('setSiteName').value,headline:document.getElementById('setHeadline').value,bio:document.getElementById('setBio').value,email:document.getElementById('setEmail').value,portfolio_pdf_url:document.getElementById('setPdfUrl').value,github_url:document.getElementById('setGithub').value,bilibili_url:document.getElementById('setBili').value,live2d_enabled:document.getElementById('setL2dEn').value,live2d_model_url:document.getElementById('setL2dModel').value,assistant_api_url:document.getElementById('setL2dApi').value};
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
    const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#0B0C10"/><rect x="7" y="7" width="18" height="18" fill="none" stroke="#F2F3F5" stroke-width="1.5"/><rect x="13" y="13" width="6" height="6" fill="#7AB8E8"/></svg>';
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
    return html('<div class="wrap"><h2>Database Not Connected</h2></div>', 500, CACHE_PRIVATE);
  }
  await ensureSchema(env);
  await ensureCuratorialSeed(env);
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
      return json({ error: "Failed to create post" }, 400, priv);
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
    const includeAll = url.searchParams.get("all") === "1" && (await isAuthed(request, env));
    const list = await fetchProjects(env, includeAll);
    return json({ projects: list }, 200, { "Cache-Control": includeAll ? CACHE_PRIVATE : CACHE_PUBLIC });
  }
  if (path === "/api/projects" && method === "POST") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const b = await request.json().catch(() => ({}));
    const title = String(b.title || "").trim();
    if (!title) return json({ error: "Project title is required" }, 400, priv);
    const r = await env.DB.prepare("INSERT INTO projects (title,description,tech_stack,demo_url,repo_url,cover_url,featured,sort_order) VALUES (?,?,?,?,?,?,?,?)")
      .bind(title, String(b.description || "").trim(), String(b.tech_stack || "").trim(), String(b.demo_url || "").trim(), String(b.repo_url || "").trim(), String(b.cover_url || "").trim(), b.featured === 0 ? 0 : 1, Number(b.sort_order ?? 0)).run();
    const pid = r.meta.last_row_id;
    await env.DB.prepare("INSERT OR REPLACE INTO project_meta (project_id,title_zh,description_zh,category,status_badge,detail_ja,detail_zh) VALUES (?,?,?,?,?,?,?)")
      .bind(pid, String(b.title_zh || "").trim(), String(b.description_zh || "").trim(), String(b.category || "").trim(), String(b.status_badge || "").trim(), String(b.detail_ja || "").trim(), String(b.detail_zh || "").trim()).run();
    const row = await env.DB.prepare("SELECT p.*, m.title_zh, m.description_zh, m.category, m.status_badge, m.detail_ja, m.detail_zh FROM projects p LEFT JOIN project_meta m ON m.project_id = p.id WHERE p.id=?").bind(pid).first();
    return json({ project: row }, 201, priv);
  }
  const projIdMatch = path.match(/^\/api\/projects\/(\d+)$/);
  if (projIdMatch && method === "PUT") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const id = Number(projIdMatch[1]);
    const ex = await env.DB.prepare("SELECT p.*, m.title_zh, m.description_zh, m.category, m.status_badge, m.detail_ja, m.detail_zh FROM projects p LEFT JOIN project_meta m ON m.project_id = p.id WHERE p.id=?").bind(id).first();
    if (!ex) return json({ error: "Project not found" }, 404, priv);
    const b = await request.json().catch(() => ({}));
    await env.DB.prepare("UPDATE projects SET title=?,description=?,tech_stack=?,demo_url=?,repo_url=?,cover_url=?,featured=?,sort_order=? WHERE id=?")
      .bind(String(b.title ?? ex.title).trim(), String(b.description ?? ex.description).trim(), String(b.tech_stack ?? ex.tech_stack).trim(), String(b.demo_url ?? ex.demo_url).trim(), String(b.repo_url ?? ex.repo_url).trim(), String(b.cover_url ?? ex.cover_url).trim(), b.featured === undefined ? ex.featured : (b.featured ? 1 : 0), b.sort_order === undefined ? ex.sort_order : Number(b.sort_order), id).run();
    await env.DB.prepare("INSERT INTO project_meta (project_id,title_zh,description_zh,category,status_badge,detail_ja,detail_zh) VALUES (?,?,?,?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET title_zh=excluded.title_zh,description_zh=excluded.description_zh,category=excluded.category,status_badge=excluded.status_badge,detail_ja=excluded.detail_ja,detail_zh=excluded.detail_zh")
      .bind(id, String(b.title_zh ?? ex.title_zh ?? "").trim(), String(b.description_zh ?? ex.description_zh ?? "").trim(), String(b.category ?? ex.category ?? "").trim(), String(b.status_badge ?? ex.status_badge ?? "").trim(), String(b.detail_ja ?? ex.detail_ja ?? "").trim(), String(b.detail_zh ?? ex.detail_zh ?? "").trim()).run();
    const row = await env.DB.prepare("SELECT p.*, m.title_zh, m.description_zh, m.category, m.status_badge, m.detail_ja, m.detail_zh FROM projects p LEFT JOIN project_meta m ON m.project_id = p.id WHERE p.id=?").bind(id).first();
    return json({ project: row }, 200, priv);
  }
  if (projIdMatch && method === "DELETE") {
    if (!(await isAuthed(request, env))) return json({ error: "Unauthorized" }, 401, priv);
    const id = Number(projIdMatch[1]);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM project_meta WHERE project_id=?").bind(id),
      env.DB.prepare("DELETE FROM projects WHERE id=?").bind(id),
    ]);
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
    const [projects, msgRes] = await Promise.all([
      fetchProjects(env, false),
      env.DB.prepare("SELECT nickname,message,website,created_at FROM guestbook ORDER BY id DESC LIMIT ?").bind(20).all(),
    ]);
    return html(renderHome(settings, projects, msgRes.results || []));
  }
  if (path === "/projects" && method === "GET") {
    return html(renderProjects(settings, await fetchProjects(env, false)));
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
    if (idx < 0) return html(layout("404", settings, '<section class="section"><div class="wrap"><h1 class="sec-heading">404</h1><p style="margin-top:14px;"><a class="btn-min" href="/blog">← Notes</a></p></div></section>', "blog"), 404);
    const post = posts[idx];
    const likeRow = await env.DB.prepare("SELECT count FROM post_likes WHERE post_id=?").bind(post.id).first();
    return html(renderBlogDetail(settings, post, likeRow ? likeRow.count : 0, posts[idx + 1], posts[idx - 1]));
  }
  if (path === "/playground" && method === "GET") return html(renderPlayground(settings), 200, CACHE_PUBLIC);
  if (path === "/about" && method === "GET") return html(renderAbout(settings), 200, CACHE_PUBLIC);
  if (path === "/guestbook" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM guestbook ORDER BY id DESC LIMIT ?").bind(LIMIT_GUESTBOOK).all();
    return html(renderGuestbook(settings, results || []));
  }
  if (path === "/admin" && method === "GET") return html(renderAdmin(settings), 200, CACHE_PRIVATE);

  return html(layout("404", settings, '<section class="section"><div class="wrap"><h1 class="sec-heading">404</h1><p style="margin-top:14px;"><a class="btn-min" href="/">← Home</a></p></div></section>'), 404);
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