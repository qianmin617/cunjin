import { Lock } from "lucide-react";
import { hm, weekday } from "@/lib/format";
import { getCurrentUser, getWeek } from "@/lib/queries";

// 个人日常使用：每次请求实时读库，避免构建时的快照把日期和数据写死
export const dynamic = "force-dynamic";

const START_HOUR = 8;
const END_HOUR = 22;
const PX_PER_HOUR = 40;
const GRID_HEIGHT = (END_HOUR - START_HOUR) * PX_PER_HOUR;

const HOUR_LINES = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
const HOUR_LABELS = Array.from({ length: (END_HOUR - START_HOUR) / 2 + 1 }, (_, i) => START_HOUR + i * 2);

export default async function WeekPage() {
  const user = await getCurrentUser();
  const { monday, blocks } = await getWeek(user.id);

  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86400000));
  const todayKey = new Date().toDateString();

  return (
    <div className="mx-auto max-w-[1180px]">
      <header className="flex flex-wrap items-end justify-between gap-3 mt-2 mb-5">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight">本周日程</h1>
          <p className="muted text-[12.5px] mt-1">
            {monday.getMonth() + 1} 月 {monday.getDate()} 日起 · 共 {blocks.length} 个时间块
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11.5px] muted">
          <span className="inline-flex items-center gap-1">
            <Lock size={12} strokeWidth={1.8} /> 已锁定，重排时不动
          </span>
        </div>
      </header>

      <div className="card overflow-x-auto p-3">
        <div className="min-w-[820px]">
          <div className="grid grid-cols-[46px_repeat(7,1fr)] border-b" style={{ borderColor: "var(--line)" }}>
            <div />
            {days.map((d) => (
              <div
                key={d.toISOString()}
                className="px-2 py-1.5 text-center border-l"
                style={{
                  borderColor: "var(--line)",
                  background: d.toDateString() === todayKey ? "var(--accent-soft)" : "transparent",
                }}
              >
                <div className="text-[11px] muted leading-tight">{weekday(d)}</div>
                <div className="text-[13px] font-medium tabular-nums leading-tight">{d.getDate()}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-[46px_repeat(7,1fr)]" style={{ height: GRID_HEIGHT }}>
            <div className="relative">
              {HOUR_LABELS.map((h) => (
                <div
                  key={h}
                  className="absolute right-2 -translate-y-1/2 text-[10.5px] muted tabular-nums"
                  style={{ top: (h - START_HOUR) * PX_PER_HOUR }}
                >
                  {h}:00
                </div>
              ))}
            </div>

            {days.map((d) => {
              const dayBlocks = blocks.filter((b) => b.startAt.toDateString() === d.toDateString());
              return (
                <div
                  key={d.toISOString()}
                  className="relative border-l"
                  style={{
                    borderColor: "var(--line)",
                    background: d.toDateString() === todayKey ? "color-mix(in srgb, var(--accent) 4%, transparent)" : "transparent",
                  }}
                >
                  {HOUR_LINES.map((h, idx) => (
                    <div
                      key={h}
                      className="absolute left-0 right-0 border-t"
                      style={{ top: idx * PX_PER_HOUR, borderColor: "var(--line)", opacity: 0.7 }}
                    />
                  ))}
                  {dayBlocks.map((b) => {
                    const startMin = (b.startAt.getHours() - START_HOUR) * 60 + b.startAt.getMinutes();
                    const lenMin = (b.endAt.getTime() - b.startAt.getTime()) / 60000;
                    const top = Math.max(0, (startMin / 60) * PX_PER_HOUR);
                    const height = Math.max(20, (lenMin / 60) * PX_PER_HOUR);
                    const compact = height < 34;
                    const bg = b.kind === "meet" ? "var(--warn-soft)" : b.kind === "break" ? "var(--bg)" : "var(--accent-soft)";
                    const fg = b.kind === "meet" ? "var(--warn)" : b.kind === "break" ? "var(--sub)" : "var(--accent)";
                    return (
                      <div
                        key={b.id}
                        className="absolute left-1 right-1 rounded-[5px] px-1.5 overflow-hidden text-[10.5px] leading-tight"
                        style={{
                          top,
                          height,
                          background: bg,
                          color: fg,
                          border: `0.5px solid ${fg}33`,
                          paddingTop: compact ? 3 : 4,
                        }}
                        title={`${hm(b.startAt)}–${hm(b.endAt)} ${b.title}`}
                      >
                        <div className="flex items-center gap-1">
                          {b.locked && <Lock size={9} strokeWidth={2} className="shrink-0" />}
                          <span className="truncate font-medium">{b.title}</span>
                        </div>
                        {!compact && (
                          <div className="opacity-75 tabular-nums">
                            {hm(b.startAt)}–{hm(b.endAt)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-[11.5px] muted mt-3">
        当前为只读周视图（P0）。拖拽改时间与冲突提示在第 6 步接入；锁定块带锁图标，届时不会被重排移动。
      </p>
    </div>
  );
}
