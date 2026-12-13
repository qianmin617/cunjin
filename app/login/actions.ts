"use server";

import { redirect } from "next/navigation";
import { AUTH_ENABLED, signIn } from "@/lib/auth";

export type LoginState = { ok: boolean; message: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!AUTH_ENABLED) redirect("/today");

  const password = String(formData.get("password") ?? "");
  if (!password) return { ok: false, message: "请输入密码" };

  const ok = await signIn(password);
  if (!ok) return { ok: false, message: "密码不对" };

  redirect("/today");
}
