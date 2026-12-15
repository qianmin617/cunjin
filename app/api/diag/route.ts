import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

// 临时诊断路由：排查云端环境变量与启动命令，排查完即删除
export async function GET(req: Request) {
  if (req.headers.get("x-diag") !== "cj-diag-7f3a") {
    return new NextResponse("not found", { status: 404 });
  }
  const cwd = process.cwd();
  const ls = (d: string) => {
    try {
      return fs.readdirSync(d).slice(0, 60);
    } catch (e) {
      return String(e).slice(0, 120);
    }
  };
  const procCmd = (p: string) => {
    try {
      return fs.readFileSync(p, "utf8").replace(/\0/g, " ").slice(0, 300);
    } catch (e) {
      return String(e).slice(0, 80);
    }
  };
  const mask = (v: string | undefined) =>
    v == null ? null : /PASSWORD|KEY|TOKEN/.test(v) ? `set(len=${v.length})` : v;
  const env = Object.fromEntries(
    Object.entries(process.env)
      .filter(([k]) => /^(APP_|DATABASE|AI_|PORT|NODE_ENV|VERCEL|PWD|HOME)/.test(k))
      .map(([k, v]) => [k, mask(v)])
  );
  return NextResponse.json({
    cwd,
    root: ls(cwd),
    scripts: ls(path.join(cwd, "scripts")),
    prismaDir: ls(path.join(cwd, "prisma")),
    dotenvExists: fs.existsSync(path.join(cwd, ".env")),
    dbExists: fs.existsSync(path.join(cwd, "prisma", "dev.db")),
    env,
    self: process.argv.slice(0, 4),
    cmdline1: procCmd("/proc/1/cmdline"),
    cmdlineSelf: procCmd("/proc/self/cmdline"),
  });
}
