"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJson } from "@/lib/client-api";

type LoginState = { ok: boolean; message: string };

export default function LoginForm() {
  const router = useRouter();
  const [state, setState] = useState<LoginState>({ ok: true, message: "" });
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password") ?? "");
    setPending(true);
    try {
      const res = await postJson<LoginState>("/api/login", { password });
      if (!res.ok) {
        setState({ ok: false, message: res.message || "密码不对" });
        return;
      }
      router.replace("/today");
      router.refresh();
    } catch (err) {
      setState({ ok: false, message: err instanceof Error ? err.message : "验证失败，稍后再试" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card p-6 w-full max-w-[360px]">
      <h1 className="text-[18px] font-semibold">「寸进」</h1>
      <p className="muted text-[12.5px] mt-1 mb-5">输入访问密码继续</p>
      <label htmlFor="password" className="text-[12.5px] muted">
        密码
      </label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        autoFocus
        className="input mt-1"
        placeholder="APP_PASSWORD"
      />
      {!state.ok && state.message && (
        <p className="text-[12px] mt-2" style={{ color: "var(--danger)" }} role="alert">
          {state.message}
        </p>
      )}
      <button className="btn mt-4 w-full" type="submit" disabled={pending}>
        {pending ? "验证中…" : "进入"}
      </button>
      <p className="text-[11px] muted mt-4 leading-relaxed">
        密码由部署时配置的环境变量 APP_PASSWORD 决定，服务端校验，30 天内免登录。
      </p>
    </form>
  );
}
