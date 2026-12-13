"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

const initial: LoginState = { ok: true, message: "" };

export default function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initial);

  return (
    <form action={formAction} className="card p-6 w-full max-w-[360px]">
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
