// 客户端统一调用服务端动作（JSON POST）。
// 不用 React Server Action：云端 WAF 会拦截 multipart 正文里的 "$"，
// 而 Server Action 的表单协议正文必然带 $ACTION_REF 等字段，会被挡成 403。
export async function postJson<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
    cache: "no-store",
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // 非 JSON 响应（例如网关错误页）
  }
  if (!res.ok) {
    const msg =
      (data as { message?: string; error?: string } | null)?.message ||
      (data as { error?: string } | null)?.error ||
      `请求失败（${res.status}）`;
    throw new Error(msg);
  }
  return data as T;
}

export type ApiResult = { ok: boolean; message: string };

/** 调用一个服务端动作：POST /api/do { name, payload } */
export function callAction<T = ApiResult>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  return postJson<T>("/api/do", { name, payload });
}
