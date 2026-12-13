"use client";

import { useState } from "react";
import { minutesToHM } from "@/lib/format";

export type ReviewLog = {
  id: string;
  time: string;
  title: string;
  minutes: number;
  note: string;
};

export type ReviewDay = {
  key: string;
  label: string;
  weekday: string;
  planned: number;
  done: number;
  logs: ReviewLog[];
};

export default function ReviewChart({ days }: { days: ReviewDay[] }) {
  const lastWithLogs = [...days].reverse().find((d) => d.logs.length > 0) ?? days[days.length - 1];
  const [selected, setSelected] = useState(lastWithLogs.key);
  const day = days.find((d) => d.key === selected) ?? days[days.length - 1];
  const max = Math.max(...days.map((d) => Math.max(d.planned, d.done)), 60);

  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="h-sec">承诺 vs 实际（近 7 天）</h2>
        <div className="flex items-center gap-3 text-[11px] muted">
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2.5 h-2.5 rounded-sm"
              style={{ background: "color-mix(in srgb, var(--ink) 14%, transparent)" }}
            />
            承诺
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: "var(--accent)" }} />
            实际
          </span>
          <span className="hidden sm:inline">· 点柱子看当天明细</span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-2 h-[160px]" role="group" aria-label="近 7 天承诺与实际">
        {days.map((d) => {
          const active = d.key === selected;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => setSelected(d.key)}
              aria-pressed={active}
              aria-label={`${d.label} ${d.weekday}，承诺 ${d.planned} 分钟，实际 ${d.done} 分钟`}
              className="flex-1 h-full flex flex-col items-center justify-end gap-1 rounded-md px-1 pb-1"
              style={{ background: active ? "var(--accent-soft)" : "transparent" }}
            >
              <div className="flex items-end gap-1 h-full">
                <span
                  className="w-[10px] rounded-t-sm"
                  style={{
                    height: `${Math.max(2, Math.round((d.planned / max) * 100))}%`,
                    background: "color-mix(in srgb, var(--ink) 14%, transparent)",
                  }}
                />
                <span
                  className="w-[10px] rounded-t-sm"
                  style={{
                    height: `${Math.max(2, Math.round((d.done / max) * 100))}%`,
                    background: active ? "var(--accent)" : "color-mix(in srgb, var(--accent) 65%, transparent)",
                  }}
                />
              </div>
              <span className="text-[10.5px]" style={{ color: active ? "var(--accent)" : "var(--sub)" }}>
                {d.weekday}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 pt-3 border-t" style={{ borderColor: "var(--line)" }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[12.5px] font-medium">
            {day.label} {day.weekday}
          </p>
          <p className="text-[11.5px] muted">
            承诺 {minutesToHM(day.planned)} · 实际 {minutesToHM(day.done)}
          </p>
        </div>

        {day.logs.length === 0 ? (
          <p className="text-[12px] muted mt-2">
            {day.planned > 0 ? "这天只排了计划，没有记日志——所以「实际」是 0。" : "这天没有任何安排和记录。"}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5 mt-2">
            {day.logs.map((l) => (
              <li key={l.id} className="flex items-start gap-2 text-[12px]">
                <span className="tabular-nums muted shrink-0 w-[42px]">{l.time}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{l.title}</p>
                  {l.note && <p className="text-[11px] muted truncate">{l.note}</p>}
                </div>
                <span className="tabular-nums muted shrink-0">{l.minutes} 分</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
