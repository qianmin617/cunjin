// 云端（WorkBuddy 发布沙箱）启动脚本。
// 发布工具只上传 git 已提交的文件，.env 不会上传，所以访问密码通过启动命令传入：
//   node scripts/serve-cloud.mjs <APP_PASSWORD>
// 数据用沙箱内的 SQLite 文件（prisma/dev.db），首次启动时自动建表。
import { spawnSync, spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
process.chdir(root);

const pw = process.argv[2] || process.env.APP_PASSWORD;
if (!pw) {
  console.error("[serve-cloud] 缺少 APP_PASSWORD：请用 node scripts/serve-cloud.mjs <password> 启动");
  process.exit(1);
}
process.env.APP_PASSWORD = pw;
process.env.DATABASE_URL ||= "file:./dev.db";
// 云端一律按生产模式跑
process.env.NODE_ENV = "production";

const dbFile = join(root, "prisma", "dev.db");
if (!existsSync(dbFile)) {
  console.log("[serve-cloud] 首次启动，初始化 SQLite 表结构...");
  mkdirSync(dirname(dbFile), { recursive: true });
  const r = spawnSync(
    process.execPath,
    [join(root, "node_modules", "prisma", "build", "index.js"), "db", "push", "--skip-generate", "--schema", "prisma/schema.prisma"],
    { cwd: root, stdio: "inherit", env: process.env }
  );
  if (r.status !== 0) {
    console.error("[serve-cloud] 建表失败");
    process.exit(r.status ?? 1);
  }
}

const port = process.env.PORT || "3000";
console.log(`[serve-cloud] 启动服务，端口 ${port}`);
const child = spawn(
  process.execPath,
  [join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "0.0.0.0"],
  { cwd: root, stdio: "inherit", env: process.env }
);
child.on("exit", (code) => process.exit(code ?? 1));
