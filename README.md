# 寸进 · 任务与日程工作台

《计算与人工智能基础 A》课程设计 — 期末大作业工程（当前阶段：P0 骨架）

一句话：给"一个人、一天"用的工作台。早上把任务排进时间块，白天用日志记录真实推进，晚上拿真实数据校准明天的计划。AI 只出草案，落库必须人确认。

## 日常使用：双击 `start-prod.bat`

生产模式启动（不是开发模式），浏览器自动打开 `http://localhost:3000`；同一 WiFi 下手机访问
`http://<本机内网IP>:3000`。每次启动会自动把数据库备份到 `backups/`（保留最近 20 份），
主数据在 `prisma/dev.db`。

页面按请求实时读库（`force-dynamic`），不会出现"第二天打开还是昨天"的情况。

### 访问密码（当前为免登录模式）

`.env` 的 `APP_PASSWORD` 留空 = **不启用登录门，打开链接即用**（当前线上和本机都是这个状态）。
想重新加锁：在 `.env` 填 `APP_PASSWORD="你的密码"`，本机重启、云端重新发布（`node scripts/serve-cloud.mjs` 启动，密码自动读取）。

## 云端（WorkBuddy 内置发布，开机能用、关电脑也能用）

线上地址由「发布为应用」生成（带 `?sharecode=...`，缺了会被网关 403）。要更新线上：

```bash
cd cunjin
npm run build:safe      # 必须在本地构建，发布工具不会在云端构建
```

然后让助手重新发布，启动命令为 `node scripts/serve-cloud.mjs`（密码自动从 `.env` 读取，不要写进命令）。

几个云端约束（踩过的坑）：

- **数据库**：云端用沙箱里的 SQLite，放在 `$HOME/cunjin-data/dev.db`（工作区之外），重新发布不会清掉；本机 `prisma/dev.db` 与云端库互相独立。
- **不要用 Server Action 表单**：托管网关 WAF 会拦截 `multipart/form-data` 正文里的 `$`，而 Next Server Action 的表单协议必带 `$ACTION_*` 字段（403）。所有写操作都走 `POST /api/do`（JSON，逻辑仍在 `lib/actions.ts`），登录走 `POST /api/login`。
- **首次启动**：`scripts/serve-cloud.mjs` 会补 `prisma generate`、缺库时 `db push`、空库首次访问自动建默认用户。
- `next.config.ts` 的 `allowedOrigins` 放行了 `*.app.workbuddy.host`。

想换 Vercel 等别的托管，见 **[DEPLOY.md](DEPLOY.md)**。

## 开发

```bash
cd cunjin
npm install          # 首次
npx prisma db push   # 建表（已执行过可跳过）
npm run db:seed      # 灌演示数据（会清空并重建，日常使用别跑）
npm run dev -- --port 3210
```

打开 http://localhost:3210 （会自动跳到 `/today`）

## 目录

```
app/
  layout.tsx            根布局（主题脚本、深浅色防闪烁）
  (app)/layout.tsx      应用外壳（侧栏 + 顶栏）
  (app)/today           今日：容量条 + 时间轴 + 顺延池 + 快录 + 今日日志
  (app)/tasks           任务池：进行中 / 待办 / 已完成 三组
  (app)/week            周视图：7 列 × 8:00–22:00 网格，锁定块带锁图标
  (app)/review          复盘：承诺 vs 实际柱图、估时偏差、日志明细
  (app)/settings        设置：时间轴显示时段、AI 状态、表计数
  not-found.tsx         404 兜底
components/             nav、theme-toggle、quick-add、day-timeline、backlog-list、soft-limit-notice、review-chat
lib/
  db.ts                 Prisma 单例
  queries.ts            读侧聚合（今日 / 本周 / 近 7 天 / 分类归档 / 活动）
  actions.ts            写侧 Server Actions（新建、改状态、完成/撤回、锁定）
  activity.ts           使用情况自动记录 + 分类归属
  ai.ts                 统计摘要、本地问答规则、模型调用
  format.ts             时间与标签格式化
app/api/chat/route.ts   复盘问答接口（模型优先，失败回落本地）
components/review-chat.tsx  复盘页问答面板
prisma/
  schema.prisma         7 张表：User / Task / TaskLog / ScheduleBlock / PlanRevision / Insight / Activity
  seed.ts               9 条任务、19 个时间块、11 条日志、10 条活动记录
scripts/
  smoke.mjs             E2E 冒烟（Playwright + 本机 Edge，18 项，自带锚点块并自动清理）
  verify-interact.mjs   交互专项（编辑弹窗、右键菜单、8 小时提醒、键盘）
  verify-schedule.mjs   排程专项（按预计开始排入、撞块顺延、防重复）
  verify-quickadd.mjs   表单专项（两项可留空、未估时、越界拦截）
  verify-draft.mjs      AI 草案专项（生成、不落库、逐条删、确认后落库）
  verify-drag.mjs       拖拽专项（拖动生效、撞块拒绝、键盘微调、刷新保留）
  verify-review.mjs     复盘下钻专项（点柱子切日期、空态、明细含时间与分钟）
  fixture.mjs           测试夹具（create / tasks / one / draft / drag / clean）
  shots.mjs             生成截图到 shots/
lib/config.ts           底层设定：8 小时软上限、块时长上下限
```

## 已经能用的（P0 + 部分 P1）

- 新建任务（标题必填；**预计开始时间、预计完成所需时间都可留空**；优先级、分类），校验失败给中文提示，成功有反馈文案
- 预计时间留空时显示「未估时」，不替用户编一个 30 分钟；这类任务也不进入估时偏差统计
- 任务状态流转：待办 → 进行中 → 已完成，**已完成可撤回**
- 完成时自动生成一条「实际耗时」日志（按时间块起止计算），撤回时连日志与块状态一起回滚——数字不会虚高
- **AI 排程草案**：点「AI 排今天」→ 算法按截止/优先级/现有块排出一份草案 → 弹窗里逐条删改 → 确认才写库；确认前 `ScheduleBlock` 无变化
- **一键排入今日**：顺延池每条都有「排进今天」，优先落在「预计开始时间」；撞上已有时间块就顺到下一个空档；时长用「预计完成所需时间」，没填按 30 分钟占位；同一任务不会重复排入
- 今日进度条：**实际（进度日志合计）/ 承诺（时间块合计）**，兑现后变绿；不再有「可用时间 / 容量」概念
- **拖拽改时间**：每个时间块左侧有拖拽手柄，按住上下拖（1px = 1 分钟，吸附 5 分钟）；拖到被占用的位置会变红并拒绝；锁定块不可拖；键盘 ↑/↓ 微调 15 分钟
- **时间块可交互**：左键点击打开编辑弹窗（标题 / 开始时间 / 时长 / 类型 / 锁定），保存即改
- **右键菜单**：编辑、标记完成或撤回、锁定或解锁、移出今日；键盘 `Enter` 打开编辑，`Shift+F10` 打开菜单
- **超过 8 小时的温和提醒**：`lib/config.ts` 的 `DAILY_PLAN_SOFT_LIMIT_MIN`，今日页顶部出现可关闭的琥珀色提示，并给一个「顺延最低优先级的一项」按钮（只提醒、不拦）
- 时间块锁定 / 解锁（锁定语义已落到数据层，P2 重排会尊重它）
- **后台自动记录**：新建 / 开始 / 完成 / 撤回 / 锁定都会写一条 `Activity`，并按任务分类归档
- **复盘图表下钻**：点任意一天的柱子，下方展开当天的日志明细（时间、任务、分钟、备注）；空白日会说明「只排了计划、没记日志」
- **复盘页分类归档**：每类近 7 天实际耗时、任务数、完成数、估时偏差
- **复盘页 AI 问答**：可问「今天推进多久 / 哪类最耗时 / 估时偏差说明什么 / 明天怎么排」
- 深浅色主题、移动端布局、404 兜底、每页数据来自真实 SQLite（不是假数据）
- 冒烟测试 18 项全通过

## AI 问答的两种模式

| 条件 | 行为 | 界面标识 |
|---|---|---|
| 配置了 `AI_API_KEY` | 服务端把「统计摘要」交给模型（OpenAI 兼容接口），带 20 秒超时 | 模型回答 |
| 没配 Key / 调用失败 / 超时 | 用本地统计规则回答，数字同样来自数据库 | 本地统计 |

环境变量（`.env`）：

```
AI_API_KEY=        # 留空则走本地统计模式
AI_BASE_URL=https://api.deepseek.com/v1
AI_MODEL=deepseek-chat
```

两种模式共用同一份统计摘要（`lib/ai.ts` 的 `digestText`），所以答案口径一致，模型只负责组织语言，不负责算数。

排程草案同理：**落位由算法决定**（时段、已有块、时长、截止优先），模型只写一句取舍说明；
没有 Key 时用模板文案，排出来的草案完全一样。草案存 `PlanRevision`，`approvedAt` 为空即未确认。

## 还没做的（下一步）

| 步骤 | 内容 |
|---|---|
| 第 5 步 | 任务页筛选、子任务、行内编辑、分类筛选 |
| 第 6 步 | 拖拽排程、冲突检测、容量校验拦排、顺延池回收、手动计时与日志录入、设置项保存 |
| 第 7 步 | AI：口语解析建任务、排程草案（PlanRevision + 确认通道）、偏差重排、日终结语 |
| 第 8 步 | 复盘图表下钻、导入导出、键盘可达、错误边界 |
| 第 9 步 | 部署（Vercel）+ 域名 + 3 分钟演示脚本 |

## 已知环境限制

本机沙箱会拦截 `next build` 收尾阶段对 `.next/trace` 的写入，报 `EPERM`，导致构建无法产出 `BUILD_ID`。
它不影响 `next dev` 与运行时——所有页面与冒烟测试均通过，`npx tsc --noEmit` 零错误。
上线时由 Vercel / 本机非沙箱环境执行 `npm run build` 即可。

## 接口约定（开发时不要破坏）

- `Task.status`: `todo | doing | done | dropped`
- `Task.estimateMin` 与 `Task.expectedStartAt` 均可为 null；偏差统计只算两者齐全的任务
- `ScheduleBlock.kind`: `task | meet | break`；`locked` 为真的块任何重排都不得移动
- `PlanRevision.payload` 存整份草案 JSON；`approvedAt` 为空表示未确认，未确认不写 `ScheduleBlock`
- 进度与偏差一律由 `TaskLog` 聚合，不在 `Task` 上另存"完成百分比"
- `TaskLog.auto = true` 表示由「标记完成」自动生成，撤回时必须一并删除（否则复盘数字虚高）
- `Activity` 只追加、不修改，作为"用户使用情况"的原始档案；分类取自 `Task.tags` 的第一段

## 测试

```bash
npm run dev -- --port 3210     # 另开一个终端
node scripts/smoke.mjs         # 需要本机安装 Edge
```

覆盖：今日页加载、新建任务、新建后反馈、刷新后落库、任务池可见、状态流转、周视图、
复盘指标、设置页、404 兜底、移动端无横向滚动。
