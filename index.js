// elysia1111.cv 零依赖单文件全栈 Worker（直接粘贴到 Cloudflare Workers 网页编辑器即可部署）
// 所需绑定：
// 1. D1 Database Binding: 变量名 DB -> 绑定到 elysia1111-db
// 2. Secret / Variable:   变量名 ADMIN_PASSWORD -> 你设置的后台登录密码

const SESSION_COOKIE = "elysia_admin_session";
const SESSION_TTL = 60 * 60 * 24 * 7; // 7 天

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderMarkdown(md) {
  const src = String(md ?? "").replace(/\r\n/g, "\n");
  const codeBlocks = [];
  let text = src.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
    return `@@CODEBLOCK_${idx}@@`;
  });

  const lines = text.split("\n");
  const out = [];
  let inList = false;

  const formatInline = (s) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^@@CODEBLOCK_\d+@@$/.test(line.trim())) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(line.trim());
    } else if (/^###\s+/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<h3>${formatInline(line.replace(/^###\s+/, ""))}</h3>`);
    } else if (/^##\s+/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<h2>${formatInline(line.replace(/^##\s+/, ""))}</h2>`);
    } else if (/^#\s+/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<h1>${formatInline(line.replace(/^#\s+/, ""))}</h1>`);
    } else if (/^>\s+/.test(line)) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<blockquote>${formatInline(line.replace(/^>\s+/, ""))}</blockquote>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ""))}</li>`);
    } else if (line.trim() === "") {
      if (inList) { out.push("</ul>"); inList = false; }
    } else {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(`<p>${formatInline(line)}</p>`);
    }
  }
  if (inList) out.push("</ul>");

  return out.join("\n").replace(/@@CODEBLOCK_(\d+)@@/g, (_, i) => codeBlocks[Number(i)]);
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
    headers: { "Content-Type": "application/json; charset=utf-8", ...extraHeaders },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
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
  const a = await sha256(String(input || ""));
  const b = await sha256(String(expected));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function extractToken(request) {
  const auth = request.headers.get("Authorization") || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return getCookie(request, SESSION_COOKIE);
}

async function isAuthed(request, env) {
  const token = extractToken(request);
  if (!token) return false;
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare("SELECT token FROM sessions WHERE token = ? AND expires_at > ?")
    .bind(token, now)
    .first();
  return Boolean(row);
}

async function createSession(env) {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + SESSION_TTL;
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now).run();
  await env.DB.prepare("INSERT INTO sessions (token, expires_at) VALUES (?, ?)").bind(token, expiresAt).run();
  return token;
}

async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM site_settings").all();
  const map = {};
  for (const r of results || []) map[r.key] = r.value;
  return {
    site_name: map.site_name || "elysia1111.cv",
    headline: map.headline || "你好，欢迎来到我的个人空间",
    bio: map.bio || "",
    github_url: map.github_url || "",
    email: map.email || "",
  };
}

function layout(title, settings, body) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} · ${escapeHtml(settings.site_name)}</title>
  <style>
    :root { --bg:#0f1117; --surface:#171a23; --border:#262b38; --text:#e6e8ef; --muted:#9aa3b5; --accent:#a78bfa; --accent-soft:rgba(167,139,250,0.14); }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans SC",sans-serif; background:var(--bg); color:var(--text); line-height:1.7; }
    a { color:var(--accent); text-decoration:none; }
    a:hover { text-decoration:underline; }
    .container { max-width:860px; margin:0 auto; padding:0 20px; }
    header { border-bottom:1px solid var(--border); padding:18px 0; margin-bottom:40px; }
    nav { display:flex; justify-content:space-between; align-items:center; gap:16px; }
    .brand { font-weight:700; font-size:1.1rem; color:var(--text); }
    .nav-links { display:flex; gap:20px; font-size:0.95rem; }
    .nav-links a { color:var(--muted); }
    .nav-links a:hover { color:var(--text); text-decoration:none; }
    .hero { padding:12px 0 36px; }
    .hero h1 { font-size:2rem; margin:0 0 12px; line-height:1.3; }
    .hero p { color:var(--muted); max-width:640px; margin:0 0 18px; }
    .section-title { display:flex; justify-content:space-between; align-items:baseline; margin:36px 0 16px; padding-bottom:8px; border-bottom:1px solid var(--border); }
    .section-title h2 { margin:0; font-size:1.25rem; }
    .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:16px; }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:18px; display:flex; flex-direction:column; gap:10px; }
    .card h3 { margin:0; font-size:1.05rem; }
    .card p { margin:0; color:var(--muted); font-size:0.92rem; }
    .tags { display:flex; flex-wrap:wrap; gap:6px; }
    .tag { font-size:0.78rem; padding:2px 8px; border-radius:999px; background:var(--accent-soft); color:var(--accent); }
    .post-list { display:flex; flex-direction:column; gap:14px; }
    .post-item { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:18px; }
    .post-item h3 { margin:0 0 6px; font-size:1.1rem; }
    .meta { font-size:0.84rem; color:var(--muted); margin-bottom:8px; }
    .prose h1,.prose h2,.prose h3 { margin-top:1.5em; }
    .prose pre { background:#0b0d12; border:1px solid var(--border); padding:14px; border-radius:8px; overflow-x:auto; }
    .prose code { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:0.9em; }
    .prose blockquote { border-left:3px solid var(--accent); margin:16px 0; padding:4px 14px; color:var(--muted); }
    .links-row { display:flex; gap:14px; font-size:0.9rem; margin-top:auto; }
    footer { margin-top:64px; padding:28px 0; border-top:1px solid var(--border); color:var(--muted); font-size:0.85rem; }
  </style>
</head>
<body>
  <header>
    <div class="container">
      <nav>
        <a class="brand" href="/">${escapeHtml(settings.site_name)}</a>
        <div class="nav-links">
          <a href="/blog">博客</a>
          <a href="/projects">作品集</a>
          <a href="/admin">后台管理</a>
        </div>
      </nav>
    </div>
  </header>
  <main class="container">${body}</main>
  <footer>
    <div class="container" style="display:flex;justify-content:space-between;">
      <span>© ${new Date().getFullYear()} ${escapeHtml(settings.site_name)}</span>
      <span>Powered by Cloudflare Workers + D1</span>
    </div>
  </footer>
</body>
</html>`;
}

function renderProjectCard(p) {
  const tags = (p.tech_stack || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
    .join("");
  return `<article class="card">
    ${p.cover_url ? `<img src="${escapeHtml(p.cover_url)}" alt="${escapeHtml(p.title)}" style="width:100%;height:150px;object-fit:cover;border-radius:8px;" />` : ""}
    <h3>${escapeHtml(p.title)}</h3>
    <p>${escapeHtml(p.description)}</p>
    ${tags ? `<div class="tags">${tags}</div>` : ""}
    <div class="links-row">
      ${p.demo_url ? `<a href="${escapeHtml(p.demo_url)}" target="_blank" rel="noopener">预览 ↗</a>` : ""}
      ${p.repo_url ? `<a href="${escapeHtml(p.repo_url)}" target="_blank" rel="noopener">源码 ↗</a>` : ""}
    </div>
  </article>`;
}

function renderPostItem(post) {
  return `<article class="post-item">
    <h3><a href="/blog/${encodeURIComponent(post.slug)}">${escapeHtml(post.title)}</a></h3>
    <div class="meta">${escapeHtml((post.created_at || "").slice(0, 10))}${post.tags ? ` · ${escapeHtml(post.tags)}` : ""}</div>
    <p style="margin:0;color:var(--muted);">${escapeHtml(post.summary)}</p>
  </article>`;
}

function renderAdmin(settings) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>后台管理 · ${escapeHtml(settings.site_name)}</title>
  <style>
    :root { --bg:#0f1117; --surface:#171a23; --border:#262b38; --text:#e6e8ef; --muted:#9aa3b5; --accent:#a78bfa; --danger:#f87171; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC",sans-serif; background:var(--bg); color:var(--text); }
    .wrap { max-width:960px; margin:0 auto; padding:28px 20px; }
    .topbar { display:flex; justify-content:space-between; align-items:center; margin-bottom:24px; border-bottom:1px solid var(--border); padding-bottom:14px; }
    .tabs { display:flex; gap:10px; margin-bottom:20px; }
    button { background:var(--accent); color:#0f1117; border:0; padding:8px 14px; border-radius:8px; font-weight:600; cursor:pointer; }
    button.secondary { background:var(--surface); color:var(--text); border:1px solid var(--border); }
    button.danger { background:transparent; color:var(--danger); border:1px solid var(--danger); }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:18px; margin-bottom:18px; }
    input, textarea, select { width:100%; background:#0b0d12; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:10px; margin:6px 0 12px; font-family:inherit; }
    textarea { min-height:160px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; }
    .row { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    .item { display:flex; justify-content:space-between; align-items:center; padding:12px 0; border-bottom:1px solid var(--border); gap:12px; }
    .item:last-child { border-bottom:0; }
    .muted { color:var(--muted); font-size:0.85rem; }
    .hidden { display:none; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <div><strong>后台管理</strong> · <a href="/" style="color:var(--accent)">返回前台 ↗</a></div>
      <button id="logoutBtn" class="secondary hidden" onclick="logout()">退出登录</button>
    </div>

    <div id="loginBox" class="card" style="max-width:420px;margin:60px auto;">
      <h2 style="margin-top:0">管理员登录</h2>
      <input id="pwdInput" type="password" placeholder="输入 ADMIN_PASSWORD" onkeydown="if(event.key==='Enter')login()" />
      <button onclick="login()">登录</button>
      <p id="loginMsg" class="muted"></p>
    </div>

    <div id="appBox" class="hidden">
      <div class="tabs">
        <button onclick="showTab('posts')">博客管理</button>
        <button class="secondary" onclick="showTab('projects')">作品集管理</button>
        <button class="secondary" onclick="showTab('settings')">站点设置</button>
      </div>

      <section id="tab-posts">
        <div class="card">
          <h3 id="postFormTitle" style="margin-top:0">新建文章</h3>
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
          <label>正文（Markdown）</label><textarea id="postContent" placeholder="# 标题..."></textarea>
          <div style="display:flex;gap:10px;">
            <button onclick="savePost()">保存文章</button>
            <button class="secondary" onclick="resetPostForm()">重置</button>
          </div>
        </div>
        <div class="card"><h3>全部文章</h3><div id="postList"></div></div>
      </section>

      <section id="tab-projects" class="hidden">
        <div class="card">
          <h3 id="projFormTitle" style="margin-top:0">新建作品</h3>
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
          <div style="display:flex;gap:10px;">
            <button onclick="saveProject()">保存作品</button>
            <button class="secondary" onclick="resetProjForm()">重置</button>
          </div>
        </div>
        <div class="card"><h3>全部作品</h3><div id="projList"></div></div>
      </section>

      <section id="tab-settings" class="hidden">
        <div class="card">
          <h3 style="margin-top:0">个人主页信息</h3>
          <label>站点名称</label><input id="setSiteName" />
          <label>主页大标题</label><input id="setHeadline" />
          <label>个人简介</label><textarea id="setBio" style="min-height:90px;"></textarea>
          <div class="row">
            <div><label>GitHub 链接</label><input id="setGithub" placeholder="https://github.com/..." /></div>
            <div><label>联系邮箱</label><input id="setEmail" placeholder="you@example.com" /></div>
          </div>
          <button onclick="saveSettings()">保存设置</button>
          <span id="setMsg" class="muted" style="margin-left:10px;"></span>
        </div>
      </section>
    </div>
  </div>
  <script>
    let postsCache = [], projectsCache = [];
    async function apiReq(url, opts = {}) {
      const res = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '请求失败');
      return data;
    }
    async function init() { const me = await apiReq('/api/auth/me'); if (me.authenticated) showApp(); }
    async function login() {
      try {
        await apiReq('/api/auth/login', { method: 'POST', body: JSON.stringify({ password: document.getElementById('pwdInput').value }) });
        showApp();
      } catch (e) { document.getElementById('loginMsg').textContent = e.message; }
    }
    async function logout() { await apiReq('/api/auth/logout', { method: 'POST' }); location.reload(); }
    async function showApp() {
      document.getElementById('loginBox').classList.add('hidden');
      document.getElementById('appBox').classList.remove('hidden');
      document.getElementById('logoutBtn').classList.remove('hidden');
      await Promise.all([loadPosts(), loadProjects(), loadSettings()]);
    }
    function showTab(name) { ['posts','projects','settings'].forEach(t => document.getElementById('tab-'+t).classList.toggle('hidden', t !== name)); }
    async function loadPosts() {
      const { posts } = await apiReq('/api/posts?all=1'); postsCache = posts;
      document.getElementById('postList').innerHTML = posts.map(p => \`
        <div class="item">
          <div><strong>\${p.title}</strong> <span class="muted">[\${p.published ? '已发布' : '草稿'}]</span>
          <div class="muted">/\${p.slug} · \${(p.created_at||'').slice(0,10)}</div></div>
          <div style="display:flex;gap:8px;"><button class="secondary" onclick="editPost(\${p.id})">编辑</button><button class="danger" onclick="deletePost(\${p.id})">删除</button></div>
        </div>\`).join('') || '<p class="muted">暂无文章</p>';
    }
    function editPost(id) {
      const p = postsCache.find(x => x.id === id); if (!p) return;
      document.getElementById('postFormTitle').textContent = '编辑文章 #' + id;
      document.getElementById('postId').value = p.id; document.getElementById('postTitle').value = p.title;
      document.getElementById('postSlug').value = p.slug; document.getElementById('postTags').value = p.tags;
      document.getElementById('postPub').value = String(p.published); document.getElementById('postSummary').value = p.summary;
      document.getElementById('postContent').value = p.content; window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    function resetPostForm() {
      document.getElementById('postFormTitle').textContent = '新建文章';
      ['postId','postTitle','postSlug','postTags','postSummary','postContent'].forEach(id => document.getElementById(id).value = '');
      document.getElementById('postPub').value = '1';
    }
    async function savePost() {
      const id = document.getElementById('postId').value;
      const payload = {
        title: document.getElementById('postTitle').value, slug: document.getElementById('postSlug').value,
        tags: document.getElementById('postTags').value, published: Number(document.getElementById('postPub').value),
        summary: document.getElementById('postSummary').value, content: document.getElementById('postContent').value,
      };
      try { await apiReq(id ? '/api/posts/'+id : '/api/posts', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }); resetPostForm(); await loadPosts(); }
      catch (e) { alert(e.message); }
    }
    async function deletePost(id) { if (!confirm('确认删除这篇文章？')) return; await apiReq('/api/posts/'+id, { method: 'DELETE' }); await loadPosts(); }
    async function loadProjects() {
      const { projects } = await apiReq('/api/projects'); projectsCache = projects;
      document.getElementById('projList').innerHTML = projects.map(p => \`
        <div class="item">
          <div><strong>\${p.title}</strong><div class="muted">\${p.tech_stack||''}</div></div>
          <div style="display:flex;gap:8px;"><button class="secondary" onclick="editProject(\${p.id})">编辑</button><button class="danger" onclick="deleteProject(\${p.id})">删除</button></div>
        </div>\`).join('') || '<p class="muted">暂无作品</p>';
    }
    function editProject(id) {
      const p = projectsCache.find(x => x.id === id); if (!p) return;
      document.getElementById('projFormTitle').textContent = '编辑作品 #' + id;
      document.getElementById('projId').value = p.id; document.getElementById('projTitle').value = p.title;
      document.getElementById('projTech').value = p.tech_stack; document.getElementById('projDesc').value = p.description;
      document.getElementById('projDemo').value = p.demo_url; document.getElementById('projRepo').value = p.repo_url;
      document.getElementById('projCover').value = p.cover_url; document.getElementById('projOrder').value = p.sort_order;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    function resetProjForm() {
      document.getElementById('projFormTitle').textContent = '新建作品';
      ['projId','projTitle','projTech','projDesc','projDemo','projRepo','projCover'].forEach(id => document.getElementById(id).value = '');
      document.getElementById('projOrder').value = '0';
    }
    async function saveProject() {
      const id = document.getElementById('projId').value;
      const payload = {
        title: document.getElementById('projTitle').value, tech_stack: document.getElementById('projTech').value,
        description: document.getElementById('projDesc').value, demo_url: document.getElementById('projDemo').value,
        repo_url: document.getElementById('projRepo').value, cover_url: document.getElementById('projCover').value,
        sort_order: Number(document.getElementById('projOrder').value || 0),
      };
      try { await apiReq(id ? '/api/projects/'+id : '/api/projects', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }); resetProjForm(); await loadProjects(); }
      catch (e) { alert(e.message); }
    }
    async function deleteProject(id) { if (!confirm('确认删除这个作品？')) return; await apiReq('/api/projects/'+id, { method: 'DELETE' }); await loadProjects(); }
    async function loadSettings() {
      const s = await apiReq('/api/settings');
      document.getElementById('setSiteName').value = s.site_name; document.getElementById('setHeadline').value = s.headline;
      document.getElementById('setBio').value = s.bio; document.getElementById('setGithub').value = s.github_url;
      document.getElementById('setEmail').value = s.email;
    }
    async function saveSettings() {
      await apiReq('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          site_name: document.getElementById('setSiteName').value, headline: document.getElementById('setHeadline').value,
          bio: document.getElementById('setBio').value, github_url: document.getElementById('setGithub').value,
          email: document.getElementById('setEmail').value,
        }),
      });
      document.getElementById('setMsg').textContent = '已保存';
      setTimeout(() => (document.getElementById('setMsg').textContent = ''), 2000);
    }
    init();
  </script>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    if (!env.DB) {
      return html("<h2>尚未绑定数据库</h2><p>请在 Cloudflare Worker 的 Settings -> Bindings 中添加 D1 Database，变量名填 <b>DB</b>，并绑定到 <b>elysia1111-db</b>。</p>", 500);
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      // ---------- API Routes ----------
      if (path === "/api/auth/login" && method === "POST") {
        if (!env.ADMIN_PASSWORD) {
          return json({ error: "尚未设置 ADMIN_PASSWORD 环境变量，请在 Worker Settings -> Variables and Secrets 中添加" }, 500);
        }
        const body = await request.json().catch(() => ({}));
        const ok = await verifyPassword(body.password || "", env.ADMIN_PASSWORD);
        if (!ok) return json({ error: "密码错误" }, 401);
        const token = await createSession(env);
        const secure = url.protocol === "https:" ? "; Secure" : "";
        return json({ ok: true, token }, 200, {
          "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL}${secure}`,
        });
      }

      if (path === "/api/auth/logout" && method === "POST") {
        const token = extractToken(request);
        if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
        return json({ ok: true }, 200, {
          "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
        });
      }

      if (path === "/api/auth/me" && method === "GET") {
        return json({ authenticated: await isAuthed(request, env) });
      }

      if (path === "/api/settings" && method === "GET") {
        return json(await getSettings(env));
      }

      if (path === "/api/settings" && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401);
        const body = await request.json().catch(() => ({}));
        const allowed = ["site_name", "headline", "bio", "github_url", "email"];
        const stmts = allowed
          .filter((k) => typeof body[k] === "string")
          .map((k) =>
            env.DB.prepare(
              "INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
            ).bind(k, body[k].trim())
          );
        if (stmts.length) await env.DB.batch(stmts);
        return json(await getSettings(env));
      }

      if (path === "/api/posts" && method === "GET") {
        const includeAll = url.searchParams.get("all") === "1" && (await isAuthed(request, env));
        const q = includeAll
          ? "SELECT * FROM posts ORDER BY created_at DESC, id DESC"
          : "SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC";
        const { results } = await env.DB.prepare(q).all();
        return json({ posts: results || [] });
      }

      if (path === "/api/posts" && method === "POST") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401);
        const body = await request.json().catch(() => ({}));
        const title = String(body.title || "").trim();
        if (!title) return json({ error: "标题不能为空" }, 400);
        const slug = slugify(body.slug || title);
        try {
          const res = await env.DB.prepare(
            "INSERT INTO posts (slug, title, summary, content, tags, published) VALUES (?, ?, ?, ?, ?, ?)"
          )
            .bind(slug, title, String(body.summary || "").trim(), String(body.content || ""), String(body.tags || "").trim(), body.published === 0 ? 0 : 1)
            .run();
          const post = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(res.meta.last_row_id).first();
          return json({ post }, 201);
        } catch (err) {
          return json({ error: "创建失败（可能是 slug 重复）", detail: String(err) }, 400);
        }
      }

      const postIdMatch = path.match(/^\/api\/posts\/(\d+)$/);
      if (postIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401);
        const id = Number(postIdMatch[1]);
        const existing = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first();
        if (!existing) return json({ error: "文章不存在" }, 404);
        const body = await request.json().catch(() => ({}));
        await env.DB.prepare(
          "UPDATE posts SET slug=?, title=?, summary=?, content=?, tags=?, published=?, updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=?"
        )
          .bind(
            slugify(body.slug ?? existing.slug),
            String(body.title ?? existing.title).trim(),
            String(body.summary ?? existing.summary).trim(),
            body.content ?? existing.content,
            String(body.tags ?? existing.tags).trim(),
            body.published === undefined ? existing.published : body.published ? 1 : 0,
            id
          )
          .run();
        return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first() });
      }

      if (postIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401);
        await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(Number(postIdMatch[1])).run();
        return json({ ok: true });
      }

      if (path === "/api/projects" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, id DESC").all();
        return json({ projects: results || [] });
      }

      if (path === "/api/projects" && method === "POST") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401);
        const body = await request.json().catch(() => ({}));
        const title = String(body.title || "").trim();
        if (!title) return json({ error: "项目名称不能为空" }, 400);
        const res = await env.DB.prepare(
          "INSERT INTO projects (title, description, tech_stack, demo_url, repo_url, cover_url, featured, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(
            title,
            String(body.description || "").trim(),
            String(body.tech_stack || "").trim(),
            String(body.demo_url || "").trim(),
            String(body.repo_url || "").trim(),
            String(body.cover_url || "").trim(),
            body.featured === 0 ? 0 : 1,
            Number(body.sort_order ?? 0)
          )
          .run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(res.meta.last_row_id).first() }, 201);
      }

      const projIdMatch = path.match(/^\/api\/projects\/(\d+)$/);
      if (projIdMatch && method === "PUT") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401);
        const id = Number(projIdMatch[1]);
        const existing = await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(id).first();
        if (!existing) return json({ error: "项目不存在" }, 404);
        const body = await request.json().catch(() => ({}));
        await env.DB.prepare(
          "UPDATE projects SET title=?, description=?, tech_stack=?, demo_url=?, repo_url=?, cover_url=?, featured=?, sort_order=? WHERE id=?"
        )
          .bind(
            String(body.title ?? existing.title).trim(),
            String(body.description ?? existing.description).trim(),
            String(body.tech_stack ?? existing.tech_stack).trim(),
            String(body.demo_url ?? existing.demo_url).trim(),
            String(body.repo_url ?? existing.repo_url).trim(),
            String(body.cover_url ?? existing.cover_url).trim(),
            body.featured === undefined ? existing.featured : body.featured ? 1 : 0,
            body.sort_order === undefined ? existing.sort_order : Number(body.sort_order),
            id
          )
          .run();
        return json({ project: await env.DB.prepare("SELECT * FROM projects WHERE id = ?").bind(id).first() });
      }

      if (projIdMatch && method === "DELETE") {
        if (!(await isAuthed(request, env))) return json({ error: "未登录" }, 401);
        await env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(Number(projIdMatch[1])).run();
        return json({ ok: true });
      }

      // ---------- Page Routes ----------
      const settings = await getSettings(env);

      if (path === "/" && method === "GET") {
        const [postsRes, projectsRes] = await Promise.all([
          env.DB.prepare("SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC").all(),
          env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, id DESC").all(),
        ]);
        const social = [
          settings.github_url ? `<a href="${escapeHtml(settings.github_url)}" target="_blank" rel="noopener">GitHub</a>` : "",
          settings.email ? `<a href="mailto:${escapeHtml(settings.email)}">Email</a>` : "",
        ].filter(Boolean).join(" · ");
        const body = `
          <section class="hero">
            <h1>${escapeHtml(settings.headline)}</h1>
            <p>${escapeHtml(settings.bio)}</p>
            ${social ? `<div class="links-row">${social}</div>` : ""}
          </section>
          <div class="section-title"><h2>精选作品</h2><a href="/projects">查看全部 →</a></div>
          <div class="grid">${(projectsRes.results || []).slice(0, 4).map(renderProjectCard).join("") || '<p style="color:var(--muted)">暂无作品，前往 /admin 添加。</p>'}</div>
          <div class="section-title"><h2>最新文章</h2><a href="/blog">查看全部 →</a></div>
          <div class="post-list">${(postsRes.results || []).slice(0, 5).map(renderPostItem).join("") || '<p style="color:var(--muted)">暂无文章，前往 /admin 发布。</p>'}</div>
        `;
        return html(layout("首页", settings, body));
      }

      if (path === "/blog" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC").all();
        return html(layout("博客", settings, `<h1>博客文章</h1><div class="post-list">${(results || []).map(renderPostItem).join("") || "<p>暂无文章。</p>"}</div>`));
      }

      const blogMatch = path.match(/^\/blog\/([^/]+)$/);
      if (blogMatch && method === "GET") {
        const slug = decodeURIComponent(blogMatch[1]);
        const post = await env.DB.prepare("SELECT * FROM posts WHERE slug = ? AND published = 1").bind(slug).first();
        if (!post) return html(layout("404", settings, "<h1>404 - 文章不存在</h1><p><a href='/blog'>返回博客</a></p>"), 404);
        const body = `
          <article class="prose">
            <div class="meta"><a href="/blog">← 返回博客</a> · ${escapeHtml((post.created_at || "").slice(0, 10))}${post.tags ? ` · ${escapeHtml(post.tags)}` : ""}</div>
            <h1>${escapeHtml(post.title)}</h1>
            <div>${renderMarkdown(post.content)}</div>
          </article>
        `;
        return html(layout(post.title, settings, body));
      }

      if (path === "/projects" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM projects ORDER BY sort_order ASC, id DESC").all();
        return html(layout("作品集", settings, `<h1>作品集</h1><div class="grid">${(results || []).map(renderProjectCard).join("") || "<p>暂无作品。</p>"}</div>`));
      }

      if (path === "/admin" && method === "GET") {
        return html(renderAdmin(settings));
      }

      return html(layout("404", settings, "<h1>404 - 页面不存在</h1><p><a href='/'>返回首页</a></p>"), 404);
    } catch (err) {
      return html(`<h2>运行出错</h2><p>请确认已经在 D1 Console 中执行了 <code>elysia1111-schema.sql</code>。</p><pre>${escapeHtml(String(err))}</pre>`, 500);
    }
  },
};
