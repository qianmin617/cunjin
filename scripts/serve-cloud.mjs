// 云端（WorkBuddy 发布沙箱）启动脚本。
// 注意：重新发布会用本地文件覆盖沙箱里的同名文件（包括 .env 与 prisma/dev.db），
// 所以云端数据库放在沙箱工作区之外（$HOME/cunjin-data/dev.db），重发布不会清掉数据；
// 访问密码通过启动命令传入：node scripts/serve-cloud.mjs <APP_PASSWORD>
import { spawnSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
process.chdir(root);

// 读取项目根 .env 里的某个键（云端发布时 .env 会随源文件一起上传）
function readDotEnv(key) {
  try {
    const text = readFileSync(join(root, ".env"), "utf8");
    const m = text.match(new RegExp("^" + key + "\\s*=\\s*\"?([^\"\\r\\n]*)\"?\\s*$", "m"));
    return m ? m[1] : "";
  } catch {
    return "";
  }
}

// 密码优先取启动参数，其次取环境变量，最后读 .env。
// 三者都没有或为空 → 不启用登录门，打开链接即用。
const pw = process.argv[2] || process.env.APP_PASSWORD || readDotEnv("APP_PASSWORD");
if (pw) {
  process.env.APP_PASSWORD = pw;
} else {
  delete process.env.APP_PASSWORD;
  console.log("[serve-cloud] 未设置 APP_PASSWORD，免登录模式运行");
}
process.env.NODE_ENV = "production";

// 云端数据文件：工作区之外的固定绝对路径，避免被重新发布的源文件覆盖
const isWin = process.platform === "win32";
const dataDir = process.env.CLOUD_DATA_DIR || join(process.env.HOME || "/root", "cunjin-data");
const dbPath = join(dataDir, "dev.db");
if (!isWin) {
  process.env.DATABASE_URL = "file:" + dbPath;
} else {
  process.env.DATABASE_URL ||= "file:./dev.db";
}

const dbFile = isWin ? join(root, "prisma", "dev.db") : dbPath;
const prismaCli = join(root, "node_modules", "prisma", "build", "index.js");
const clientMarker = join(root, "node_modules", ".prisma", "client", "default.js");

// 沙箱安装依赖时没跑 prisma generate，缺客户端就先补生成
if (!existsSync(clientMarker)) {
  console.log("[serve-cloud] 生成 Prisma Client...");
  const g = spawnSync(process.execPath, [prismaCli, "generate", "--schema", "prisma/schema.prisma"], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });
  if (g.status !== 0) {
    console.error("[serve-cloud] prisma generate 失败");
    process.exit(g.status ?? 1);
  }
}

if (!existsSync(dbFile)) {
  console.log("[serve-cloud] 首次启动，初始化 SQLite 表结构...");
  mkdirSync(dirname(dbFile), { recursive: true });
  const r = spawnSync(
    process.execPath,
    [prismaCli, "db", "push", "--skip-generate", "--schema", "prisma/schema.prisma"],
    { cwd: root, stdio: "inherit", env: process.env }
  );
  if (r.status !== 0) {
    console.error("[serve-cloud] 建表失败");
    process.exit(r.status ?? 1);
  }
}

const port = process.env.PORT || "3000";
console.log(`[serve-cloud] 启动服务，端口 ${port}，数据库 ${dbFile}`);
const child = spawn(
  process.execPath,
  [join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "0.0.0.0"],
  { cwd: root, stdio: "inherit", env: process.env }
);
child.on("exit", (code) => process.exit(code ?? 1));
