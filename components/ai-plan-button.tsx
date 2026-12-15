"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Sparkles, Trash2, X } from "lucide-react";
import type { DraftItem, DraftResult } from "@/lib/actions";
import { callAction, type ApiResult } from "@/lib/client-api";

export default function AiPlanButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [revisionId, setRevisionId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  async function generate() {
    setOpen(true);
    setLoading(true);
    setMsg(null);
    setItems([]);
    setSkipped([]);
    setRevisionId(null);
    setReason("");
    try {
      const res = await callAction<DraftResult>("createDraft");
      if (!res.ok) {
        setMsg({ ok: false, text: res.message });
      } else {
        setItems(res.items);
        setSkipped(res.skipped);
        setRevisionId(res.revisionId);
        setReason(res.reason);
      }
    } catch {
      setMsg({ ok: false, text: "生成失败，稍后再试一次" });
    } finally {
      setLoading(false);
    }
  }

  function confirm() {
    if (!revisionId) return;
    startTransition(async () => {
      try {
        const res = await callAction<ApiResult>("applyDraft", {
          revisionId,
          keepTaskIds: items.map((i) => i.taskId),
        });
        setMsg({ ok: res.ok, text: res.message });
        if (res.ok) {
          setOpen(false);
          setItems([]);
          setRevisionId(null);
          router.refresh();
        }
      } catch (err) {
        setMsg({ ok: false, text: err instanceof Error ? err.message : "排入失败，稍后再试" });
      }
    });
  }

  const total = items.reduce((s, i) => s + i.minutes, 0);

  return (
    <>
      <div className="flex items-center gap-2">
        <button type="button" className="btn !h-7 !px-2 !text-[11.5px]" onClick={generate} disabled={loading}>
          <Sparkles size={13} strokeWidth={1.8} />
          {loading ? "排程中" : "AI 排今天"}
        </button>
        {msg && (
          <span
            className="text-[11.5px]"
            style={{ color: msg.ok ? "var(--ok)" : "var(--danger)" }}
            role="status"
            aria-live="polite"
          >
            {msg.text}
          </span>
        )}
      </div>

      {open && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pending) setOpen(false);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-label="AI 排程草案" style={{ maxWidth: 480 }}>
            <div className="flex items-start justify-between gap-3 mb-1">
              <div>
                <h2 className="text-[15px] font-semibold">AI 排程草案</h2>
                <p className="text-[11.5px] muted mt-0.5">确认之前不会写进日程，你可以逐条删掉</p>
              </div>
              <button
                type="button"
                className="btn !h-7 !px-2"
                onClick={() => setOpen(false)}
                aria-label="关闭"
                disabled={pending}
              >
                <X size={14} strokeWidth={1.8} />
              </button>
            </div>

            {loading && <p className="text-[13px] muted py-8 text-center">正在按截止时间、优先级和现有时间块排…</p>}

            {!loading && msg && !revisionId && (
              <p className="text-[13px] py-6 text-center" style={{ color: "var(--danger)" }}>
                {msg.text}
              </p>
            )}

            {!loading && revisionId && (
              <>
                <p className="text-[12.5px] leading-relaxed mt-2 mb-3" style={{ color: "var(--accent)" }}>
                  {reason}
                </p>

                <ul className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto">
                  {items.map((i) => (
                    <li
                      key={i.taskId}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2"
                      style={{ background: "var(--bg)" }}
                    >
                      <span className="text-[11.5px] tabular-nums shrink-0" style={{ color: "var(--accent)" }}>
                        {i.startHM}–{i.endHM}
                      </span>
                      <span className="text-[12.5px] truncate flex-1">{i.title}</span>
                      <span className="text-[11px] muted shrink-0">{i.minutes} 分</span>
                      <button
                        type="button"
                        className="btn !h-6 !px-1.5 shrink-0"
                        onClick={() => setItems(items.filter((x) => x.taskId !== i.taskId))}
                        aria-label={`移除 ${i.title}`}
                        title="这条不排"
                        disabled={pending}
                      >
                        <Trash2 size={12} strokeWidth={1.8} />
                      </button>
                    </li>
                  ))}
                </ul>

                {skipped.length > 0 && (
                  <p className="text-[11.5px] muted mt-2">今天放不下：{skipped.slice(0, 4).join("、")}{skipped.length > 4 ? " 等" : ""}</p>
                )}

                <div className="flex items-center justify-between gap-2 mt-4">
                  <span className="text-[11.5px] muted">
                    共 {items.length} 件 · {total} 分钟
                  </span>
                  <div className="flex items-center gap-2">
                    <button type="button" className="btn" onClick={() => setOpen(false)} disabled={pending}>
                      取消
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={confirm}
                      disabled={pending || items.length === 0}
                    >
                      <Check size={14} strokeWidth={2} />
                      {pending ? "排入中" : "确认排入"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
