"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { callAction, type ApiResult } from "@/lib/client-api";
import { estimateText, priorityColor, priorityLabel } from "@/lib/format";

export type BacklogItem = {
  id: string;
  title: string;
  priority: number;
  estimateMin: number | null;
  startHM: string | null;
  tags: string;
};

export default function BacklogList({ items, total }: { items: BacklogItem[]; total: number }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();

  function schedule(id: string) {
    setPendingId(id);
    setMsg(null);
    startTransition(async () => {
      try {
        const res = await callAction<ApiResult>("scheduleTask", { taskId: id });
        setMsg({ ok: res.ok, text: res.message });
        if (res.ok) router.refresh();
      } catch (err) {
        setMsg({ ok: false, text: err instanceof Error ? err.message : "排入失败，稍后再试" });
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <section className="card p-3">
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="h-sec">顺延池（未排进今天）</h2>
        <span className="text-[11.5px] muted">{total} 项</span>
      </div>

      {items.length === 0 ? (
        <p className="text-[12.5px] muted py-3">清空了，挺好。</p>
      ) : (
        <ul
          className="flex flex-col divide-y overflow-y-auto"
          style={{ borderColor: "var(--line)", maxHeight: 320 }}
        >
          {items.map((t) => (
            <li key={t.id} className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12.5px] truncate">{t.title}</p>
                <div className="flex items-center gap-1.5 mt-0.5 text-[11px] muted">
                  <span style={{ color: priorityColor(t.priority) }}>{priorityLabel(t.priority)}</span>
                  <span>·</span>
                  <span>{estimateText(t.estimateMin)}</span>
                  {t.startHM && (
                    <>
                      <span>·</span>
                      <span>{t.startHM} 开始</span>
                    </>
                  )}
                  {t.tags && <span className="truncate">· {t.tags}</span>}
                </div>
              </div>
              <button
                type="button"
                className="btn !h-7 !px-2 shrink-0 !text-[11.5px]"
                onClick={() => schedule(t.id)}
                disabled={pendingId !== null}
                title="按预计开始时间排进今天"
              >
                <CalendarPlus size={13} strokeWidth={1.8} />
                {pendingId === t.id ? "排入中" : "排进今天"}
              </button>
            </li>
          ))}
        </ul>
      )}

      {total > 5 && (
        <p className="text-[10.5px] muted mt-1.5">列表可滚动 · 共 {total} 项</p>
      )}

      {msg && (
        <p
          className="text-[11.5px] mt-2"
          style={{ color: msg.ok ? "var(--ok)" : "var(--danger)" }}
          role="status"
          aria-live="polite"
        >
          {msg.text}
        </p>
      )}

      <p className="text-[11px] muted mt-2 pt-2 border-t" style={{ borderColor: "var(--line)" }}>
        排入时优先用预计开始时间，撞上已有时间块就顺到下一个空档；没填就从现在开始找。
      </p>
    </section>
  );
}
