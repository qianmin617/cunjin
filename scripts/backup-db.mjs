// 启动前备份 SQLite：backups/dev-YYYYMMDD-HHMMSS.db，只保留最近 20 份
import { existsSync, mkdirSync, copyFileSync, readdirSync, unlinkSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const db = join(root, "prisma", "dev.db");
const dir = join(root, "backups");

if (!existsSync(db)) {
  console.log("[backup] 未找到 prisma/dev.db，跳过");
  process.exit(0);
}
mkdirSync(dir, { recursive: true });

const d = new Date();
const pad = (n) => String(n).padStart(2, "0");
const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const out = join(dir, `dev-${stamp}.db`);
copyFileSync(db, out);
console.log(`[backup] ${out} (${(statSync(out).size / 1024).toFixed(0)} KB)`);

const files = readdirSync(dir).filter((f) => f.startsWith("dev-") && f.endsWith(".db")).sort();
for (const f of files.slice(0, Math.max(0, files.length - 20))) {
  unlinkSync(join(dir, f));
}
