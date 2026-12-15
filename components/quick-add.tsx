"use client";

import { useRef, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { callAction } from "@/lib/client-api";

type ActionState = { ok: boolean; message: string } | null;

export default function QuickAdd() {
  const router = useRouter();
  const [state, setState] = useState<ActionState>(null);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      inputRef.current?.focus();
    }
  }, [state]);

  // V1：任意页面按 N 聚焦快录（输入框内、弹窗打开时不触发）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const fd = new FormData(e.currentTarget);
    setPending(true);
    try {
      const res = await callAction("createTask", {
        title: fd.get("title") ?? "",
        priority: fd.get("priority") ?? 2,
        tags: fd.get("tags") ?? "",
        estimateMin: fd.get("estimateMin") ?? "",
        startTime: fd.get("startTime") ?? "",
      });
      setState({ ok: res.ok, message: res.message });
      if (res.ok) router.refresh();
    } catch (err) {
      setState({ ok: false, message: err instanceof Error ? err.message : "保存失败，稍后再试" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="card p-3">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          name="title"
          className="input min-w-0"
          placeholder="想到什么？一句话写下来，回车就存"
          maxLength={120}
          autoComplete="off"
          aria-label="新任务标题"
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={pending}>
          <Plus size={15} strokeWidth={2} />
          {pending ? "保存中" : "记下"}
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2 text-[12px] muted">
        <label htmlFor="startTime" className="shrink-0">预计开始</label>
        <input
          id="startTime"
          name="startTime"
          type="time"
          className="input !h-7 !w-[104px] text-[12px]"
          title="可留空"
        />
        <label htmlFor="estimateMin" className="shrink-0">用时</label>
        <input
          id="estimateMin"
          name="estimateMin"
          type="number"
          min={5}
          max={600}
          step={5}
          inputMode="numeric"
          placeholder="分钟"
          className="input !h-7 flex-1 min-w-0 text-[12px]"
          title="预计完成所需时间，可留空"
        />
      </div>
      <div className="mt-1.5 flex items-center gap-2 text-[12px] muted">
        <label htmlFor="priority" className="shrink-0">优先级</label>
        <select id="priority" name="priority" defaultValue="2" className="input !h-7 !w-[72px] text-[12px]">
          <option value="1">高</option>
          <option value="2">中</option>
          <option value="3">低</option>
        </select>
        <label htmlFor="tags" className="shrink-0">分类</label>
        <input
          id="tags"
          name="tags"
          list="tag-options"
          className="input !h-7 flex-1 min-w-0 text-[12px]"
          placeholder="课程设计 / 学习…"
          maxLength={16}
        />
        <datalist id="tag-options">
          <option value="课程设计" />
          <option value="学习" />
          <option value="英语" />
          <option value="技能" />
          <option value="生活" />
          <option value="杂务" />
        </datalist>
      </div>
      <p
        className="mt-2 text-[12px]"
        style={{ color: state ? (state.ok ? "var(--ok)" : "var(--danger)") : "transparent" }}
        role="status"
        aria-live="polite"
      >
        {state?.message ?? "占位"}
      </p>
    </form>
  );
}
