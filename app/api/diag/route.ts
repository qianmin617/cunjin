import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

// 临时诊断路由：排查云端环境与数据库，排查完即删除
export async function GET(req: Request) {
  if (req.headers.get("x-diag") !== "cj-diag-7f3a") {
    return new NextResponse("not found", { status: 404 });
  }
  const cwd = process.cwd();
  const mask = (v: string | undefined) =>
    v == null ? null : /PASSWORD|KEY|TOKEN/.test(v) ? `set(len=${v.length})` : v;
  const env = Object.fromEntries(
    Object.entries(process.env)
      .filter(([k]) => /^(APP_|DATABASE|AI_|PORT|NODE_ENV|PWD|HOME)/.test(k))
      .map(([k, v]) => [k, mask(v)])
  );

  let dbCheck: unknown;
  try {
    const { prisma } = await import("@/lib/db");
    const users = await prisma.user.count();
    const tasks = await prisma.task.count();
    dbCheck = { ok: true, users, tasks };
  } catch (e) {
    dbCheck = { ok: false, err: String(e).slice(0, 600) };
  }

  const logs: Record<string, string> = {};
  for (const f of [".sites-app.log", ".sites-app.err.log", "app.log", "server.log"]) {
    try {
      const p = path.join(cwd, f);
      if (fs.existsSync(p)) logs[f] = fs.readFileSync(p, "utf8").slice(-1500);
    } catch {}
  }

  let cleanup: unknown = null;
  const url = new URL(req.url);
  if (url.searchParams.get("clean") === "1") {
    try {
      const { prisma } = await import("@/lib/db");
      const rows = await prisma.task.findMany({ where: { title: { startsWith: "云端验证" } }, select: { id: true } });
      const ids = rows.map((r) => r.id);
      await prisma.taskLog.deleteMany({ where: { taskId: { in: ids } } });
      await prisma.scheduleBlock.deleteMany({ where: { taskId: { in: ids } } });
      await prisma.activity.deleteMany({ where: { refId: { in: ids } } });
      await prisma.task.deleteMany({ where: { id: { in: ids } } });
      cleanup = { removed: ids.length, tasksLeft: await prisma.task.count() };
    } catch (e) {
      cleanup = { err: String(e).slice(0, 300) };
    }
  }

  return NextResponse.json({
    env,
    dataDirExists: fs.existsSync("/root/cunjin-data"),
    dbFileExists: fs.existsSync("/root/cunjin-data/dev.db"),
    dbCheck,
    logs,
    cleanup,
  });
}
