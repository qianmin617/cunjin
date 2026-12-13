import AiPlanButton from "@/components/ai-plan-button";
import BacklogList from "@/components/backlog-list";
import DayTimeline from "@/components/day-timeline";
import QuickAdd from "@/components/quick-add";
import SoftLimitNotice from "@/components/soft-limit-notice";
import { DAILY_PLAN_SOFT_LIMIT_MIN } from "@/lib/config";
import { dateLabel, hm } from "@/lib/format";
import { getCurrentUser, getToday } from "@/lib/queries";

// 个人日常使用：每次请求实时读库，避免构建时的快照把日期和数据写死
export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const user = await getCurrentUser();
  const { blocks, tasks, logs, start } = await getToday(user.id);

  const committed = Math.round(
    blocks.filter((b) => b.kind === "task").reduce((s, b) => s + (b.endAt.getTime() - b.startAt.getTime()) / 60000, 0),
  );
  const actual = logs.reduce((s, l) => s + l.minutes, 0);
  const ratio = committed > 0 ? Math.min(100, Math.round((actual / committed) * 100)) : 0;
  const gap = committed - actual;
  const met = committed > 0 && gap <= 0;

  const scheduledTaskIds = new Set(blocks.map((b) => b.taskId).filter(Boolean) as string[]);
  const backlog = tasks.filter(
    (t) => t.status !== "done" && t.status !== "dropped" && !scheduledTaskIds.has(t.id),
  );

  return (
    <div className="mx-auto max-w-[1080px]">
      <header className="flex flex-wrap items-end justify-between gap-3 mt-2 mb-5">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight">{dateLabel(start)}</h1>
          <p className="muted text-[12.5px] mt-1">
            {user.name}，今天排了 {blocks.length} 个时间块，可推进 {blocks.filter((b) => b.kind === "task").length} 项任务
          </p>
        </div>
        <div className="card px-4 py-3 min-w-[240px]">
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="muted">今日实际 / 承诺</span>
            <span className="font-medium tabular-nums">
              {actual} / {committed} 分钟
            </span>
          </div>
          <div className="bar mt-2">
            <i style={{ width: `${ratio}%`, background: met ? "var(--ok)" : "var(--accent)" }} />
          </div>
          <p className="text-[11.5px] mt-1.5" style={{ color: met ? "var(--ok)" : "var(--sub)" }}>
            {committed === 0
              ? "今天还没排任务块，先排一件再说"
              : actual === 0
                ? "还没开始记；点时间块上的完成按钮会自动记一笔"
                : gap > 0
                  ? `完成 ${ratio}%，还差 ${gap} 分钟`
                  : `已兑现承诺，超出 ${Math.abs(gap)} 分钟`}
          </p>
        </div>
      </header>

      <SoftLimitNotice committed={committed} limit={DAILY_PLAN_SOFT_LIMIT_MIN} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="h-sec shrink-0">今日时间轴</h2>
            <div className="flex items-center gap-2">
              {user.aiEnabled && <AiPlanButton />}
              <span className="text-[11.5px] muted">
                {hm(new Date(new Date().setHours(user.workStart, 0)))} — {hm(new Date(new Date().setHours(user.workEnd, 0)))}
              </span>
            </div>
          </div>

          <DayTimeline
            workStart={user.workStart}
            workEnd={user.workEnd}
            blocks={blocks.map((b) => ({
              id: b.id,
              title: b.title,
              kind: b.kind,
              locked: b.locked,
              status: b.status,
              startHM: hm(b.startAt),
              endHM: hm(b.endAt),
              minutes: Math.round((b.endAt.getTime() - b.startAt.getTime()) / 60000),
              taskId: b.taskId,
              taskStatus: b.task?.status ?? null,
            }))}
          />
        </section>

        <div className="flex flex-col gap-4">
          <section>
            <h2 className="h-sec mb-2">快速记一条</h2>
            <QuickAdd />
          </section>

          <BacklogList
            total={backlog.length}
            items={backlog.map((t) => ({
              id: t.id,
              title: t.title,
              priority: t.priority,
              estimateMin: t.estimateMin,
              startHM: t.expectedStartAt ? hm(t.expectedStartAt) : null,
              tags: t.tags,
            }))}
          />

          <section className="card p-3">
            <h2 className="h-sec mb-2">今天记下的</h2>
            {logs.length === 0 ? (
              <p className="text-[12.5px] muted py-2">还没有进度日志</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {logs.slice(0, 3).map((l) => (
                  <li key={l.id} className="text-[12px]">
                    <div className="flex items-center gap-1.5">
                      <span className="tabular-nums muted">{hm(l.startedAt)}</span>
                      <span className="truncate">{l.task.title}</span>
                      <span className="ml-auto shrink-0 muted tabular-nums">{l.minutes} 分</span>
                    </div>
                    <p className="muted truncate">{l.progressNote}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
