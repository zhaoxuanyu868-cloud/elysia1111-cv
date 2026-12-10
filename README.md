# elysia1111.cv

Cloudflare Workers + D1 个人博客与作品集仓库。

## 文件说明
- `src/index.js`：网站前后端与 `/admin` 管理后台主代码（以后改页面或功能直接改这个文件并提交，Cloudflare 会自动部署）。
- `wrangler.jsonc`：Cloudflare Workers 部署与 D1 数据库绑定配置。
- `schema.sql`：数据库表结构备份。

> 注意：后台密码 `ADMIN_PASSWORD` 保存在 Cloudflare 控制台的 Secret 中，请勿写入仓库代码。
