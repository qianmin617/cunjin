"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, User } from "lucide-react";
import type { ChatMsg } from "@/lib/ai";

const CHIPS = ["今天推进了多久？", "哪一类最耗时？", "估时偏差说明什么？", "明天该怎么排？"];

type Source = "local" | "model";

export default function ReviewChat() {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [source, setSource] = useState<Source>("local");
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || pending) return;
    setFailed(false);
    setInput("");
    const next: ChatMsg[] = [...messages, { role: "user", content: question }];
    setMessages(next);
    setPending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      if (!res.ok) throw new Error("bad status");
      const data = (await res.json()) as { answer: string; source: Source; note?: string };
      setSource(data.source);
      setNote(data.note ?? null);
      setMessages([...next, { role: "assistant", content: data.answer }]);
    } catch {
      setFailed(true);
      setMessages([
        ...next,
        { role: "assistant", content: "这次没取到数据，可能是服务没起来。稍后再问一次。" },
      ]);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Bot size={15} strokeWidth={1.8} />
          <h2 className="h-sec">问问你的数据</h2>
        </div>
        <span className={source === "model" ? "pill pill-done" : "pill pill-todo"}>
          {source === "model" ? "模型回答" : "本地统计"}
        </span>
      </div>

      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label="问答记录"
        className="flex flex-col gap-2.5 overflow-y-auto pr-1"
        style={{ maxHeight: 280 }}
      >
        {messages.length === 0 && !pending && (
          <div className="py-6 text-center">
            <p className="text-[12.5px] muted">
              我只回答你这份数据里的问题：承诺了多少、实际推进多少、哪类最耗时、估时偏不偏。
            </p>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.role === "user" ? "justify-end" : ""}`}>
            {m.role === "assistant" && (
              <span
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                aria-hidden
              >
                <Bot size={13} strokeWidth={1.8} />
              </span>
            )}
            <div
              className="max-w-[76%] rounded-xl px-3 py-2 text-[12.5px] whitespace-pre-wrap"
              style={
                m.role === "user"
                  ? { background: "var(--accent)", color: "#fff" }
                  : { background: "var(--bg)", color: "var(--ink)", border: "0.5px solid var(--line)" }
              }
            >
              {m.content}
            </div>
            {m.role === "user" && (
              <span
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                style={{ background: "var(--bg)", color: "var(--sub)" }}
                aria-hidden
              >
                <User size={13} strokeWidth={1.8} />
              </span>
            )}
          </div>
        ))}

        {pending && (
          <div className="flex gap-2">
            <span
              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
              aria-hidden
            >
              <Bot size={13} strokeWidth={1.8} />
            </span>
            <div className="rounded-xl px-3 py-2 text-[12.5px] muted" style={{ background: "var(--bg)" }}>
              正在算…
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            className="pill"
            style={{ height: 26, cursor: "pointer" }}
            onClick={() => send(c)}
            disabled={pending}
          >
            {c}
          </button>
        ))}
      </div>

      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          ref={inputRef}
          className="input min-w-0"
          placeholder="问一句，比如「哪一类最耗时」"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="向数据提问"
          maxLength={120}
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={pending || !input.trim()}>
          <ArrowUp size={15} strokeWidth={2} />
          发送
        </button>
      </form>

      <p className="mt-2 text-[11px] muted">
        {note ?? "有 AI_API_KEY 时由模型基于统计摘要回答；没配置或调用失败时，用本地统计规则回答，数字同样来自数据库。"}
        {failed && <span style={{ color: "var(--danger)" }}> · 上一次请求失败</span>}
      </p>
    </section>
  );
}
