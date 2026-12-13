import { Database, KeyRound, Sparkles } from "lucide-react";
import { setAiEnabled } from "@/lib/actions";
import { getCurrentUser } from "@/lib/queries";
import { prisma } from "@/lib/db";

// 个人日常使用：每次请求实时读库，避免构建时的快照把日期和数据写死
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const [taskCount, logCount, blockCount] = await Promise.all([
    prisma.task.count({ where: { userId: user.id } }),
    prisma.taskLog.count(),
    prisma.scheduleBlock.count({ where: { userId: user.id } }),
  ]);
  const aiKeyReady = Boolean(process.env.AI_API_KEY);

  return (
    <div className="mx-auto max-w-[760px]">
      <header className="mt-2 mb-5">
        <h1 className="text-[22px] font-semibold leading-tight">设置</h1>
        <p className="muted text-[12.5px] mt-1">当前全部可读，保存动作在第 6、7 步逐步接上</p>
      </header>

      <section className="card p-4 mb-4">
        <h2 className="h-sec mb-3">时间轴</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-[12.5px]">
            <span className="muted">显示时段</span>
            <div className="flex items-center gap-2 mt-1">
              <input className="input !w-[84px]" defaultValue={`${user.workStart}:00`} disabled />
              <span className="muted">—</span>
              <input className="input !w-[84px]" defaultValue={`${user.workEnd}:00`} disabled />
            </div>
          </label>
          <div className="text-[12.5px]">
            <span className="muted">这里的数只决定时间轴画到几点</span>
            <p className="text-[12px] mt-1.5 leading-relaxed">
              不再计算「可用时间」，也不做容量校验。今天的进度只看两个数：
              <strong>承诺</strong>（时间块合计）和<strong>实际</strong>（进度日志合计）。
            </p>
          </div>
        </div>
        <div className="mt-3 pt-3 border-t flex items-start gap-2" style={{ borderColor: "var(--line)" }}>
          <span className="pill pill-todo shrink-0">软上限</span>
          <p className="text-[12px] leading-relaxed">
            当天计划超过 <strong>8 小时</strong> 时，「今日」页顶部会出现一条可关闭的提醒，并给一个「顺延最低优先级」的按钮。
            <span className="muted">它只提醒、不拦你，阈值写在 </span>
            <code className="text-[11.5px]">lib/config.ts</code>
            <span className="muted"> 的 DAILY_PLAN_SOFT_LIMIT_MIN。</span>
          </p>
        </div>
      </section>

      <section className="card p-4 mb-4">
        <h2 className="h-sec mb-3">AI</h2>
        <div className="flex items-center justify-between gap-3 py-1.5">
          <div className="flex items-center gap-2 text-[13px]">
            <Sparkles size={15} strokeWidth={1.8} />
            允许 AI 生成排程草案与日结
          </div>
          <form action={setAiEnabled}>
            <input type="hidden" name="enabled" value={String(!user.aiEnabled)} />
            <button type="submit" className="btn !h-7 !text-[11.5px]">
              {user.aiEnabled ? "关闭 AI" : "开启 AI"}
            </button>
          </form>
        </div>
        <div className="flex items-center justify-between gap-3 py-1.5 border-t" style={{ borderColor: "var(--line)" }}>
          <div className="flex items-center gap-2 text-[13px]">
            <KeyRound size={15} strokeWidth={1.8} />
            服务端 API Key
          </div>
          <span className={aiKeyReady ? "pill pill-done" : "pill pill-drop"}>{aiKeyReady ? "已配置" : "未配置（AI 会降级为手动）"}</span>
        </div>
        <p className="text-[11px] muted mt-2">
          关闭后：「AI 排今天」入口消失，复盘问答强制走本地统计；主流程不受影响。Key 只放服务端{" "}
          <code>.env</code> 的 <code>AI_API_KEY</code>，前端永远拿不到。
        </p>
      </section>

      <section className="card p-4">
        <h2 className="h-sec mb-3">数据</h2>
        <div className="flex items-center gap-2 text-[13px]">
          <Database size={15} strokeWidth={1.8} />
          本地 SQLite
        </div>
        <div className="grid grid-cols-3 gap-3 mt-3">
          {[
            { k: "任务", v: taskCount },
            { k: "时间块", v: blockCount },
            { k: "日志", v: logCount },
          ].map((x) => (
            <div key={x.k} className="rounded-lg px-3 py-2" style={{ background: "var(--bg)" }}>
              <p className="text-[11px] muted">{x.k}</p>
              <p className="text-[17px] font-semibold tabular-nums">{x.v}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] muted mt-3">
          导入 / 导出 JSON 在第 8 步接入；届时验收项 V14 要求「导出再导入，四张表数量一致」。
        </p>
      </section>
    </div>
  );
}
