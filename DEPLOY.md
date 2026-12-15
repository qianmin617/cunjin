# 怎么让「寸进」一直能打开

## 先明确一件事

这个应用需要一个**一直在运行的 Node 进程**。电脑关机，本机这份就停了——这不是配置问题，是"服务跑在哪台机器上"的问题。

所以只有三条路：**换一台一直开着的机器**（云）、**把服务搬到自己另一台常开设备**、或者**接受它只在你开机时可用**。

| 方式 | 电脑关机后 | 花钱 | 数据 | 适合 |
|---|---|---|---|---|
| 本机 `start-prod.bat` | ❌ 停 | 0 | `prisma/dev.db` | 只在电脑前用 |
| **Vercel + Neon**（推荐） | ✅ 一直能开 | 免费额度够用 | 云端 Postgres | 手机随时记、换设备 |
| 云服务器 / NAS + 内网穿透 | ✅ | 10–30 元/月或电费 | 仍是 SQLite 文件 | 想自己完全掌控 |

下面重点写 Vercel，因为它是唯一"零成本 + 不用管运维"的。

---

## Vercel + Neon：一次配好，之后一直能用

### 需要你准备的（各 1 分钟）

- GitHub 账号（存代码）
- Vercel 账号（用 GitHub 登录即可）
- Neon 账号（用 GitHub 登录，免费版 0.5 GB，够用几年）

### 第 1 步：推到 GitHub

```bash
cd C:/Users/lin/WorkBuddy/2026-12-01-11-28-05/cunjin
git init && git add -A && git commit -m "cunjin"
# 在 GitHub 新建一个空仓库（不要勾 README），然后：
git remote add origin https://github.com/<你的账号>/cunjin.git
git branch -M main
git push -u origin main
```

`.gitignore` 已排除 `node_modules`、`.build`、`.env`、`prisma/dev.db`、`backups`，本地数据不会上传。

### 第 2 步：建 Neon 数据库

Neon 控制台 → New Project → 复制 **Pooled connection string**（带 `-pooler` 的那个，形如
`postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require`）。

一定要用 pooler 地址：Serverless 每次请求都可能新建连接，直连地址几十次就把连接数打满。

### 第 3 步：在本地对云库建表（只做一次）

```bash
cd cunjin
DATABASE_URL="<刚才的 pooler 连接串>" npx prisma db push --schema prisma/schema.postgres.prisma
```

想先灌一份演示数据再推上去（可选，会清空云库）：

```bash
DATABASE_URL="<连接串>" npm run db:seed
```

> 注意：`prisma/schema.prisma` 是本机用的 SQLite 版，`schema.postgres.prisma` 是云端用的 Postgres 版。
> **以后改字段，两个文件都要改。**

### 第 4 步：Vercel 导入仓库

Vercel → Add New → Project → 选 `cunjin` 仓库。Framework 自动识别为 Next.js。

**Build Command 不用改。** `package.json` 里已有 `vercel-build` 脚本：

```
prisma generate --schema prisma/schema.postgres.prisma && next build
```

Vercel 会自动优先执行它，从而用 Postgres 版 schema 生成客户端。（默认的 `next build` 会按 SQLite 版生成，连不上 Postgres。）

### 第 5 步：配环境变量（Settings → Environment Variables）

| 变量 | 值 | 必填 |
|---|---|---|
| `DATABASE_URL` | 第 2 步的 pooler 连接串 | ✅ |
| `APP_PASSWORD` | 你自己定的访问密码 | ✅ 公网必须设 |
| `AI_API_KEY` | 模型 Key（不填则问答走本地统计） | 可选 |
| `AI_BASE_URL` / `AI_MODEL` | 默认 DeepSeek 兼容接口 | 可选 |

`APP_PASSWORD` 是这次新加的**登录门**：设了它，打开网站先要输密码；不设（本机默认）就没有登录页。
密码只在服务端比对，Cookie 存的是它的哈希，30 天免登录。改密码 = 所有人重新登录。

### 第 6 步：Deploy

部署完拿到 `https://xxx.vercel.app`，手机、平板、公司电脑都能打开。之后每次 `git push` 自动重新部署。

### 免费额度的两个真实限制

- **Neon 会休眠**：免费库闲置约 5 分钟自动挂起，下一次打开会多等 1–2 秒（冷启动），之后正常。
- **Vercel Hobby 仅个人非商用**：自己用完全没问题。

---

## 本机那份怎么办

继续留着，当"离线版"：双击 `start-prod.bat`，数据在 `prisma/dev.db`。

**两份数据不互通**：本机 SQLite 和云端 Postgres 是两个库。想合并，把本机数据导成 SQL 再灌进云库（需要的话我写个迁移脚本）。

---

## 本机日常（不部署时）

双击 `start-prod.bat`：缺依赖就装 → 缺构建就构建 → **自动备份一次数据库** → 启动并打开浏览器。
服务跑在最小化的 `Cunjin Server` 窗口里，关掉即停。

- 手机同 WiFi：`http://<本机内网IP>:3000`（换网络会变，`ipconfig` 查）
- 备份：`backups/dev-YYYYMMDD-HHMMSS.db`，保留最近 20 份；换电脑拷 `prisma/dev.db`
- **不要跑 `npm run db:seed`**：它会清空重建数据

### 关于 `build:safe`

本机安全组件会拦截 Next 写构建目录下的 `trace` 诊断文件，导致 `npm run build` 报 `EPERM`。
`npm run build:safe` 只是跳过这条性能诊断写入，产物完全一样。换到别的机器上，`npm run build` 也能正常用。

---

## 为什么不能「导出成静态网页」

1. 写操作全是 **Server Actions**（新建任务、改时间、完成撤回），静态托管没有执行环境；
2. 数据要实时读写数据库，不是打包时生成的 HTML；
3. `/api/chat` 是服务端接口，密钥不能进前端。

`output: 'export'` 会把上述能力全部废掉——只剩一个点不动的壳。

---

## 上线检查

- [ ] Neon 连接串用的是 **pooler** 地址，且带 `sslmode=require`
- [ ] Vercel 的 Build Command 已改成 postgres schema
- [ ] `APP_PASSWORD` 已设置（不设等于任何人拿到链接就能改你的任务）
- [ ] 部署后先用手机流量打开一次，确认不是只在你家 WiFi 能用
- [ ] 本地 `backups/` 定期拷一份到网盘，云库不是绝对保险
