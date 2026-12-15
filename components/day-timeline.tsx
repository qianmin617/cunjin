"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  GripVertical,
  Lock,
  LockOpen,
  Pencil,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { callAction, type ApiResult } from "@/lib/client-api";

export type BlockDTO = {
  id: string;
  title: string;
  kind: string;
  locked: boolean;
  status: string;
  startHM: string;
  endHM: string;
  minutes: number;
  taskId: string | null;
  taskStatus: string | null;
};

type MenuState = { x: number; y: number; block: BlockDTO } | null;
type DragState = { id: string; startY: number; origStart: number; previewStart: number } | null;

const KIND_OPTIONS = [
  { value: "task", label: "任务" },
  { value: "meet", label: "会议" },
  { value: "break", label: "休息" },
];

function kindLabel(kind: string): string {
  return KIND_OPTIONS.find((k) => k.value === kind)?.label ?? "任务";
}

function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function toHM(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export default function DayTimeline({
  blocks,
  workStart,
  workEnd,
}: {
  blocks: BlockDTO[];
  workStart: number;
  workEnd: number;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState<MenuState>(null);
  const [editing, setEditing] = useState<BlockDTO | null>(null);
  const [drag, setDrag] = useState<DragState>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing]);

  function run(name: string, payload: Record<string, unknown>) {
    setMenu(null);
    startTransition(async () => {
      try {
        const res = await callAction<ApiResult>(name, payload);
        if (!res.ok && res.message) setMsg({ ok: false, text: res.message });
        router.refresh();
      } catch (err) {
        setMsg({ ok: false, text: err instanceof Error ? err.message : "操作失败，请重试" });
      }
    });
  }

  async function saveEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    try {
      await callAction("updateBlock", {
        id: editing.id,
        title: fd.get("title") ?? "",
        start: fd.get("start") ?? "",
        minutes: fd.get("minutes") ?? "",
        kind: fd.get("kind") ?? "task",
        locked: fd.get("locked") === "on",
      });
      setEditing(null);
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "保存失败，请重试" });
    }
  }

  function openMenuAt(x: number, y: number, block: BlockDTO) {
    const width = 188;
    const height = 210;
    setMenu({
      x: Math.min(x, window.innerWidth - width - 8),
      y: Math.min(y, window.innerHeight - height - 8),
      block,
    });
  }

  function clashWith(b: BlockDTO, startMin: number): BlockDTO | null {
    return (
      blocks.find(
        (x) => x.id !== b.id && startMin < toMin(x.endHM) && toMin(x.startHM) < startMin + b.minutes,
      ) ?? null
    );
  }

  function clampStart(b: BlockDTO, raw: number): number {
    const snapped = Math.round(raw / 5) * 5;
    return Math.min(Math.max(snapped, workStart * 60), workEnd * 60 - b.minutes);
  }

  function commitDrag(b: BlockDTO, previewStart: number) {
    const orig = toMin(b.startHM);
    setDrag(null);
    if (previewStart === orig) return;

    const clash = clashWith(b, previewStart);
    if (clash) {
      setMsg({ ok: false, text: `${clash.startHM}–${clash.endHM} 被「${clash.title}」占着，没动` });
      return;
    }

    setMsg(null);
    startTransition(async () => {
      try {
        const res = await callAction<ApiResult>("moveBlock", { blockId: b.id, startMinutes: previewStart });
        setMsg({ ok: res.ok, text: res.message });
        if (res.ok) router.refresh();
      } catch (err) {
        setMsg({ ok: false, text: err instanceof Error ? err.message : "移动失败，请重试" });
      }
    });
  }

  function nudge(b: BlockDTO, deltaMin: number) {
    const next = clampStart(b, toMin(b.startHM) + deltaMin);
    if (next === toMin(b.startHM)) return;
    commitDrag(b, next);
  }

  if (blocks.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-[13px]">今天还没有排任何时间块</p>
        <p className="muted text-[12px] mt-1">把右边任务池里的事排进来，或直接记一条新任务</p>
      </div>
    );
  }

  return (
    <>
      <ol className="flex flex-col gap-2.5">
        {blocks.map((b) => {
          const done = b.taskStatus === "done";
          const dragging = drag?.id === b.id;
          const startMin = dragging ? drag.previewStart : toMin(b.startHM);
          const endMin = startMin + b.minutes;
          const clash = dragging ? clashWith(b, drag.previewStart) : null;
          const moved = dragging && drag.previewStart !== toMin(b.startHM);

          return (
            <li key={b.id} className="block-row">
              <div className="text-[12px] muted pt-2.5 text-right tabular-nums">
                <div style={{ color: dragging ? "var(--accent)" : "var(--ink)" }}>{toHM(startMin)}</div>
                <div style={{ color: dragging ? "var(--accent)" : undefined }}>{toHM(endMin)}</div>
              </div>

              <div
                className="block-body"
                data-kind={b.kind}
                role="button"
                tabIndex={0}
                aria-label={`${b.title}，${b.startHM} 到 ${b.endHM}，回车编辑，右键更多操作`}
                onClick={() => setEditing(b)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openMenuAt(e.clientX, e.clientY, b);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setEditing(b);
                  }
                  if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
                    e.preventDefault();
                    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    openMenuAt(r.left + 24, r.top + 20, b);
                  }
                }}
                style={
                  dragging
                    ? {
                        transform: `translateY(${drag.previewStart - toMin(b.startHM)}px)`,
                        boxShadow: "0 10px 24px rgba(0,0,0,0.18)",
                        zIndex: 5,
                        position: "relative",
                        borderColor: clash ? "var(--danger)" : "var(--accent)",
                        opacity: 0.96,
                      }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium truncate">{b.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} strokeWidth={1.8} />
                        {b.minutes >= 60
                          ? `${Math.floor(b.minutes / 60)} 小时${b.minutes % 60 ? ` ${b.minutes % 60} 分` : ""}`
                          : `${b.minutes} 分钟`}
                      </span>
                      {b.kind === "meet" && <span className="pill pill-drop">会议</span>}
                      {b.kind === "break" && <span className="pill pill-todo">休息</span>}
                      {b.taskId && (
                        <span
                          className={
                            done ? "pill pill-done" : b.taskStatus === "doing" ? "pill pill-doing" : "pill pill-todo"
                          }
                        >
                          {done ? "已完成" : b.taskStatus === "doing" ? "进行中" : "待办"}
                        </span>
                      )}
                      {b.status === "done" && !done && <span className="pill pill-done">已完成</span>}
                      {dragging && moved && (
                        <span className="pill" style={{ color: clash ? "var(--danger)" : "var(--accent)" }}>
                          {clash ? "这个位置被占了" : `${toHM(startMin)}–${toHM(endMin)}`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="btn !h-7 !px-1.5 !text-[11.5px]"
                      style={{ cursor: dragging ? "grabbing" : "grab", touchAction: "none" }}
                      title="按住上下拖动改时间（方向键 ±15 分钟）"
                      aria-label={`拖动调整：${b.title}`}
                      disabled={pending || b.locked}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                        setDrag({
                          id: b.id,
                          startY: e.clientY,
                          origStart: toMin(b.startHM),
                          previewStart: toMin(b.startHM),
                        });
                      }}
                      onPointerMove={(e) => {
                        if (!drag || drag.id !== b.id) return;
                        const next = clampStart(b, drag.origStart + (e.clientY - drag.startY));
                        if (next !== drag.previewStart) setDrag({ ...drag, previewStart: next });
                      }}
                      onPointerUp={() => {
                        if (!drag || drag.id !== b.id) return;
                        commitDrag(b, drag.previewStart);
                      }}
                      onPointerCancel={() => setDrag(null)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          nudge(b, -15);
                        }
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          nudge(b, 15);
                        }
                      }}
                    >
                      <GripVertical size={13} strokeWidth={1.8} />
                    </button>
                    {b.taskId && (
                      <button
                        type="button"
                        className="btn !h-7 !px-2 !text-[11.5px]"
                        disabled={pending}
                        title={done ? "撤回完成（同时回滚这次自动记录的耗时）" : "标记完成（自动记录本次耗时）"}
                        onClick={() =>
                          run("setTaskStatus", { id: b.taskId as string, status: done ? "doing" : "done" })
                        }
                      >
                        {done ? <Undo2 size={13} strokeWidth={1.8} /> : <CheckCircle2 size={13} strokeWidth={1.8} />}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn !h-7 !px-2 !text-[11.5px]"
                      disabled={pending}
                      title={b.locked ? "已锁定，重排时不会移动" : "未锁定，可被重排"}
                      onClick={() => run("lockBlock", { id: b.id, locked: !b.locked })}
                    >
                      {b.locked ? <Lock size={13} strokeWidth={1.8} /> : <LockOpen size={13} strokeWidth={1.8} />}
                    </button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex items-center justify-between gap-2 mt-3">
        <p className="text-[11px] muted">按住左侧手柄上下拖可改时间；点一下改内容，右键更多操作</p>
        {msg && (
          <p
            className="text-[11.5px] shrink-0"
            style={{ color: msg.ok ? "var(--ok)" : "var(--danger)" }}
            role="status"
            aria-live="polite"
          >
            {msg.text}
          </p>
        )}
      </div>

      {menu && (
        <div
          className="ctx-menu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          aria-label="时间块操作"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="ctx-item"
            onClick={() => {
              setEditing(menu.block);
              setMenu(null);
            }}
          >
            <Pencil size={13} strokeWidth={1.8} /> 编辑…
          </button>
          {menu.block.taskId && (
            <button
              type="button"
              role="menuitem"
              className="ctx-item"
              onClick={() =>
                run("setTaskStatus", {
                  id: menu.block.taskId as string,
                  status: menu.block.taskStatus === "done" ? "doing" : "done",
                })
              }
            >
              {menu.block.taskStatus === "done" ? (
                <>
                  <Undo2 size={13} strokeWidth={1.8} /> 撤回完成
                </>
              ) : (
                <>
                  <CheckCircle2 size={13} strokeWidth={1.8} /> 标记完成
                </>
              )}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="ctx-item"
            onClick={() => run("lockBlock", { id: menu.block.id, locked: !menu.block.locked })}
          >
            {menu.block.locked ? (
              <>
                <LockOpen size={13} strokeWidth={1.8} /> 解锁
              </>
            ) : (
              <>
                <Lock size={13} strokeWidth={1.8} /> 锁定
              </>
            )}
          </button>
          <div className="ctx-sep" />
          <button
            type="button"
            role="menuitem"
            className="ctx-item"
            data-danger="true"
            onClick={() => run("removeBlock", { id: menu.block.id })}
          >
            <Trash2 size={13} strokeWidth={1.8} /> 移出今日
          </button>
        </div>
      )}

      {editing && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditing(null);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-label="编辑时间块">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-semibold">编辑时间块</h2>
              <button type="button" className="btn !h-7 !px-2" onClick={() => setEditing(null)} aria-label="关闭">
                <X size={14} strokeWidth={1.8} />
              </button>
            </div>

            <form onSubmit={saveEdit}>
              <input type="hidden" name="id" value={editing.id} />
              <label className="block text-[12.5px] mb-2.5">
                <span className="muted">标题</span>
                <input
                  name="title"
                  className="input mt-1"
                  defaultValue={editing.title}
                  required
                  maxLength={60}
                  autoFocus
                />
              </label>
              <div className="grid grid-cols-2 gap-3 mb-2.5">
                <label className="block text-[12.5px]">
                  <span className="muted">开始</span>
                  <input name="start" type="time" className="input mt-1" defaultValue={editing.startHM} required />
                </label>
                <label className="block text-[12.5px]">
                  <span className="muted">时长（分钟）</span>
                  <input
                    name="minutes"
                    type="number"
                    min={10}
                    max={720}
                    step={5}
                    className="input mt-1"
                    defaultValue={editing.minutes}
                    required
                  />
                </label>
              </div>
              <label className="block text-[12.5px] mb-2.5">
                <span className="muted">类型</span>
                <select name="kind" className="input mt-1" defaultValue={editing.kind}>
                  {KIND_OPTIONS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-[12.5px] mb-4">
                <input type="checkbox" name="locked" defaultChecked={editing.locked} />
                <span>锁定，重排时不要移动它</span>
              </label>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="btn"
                  style={{ color: "var(--danger)" }}
                  onClick={() => {
                    const id = editing.id;
                    setEditing(null);
                    run("removeBlock", { id });
                  }}
                >
                  <Trash2 size={14} strokeWidth={1.8} /> 移出今日
                </button>
                <div className="flex items-center gap-2">
                  <button type="button" className="btn" onClick={() => setEditing(null)}>
                    取消
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={pending}>
                    {pending ? "保存中" : "保存"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
