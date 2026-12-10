-- 在 Cloudflare D1 -> elysia1111-db -> Console 中粘贴并点击 Execute

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tech_stack TEXT NOT NULL DEFAULT '',
  demo_url TEXT NOT NULL DEFAULT '',
  repo_url TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO site_settings (key, value) VALUES
  ('site_name', 'elysia1111.cv'),
  ('headline', '你好，欢迎来到我的个人空间'),
  ('bio', '这里记录我的博客文章与精选作品。登录 /admin 后台即可随时编辑这段简介。'),
  ('github_url', ''),
  ('email', '');

INSERT OR IGNORE INTO posts (slug, title, summary, content, tags, published) VALUES
  (
    'welcome-to-elysia1111',
    '网站上线：我的第一篇博客',
    '基于 Cloudflare Workers + D1 搭建的个人博客与作品集。',
    '# 欢迎来到 elysia1111.cv

这是系统自带的示例文章。访问 `/admin` 登录后台后，你可以：

- 使用 **Markdown** 撰写或编辑博客文章
- 添加和排序你的**作品集项目**
- 修改首页的个人简介与社交链接

```js
console.log("Hello, elysia1111.cv!");
```',
    '随笔,建站',
    1
  );

INSERT OR IGNORE INTO projects (title, description, tech_stack, demo_url, repo_url, featured, sort_order) VALUES
  (
    '个人博客与作品集系统',
    '部署在 Cloudflare Workers + D1 的轻量全栈个人网站，自带 Markdown 博客与管理后台。',
    'JavaScript, Cloudflare Workers, D1',
    'https://elysia1111.cv',
    '',
    1,
    1
  );
