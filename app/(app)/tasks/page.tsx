import Link from "next/link";
import { Play, Square, Undo2 } from "lucide-react";
import { setTaskStatus } from "@/lib/actions";
import { dueLabel, estimateText, hm, minutesToHM, priorityColor, priorityLabel, statusClass, statusLabel } from "@/lib/format";
import { getCurrentUser, getToday } from "@/lib/queries";

// 个人日常使用：每次请求实时读库，避免构建时的快照把日期和数据写死
export const dynamic = "force-dynamic";

const groups = [
  { key: "doing", label: "进行中" },
  { key: "todo", label: "待办" },
  { key: "done", label: "已完成" },
];

export default async function TasksPage() {
  const user = await getCurrentUser();
  const { tasks } = await getToday(user.id);

  return (
    <div className="mx-auto max-w-[980px]">
      <header className="flex flex-wrap items-end justify-between gap-3 mt-2 mb-5">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight">任务池</h1>
          <p className="muted text-[12.5px] mt-1">共 {tasks.length} 项 · 高优先级 {tasks.filter((t) => t.priority === 1).length} 项</p>
        </div>
        <div className="flex gap-1.5">
          <span className="pill pill-doing">进行中 {tasks.filter((t) => t.status === "doing").length}</span>
          <span className="pill pill-todo">待办 {tasks.filter((t) => t.status === "todo").length}</span>
          <span className="pill pill-done">完成 {tasks.filter((t) => t.status === "done").length}</span>
        </div>
      </header>

      {tasks.length === 0 ? (
        <div className="card px-6 py-14 text-center">
          <p className="text-[14px]">任务池是空的</p>
          <p className="muted text-[12.5px] mt-2">
            在「今日」页右上角写一句话就能记下第一条，预计开始时间和用时都可以留空。
          </p>
          <Link href="/today" className="btn mt-4 inline-flex">去记一条</Link>
        </div>
      ) : (
      <div className="flex flex-col gap-5">
        {groups.map((g) => {
          const list = tasks.filter((t) => t.status === g.key);
          return (
            <section key={g.key}>
              <div className="flex items-center gap-2 mb-2">
                <h2 className="h-sec">{g.label}</h2>
                <span className="text-[11.5px] muted">{list.length}</span>
                <div className="flex-1 h-px" style={{ background: "var(--line)" }} />
              </div>
              {list.length === 0 ? (
                <div className="card px-4 py-8 text-center text-[12.5px] muted">这一栏是空的</div>
              ) : (
                <ul className="card divide-y" style={{ borderColor: "var(--line)" }}>
                  {list.map((t) => {
                    const actual = t.logs.reduce((s, l) => s + l.minutes, 0);
                    return (
                      <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="w-[3px] h-7 rounded-full shrink-0" style={{ background: priorityColor(t.priority) }} aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] truncate">{t.title}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11.5px] muted">
                            <span>优先级{priorityLabel(t.priority)}</span>
                            <span>·</span>
                            <span>{estimateText(t.estimateMin)}</span>
                            {t.expectedStartAt && (
                              <>
                                <span>·</span>
                                <span>{hm(t.expectedStartAt)} 开始</span>
                              </>
                            )}
                            {actual > 0 && (
                              <>
                                <span>·</span>
                                <span>实际 {minutesToHM(actual)}</span>
                              </>
                            )}
                            <span>·</span>
                            <span>{dueLabel(t.dueAt)}</span>
                            {t.tags && (
                              <>
                                <span>·</span>
                                <span>{t.tags}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <span className={`${statusClass(t.status)} shrink-0`}>{statusLabel(t.status)}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {t.status !== "doing" && t.status !== "done" && (
                            <form action={setTaskStatus}>
                              <input type="hidden" name="id" value={t.id} />
                              <input type="hidden" name="status" value="doing" />
                              <button className="btn !h-7 !px-2" type="submit" title="开始">
                                <Play size={13} strokeWidth={1.8} />
                              </button>
                            </form>
                          )}
                          {t.status === "doing" && (
                            <form action={setTaskStatus}>
                              <input type="hidden" name="id" value={t.id} />
                              <input type="hidden" name="status" value="done" />
                              <button className="btn !h-7 !px-2" type="submit" title="完成">
                                <Square size={13} strokeWidth={1.8} />
                              </button>
                            </form>
                          )}
                          {t.status === "done" && (
                            <form action={setTaskStatus}>
                              <input type="hidden" name="id" value={t.id} />
                              <input type="hidden" name="status" value="todo" />
                              <button className="btn !h-7 !px-2" type="submit" title="撤销">
                                <Undo2 size={13} strokeWidth={1.8} />
                              </button>
                            </form>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      )}

      <p className="text-[11.5px] muted mt-6">
        点行内按钮可开始 / 完成 / 撤回；完成时会自动记一条耗时日志，撤回连日志一起回滚。
      </p>
    </div>
  );
}
