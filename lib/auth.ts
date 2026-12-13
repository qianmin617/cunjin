import { cookies } from "next/headers";
import { createHash } from "node:crypto";

const COOKIE = "cj_auth";

/** 只有配置了 APP_PASSWORD 才启用登录门；本机使用时不配置，行为完全不变。 */
export const AUTH_ENABLED = Boolean(process.env.APP_PASSWORD);

export function tokenFor(password: string): string {
  return createHash("sha256").update(`cunjin:${password}`).digest("hex").slice(0, 32);
}

export async function isAuthed(): Promise<boolean> {
  if (!AUTH_ENABLED) return true;
  const jar = await cookies();
  return jar.get(COOKIE)?.value === tokenFor(process.env.APP_PASSWORD as string);
}

export async function signIn(password: string): Promise<boolean> {
  if (!AUTH_ENABLED) return true;
  if (password !== process.env.APP_PASSWORD) return false;
  const jar = await cookies();
  jar.set(COOKIE, tokenFor(password), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    secure: process.env.NODE_ENV === "production",
  });
  return true;
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}
