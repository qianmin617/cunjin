import Link from "next/link";
import ReviewChart from "@/components/review-chart";
import ReviewChat from "@/components/review-chat";
import { ACTIVITY_LABEL, type ActivityType } from "@/lib/activity";
import { prisma } from "@/lib/db";
import { getCurrentUser, getReview } from "@/lib/queries";
import { hm, minutesToHM, weekday } from "@/lib/format";

// 个人日常使用：每次请求实时读库，避免构建时的快照把日期和数据写死
export const dynamic = "force-dynamic";

const TYPE_STYLE: Record<string, string> = {
  "task.create": "pill",
  "task.start": "pill pill-doing",
  "task.done": "pill pill-done",
  "task.revert": "pill pill-drop",
  "task.drop": "pill pill-drop",
  "block.lock": "pill pill-todo",
};

export default async function ReviewPage() {
  const user = await getCurrentUser();
  const { days, logs, bias, totalPlanned, totalDone, categories, activities } = await getReview(user.id);
  const insight = await prisma.insight.findFirst({
    where: { userId: user.id, period: "day" },
    orderBy: { startDate: "desc" },
  });

  const rate = totalPlanned > 0 ? Math.round((totalDone / totalPlanned) * 100) : 0;
  const catMax = Math.max(...categories.map((c) => c.minutes), 1);

  const cards = [
    { label: "近 7 天承诺", value: minutesToHM(totalPlanned), hint: "所有时间块合计" },
    { label: "近 7 天实际推进", value: minutesToHM(totalDone), hint: "来自进度日志，非估算" },
    { label: "估时偏差中位数", value: `× ${bias}`, hint: bias > 1 ? "你偏乐观，排程应上调" : "估得比较准" },
    { label: "推进 / 承诺", value: `${rate}%`, hint: "这个数比「完成率」诚实" },
  ];

  return (
    <div className="mx-auto max-w-[980px]">
      <header className="mt-2 mb-5">
        <h1 className="text-[22px] font-semibold leading-tight">复盘</h1>
        <p className="muted text-[12.5px] mt-1">
          只有日志记下来的分钟数才算「实际」，摆上日程的时间块只算「承诺」
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-4">
        {cards.map((c) => (
          <div key={c.label} className="card px-4 py-3">
            <p className="text-[11.5px] muted">{c.label}</p>
            <p className="text-[19px] font-semibold mt-1 tabular-nums">{c.value}</p>
            <p className="text-[11px] muted mt-0.5">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="mb-4">
        <ReviewChart
          days={days.map((d) => ({
            key: d.date.toISOString(),
            label: `${d.date.getMonth() + 1}/${d.date.getDate()}`,
            weekday: weekday(d.date),
            planned: d.planned,
            done: d.done,
            logs: d.logs,
          }))}
        />
      </div>

      <div className="mb-4">
        <ReviewChat />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="h-sec">分类归档</h2>
            <span className="text-[11px] muted">按任务「分类」自动归档</span>
          </div>
          {categories.length === 0 ? (
            <p className="text-[12.5px] muted py-3">还没有分类数据。</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {categories.map((c) => (
                <li key={c.category}>
                  <div className="flex items-baseline justify-between text-[12.5px]">
                    <span className="truncate">{c.category}</span>
                    <span className="tabular-nums muted shrink-0 ml-2">{minutesToHM(c.minutes)}</span>
                  </div>
                  <div className="bar mt-1.5" style={{ height: 6 }}>
                    <i style={{ width: `${Math.max(3, Math.round((c.minutes / catMax) * 100))}%` }} />
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] muted">
                    <span>
                      任务 {c.tasks} 个 · 完成 {c.done}
                    </span>
                    {c.bias > 0 && (
                      <span style={{ color: c.bias > 1.2 ? "var(--danger)" : "var(--sub)" }}>
                        · 偏差 ×{c.bias}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] muted mt-3 pt-2 border-t" style={{ borderColor: "var(--line)" }}>
            没有填分类的任务统一归到「未分类」；在「今日」录入时填一个分类即可分开统计。
          </p>
        </section>

        <section className="card p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="h-sec">AI 日结</h2>
            <span className="pill pill-todo">规则生成</span>
          </div>
          {insight ? (
            <p className="text-[13px] leading-relaxed">{insight.text}</p>
          ) : (
            <p className="text-[13px] leading-relaxed muted">还没有生成过日结。</p>
          )}
          <p className="text-[11px] muted mt-3 pt-2 border-t" style={{ borderColor: "var(--line)" }}>
            接入模型后由服务端把「指标 + 3 条代表性日志」交给模型写结语；AI 关了会退化成模板化摘要。
          </p>

          <div className="mt-3">
            <h3 className="h-sec mb-2">最近活动（自动记录）</h3>
            {activities.length === 0 ? (
              <p className="text-[12.5px] muted">还没有操作记录。</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {activities.slice(0, 6).map((a) => (
                  <li key={a.id} className="flex items-center gap-2 text-[11.5px]">
                    <span className="muted tabular-nums shrink-0 w-[64px]">
                      {a.createdAt.getMonth() + 1}/{a.createdAt.getDate()} {hm(a.createdAt)}
                    </span>
                    <span className={TYPE_STYLE[a.type] ?? "pill"}>{ACTIVITY_LABEL[a.type as ActivityType] ?? a.type}</span>
                    <span className="truncate">{a.title}</span>
                    {a.minutes > 0 && <span className="ml-auto shrink-0 muted tabular-nums">{a.minutes} 分</span>}
                  </li>
                ))}
              </ul>
            )}
            <Link href="/today" className="text-[11.5px] mt-2 inline-block" style={{ color: "var(--accent)" }}>
              去今日继续 →
            </Link>
          </div>
        </section>
      </div>

      <section className="card p-4 mt-4">
        <h2 className="h-sec mb-2">最近的进度日志</h2>
        {logs.length === 0 ? (
          <p className="text-[12.5px] muted py-3">还没有日志。白天干完一段顺手记一句，这里才有东西。</p>
        ) : (
          <ul className="flex flex-col divide-y" style={{ borderColor: "var(--line)" }}>
            {logs.slice(-8).reverse().map((l) => (
              <li key={l.id} className="py-2">
                <div className="flex items-center gap-2 text-[12px]">
                  <span className="muted tabular-nums shrink-0">
                    {l.startedAt.getMonth() + 1}/{l.startedAt.getDate()} {hm(l.startedAt)}
                  </span>
                  <span className="truncate">{l.task.title}</span>
                  <span className="ml-auto shrink-0 muted tabular-nums">{l.minutes} 分</span>
                  {l.auto && <span className="pill pill-todo shrink-0">自动</span>}
                </div>
                <p className="text-[11.5px] muted mt-0.5 truncate">{l.progressNote}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
