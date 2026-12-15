import { prisma } from "./db";
import { categoryOf } from "./activity";

export async function getCurrentUser() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (user) return user;
  // 全新的库（例如刚上云端）没有用户记录：首次访问时自动建一个默认用户，
  // 不再要求手动跑 db:seed（seed 会顺带灌演示任务，不适合日常库）
  try {
    return await prisma.user.create({
      data: { name: "我", workStart: 9, workEnd: 22, bufferRate: 0.2 },
    });
  } catch {
    const again = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
    if (again) return again;
    throw new Error("无法初始化用户");
  }
}

export function dayRange(base = new Date()) {
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const end = new Date(start.getTime() + 86400000);
  return { start, end };
}

export async function getToday(userId: string) {
  const { start, end } = dayRange();
  const [blocks, tasks, logs] = await Promise.all([
    prisma.scheduleBlock.findMany({
      where: { userId, startAt: { gte: start, lt: end } },
      orderBy: { startAt: "asc" },
      include: { task: true },
    }),
    prisma.task.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ status: "asc" }, { priority: "asc" }, { dueAt: "asc" }],
      include: { logs: true },
    }),
    prisma.taskLog.findMany({
      where: { startedAt: { gte: start, lt: end } },
      orderBy: { startedAt: "desc" },
      include: { task: true },
    }),
  ]);
  return { blocks, tasks, logs, start, end };
}

export async function getWeek(userId: string) {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const shift = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - shift);
  const end = new Date(monday.getTime() + 7 * 86400000);

  const [blocks, tasks] = await Promise.all([
    prisma.scheduleBlock.findMany({
      where: { userId, startAt: { gte: monday, lt: end } },
      orderBy: { startAt: "asc" },
    }),
    prisma.task.findMany({
      where: { userId, deletedAt: null, dueAt: { gte: monday, lt: end } },
      orderBy: { dueAt: "asc" },
    }),
  ]);
  return { monday, blocks, tasks };
}

export type DayStat = {
  date: Date;
  planned: number;
  done: number;
  blocks: number;
  logs: { id: string; time: string; title: string; minutes: number; note: string }[];
};
export type CategoryStat = { category: string; minutes: number; tasks: number; done: number; bias: number };

export async function getReview(userId: string) {
  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
  const [logs, blocks, tasks, activities] = await Promise.all([
    prisma.taskLog.findMany({
      where: { startedAt: { gte: from } },
      include: { task: true },
      orderBy: { startedAt: "asc" },
    }),
    prisma.scheduleBlock.findMany({ where: { userId, startAt: { gte: from } } }),
    prisma.task.findMany({ where: { userId, deletedAt: null }, include: { logs: true } }),
    prisma.activity.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 24,
    }),
  ]);

  const days: DayStat[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const next = new Date(d.getTime() + 86400000);
    const dayBlocks = blocks.filter((b) => b.startAt >= d && b.startAt < next);
    const dayLogs = logs.filter((l) => l.startedAt >= d && l.startedAt < next);
    days.push({
      date: d,
      planned: Math.round(dayBlocks.reduce((s, b) => s + (b.endAt.getTime() - b.startAt.getTime()) / 60000, 0)),
      done: dayLogs.reduce((s, l) => s + l.minutes, 0),
      blocks: dayBlocks.length,
      logs: dayLogs.map((l) => ({
        id: l.id,
        time: `${String(l.startedAt.getHours()).padStart(2, "0")}:${String(l.startedAt.getMinutes()).padStart(2, "0")}`,
        title: l.task.title,
        minutes: l.minutes,
        note: l.progressNote,
      })),
    });
  }

  // 分类归档：按任务标签归到「分类」，统计近 7 天的实际耗时、任务数、完成数、估时偏差
  const byCategory = new Map<string, { minutes: number; taskIds: Set<string>; done: number; biases: number[] }>();
  for (const t of tasks) {
    const cat = categoryOf(t.tags);
    const entry = byCategory.get(cat) ?? { minutes: 0, taskIds: new Set<string>(), done: 0, biases: [] };
    entry.taskIds.add(t.id);
    if (t.status === "done") entry.done += 1;
    const recent = t.logs.filter((l) => l.startedAt >= from);
    const actual = recent.reduce((s, l) => s + l.minutes, 0);
    entry.minutes += actual;
    // 没填预计用时的任务不参与偏差统计，否则分母只能瞎猜
    if (recent.length > 0 && t.estimateMin && t.estimateMin > 0) {
      entry.biases.push(actual / t.estimateMin);
    }
    byCategory.set(cat, entry);
  }

  const categories: CategoryStat[] = [...byCategory.entries()]
    .map(([category, v]) => ({
      category,
      minutes: v.minutes,
      tasks: v.taskIds.size,
      done: v.done,
      bias: v.biases.length
        ? Math.round((v.biases.sort((a, b) => a - b)[Math.floor(v.biases.length / 2)]) * 100) / 100
        : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const withLogs = tasks.filter((t) => t.logs.length > 0 && t.estimateMin && t.estimateMin > 0);
  const biasList = withLogs.map((t) => {
    const actual = t.logs.reduce((s, l) => s + l.minutes, 0);
    return actual / Number(t.estimateMin);
  });
  const bias = biasList.length
    ? biasList.sort((a, b) => a - b)[Math.floor(biasList.length / 2)]
    : 1;

  const totalPlanned = days.reduce((s, d) => s + d.planned, 0);
  const totalDone = days.reduce((s, d) => s + d.done, 0);

  return {
    days,
    logs,
    tasks,
    activities,
    categories,
    bias: Math.round(bias * 100) / 100,
    totalPlanned,
    totalDone,
  };
}
