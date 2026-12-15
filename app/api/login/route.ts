import { AUTH_ENABLED, signIn } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!AUTH_ENABLED) {
    return Response.json({ ok: true, message: "" });
  }

  let password = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    password = String(body.password ?? "");
  } catch {
    return Response.json({ ok: false, message: "请求格式有误" }, { status: 400 });
  }

  if (!password) return Response.json({ ok: false, message: "请输入密码" });

  const ok = await signIn(password);
  if (!ok) return Response.json({ ok: false, message: "密码不对" });

  return Response.json({ ok: true, message: "" });
}
