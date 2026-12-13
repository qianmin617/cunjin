"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "./db";
import { getCurrentUser, dayRange } from "./queries";
import { categoryOf, recordActivity } from "./activity";
import { hm, minutesToHM } from "./format";
import { explainDraft } from "./ai";

export type ActionState = { ok: boolean; message: string } | null;

const STATUSES = ["todo", "doing", "done", "dropped"] as const;
type Status = (typeof STATUSES)[number];

const createSchema = z.object({
  title: z.string().trim().min(1, "先写一句话，比如「改完第二章」").max(120, "标题太长了"),
  priority: z.coerce.number().int().min(1).max(3),
  tags: z.string().trim().max(24).optional().default(""),
});

function endOfToday(): Date {
  const d = new Date();
  d.setHours(22, 0, 0, 0);
  return d;
}

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createSchema.safeParse({
    title: formData.get("title"),
    priority: formData.get("priority") ?? 2,
    tags: formData.get("tags") ?? "",
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "输入有误" };
  }

  // 预计开始时间、预计用时都是可选项：留空就存 null，不替用户编一个数
  const rawEstimate = String(formData.get("estimateMin") ?? "").trim();
  let estimateMin: number | null = null;
  if (rawEstimate !== "") {
    const n = Number(rawEstimate);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 5 || n > 600) {
      return { ok: false, message: "预计用时填 5–600 分钟，或者留空" };
    }
    estimateMin = n;
  }

  const rawStart = String(formData.get("startTime") ?? "").trim();
  let expectedStartAt: Date | null = null;
  if (rawStart !== "") {
    if (!/^\d{2}:\d{2}$/.test(rawStart)) {
      return { ok: false, message: "预计开始时间格式应为 09:30" };
    }
    const [h, m] = rawStart.split(":").map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    expectedStartAt = d;
  }

  const user = await getCurrentUser();
  const task = await prisma.task.create({
    data: {
      userId: user.id,
      title: parsed.data.title,
      estimateMin,
      expectedStartAt,
      priority: parsed.data.priority,
      tags: parsed.data.tags,
      dueAt: endOfToday(),
      source: "manual",
    },
  });

  await recordActivity({
    userId: user.id,
    type: "task.create",
    title: task.title,
    category: categoryOf(task.tags),
    refId: task.id,
  });

  revalidatePath("/today");
  revalidatePath("/tasks");
  revalidatePath("/review");

  const detail = [
    expectedStartAt ? `${expectedStartAt.getHours()}:${String(expectedStartAt.getMinutes()).padStart(2, "0")} 开始` : null,
    estimateMin ? `预计 ${estimateMin} 分钟` : null,
  ]
    .filter(Boolean)
    .join("，");

  return { ok: true, message: `已加入任务池：${parsed.data.title}${detail ? `（${detail}）` : ""}` };
}

export async function setTaskStatus(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as Status;
  if (!id || !STATUSES.includes(status)) return;

  const task = await prisma.task.findUnique({ where: { id }, include: { logs: true } });
  if (!task) return;

  const user = await getCurrentUser();
  const category = categoryOf(task.tags);
  const { start, end } = dayRange();

  if (status === "done") {
    const block = await prisma.scheduleBlock.findFirst({
      where: { taskId: id, startAt: { gte: start, lt: end } },
      orderBy: { startAt: "asc" },
    });

    let minutes = 0;
    if (block) {
      const now = new Date();
      const blockMinutes = Math.round((block.endAt.getTime() - block.startAt.getTime()) / 60000);
      const elapsed = Math.round((Math.min(now.getTime(), block.endAt.getTime()) - block.startAt.getTime()) / 60000);
      minutes = elapsed > 0 ? elapsed : blockMinutes;
      await prisma.taskLog.create({
        data: {
          taskId: id,
          startedAt: block.startAt,
          endedAt: now > block.endAt ? block.endAt : now,
          minutes,
          progressNote: "自动记录：按时间块标记完成",
          auto: true,
        },
      });
      await prisma.scheduleBlock.update({ where: { id: block.id }, data: { status: "done" } });
    }

    await prisma.task.update({ where: { id }, data: { status } });
    await recordActivity({
      userId: user.id,
      type: "task.done",
      title: task.title,
      category,
      minutes,
      refId: id,
    });
  } else if (task.status === "done") {
    // 撤回：回滚自动记录的日志与时间块状态，让「实际推进」不再计入
    await prisma.taskLog.deleteMany({
      where: { taskId: id, auto: true, startedAt: { gte: start, lt: end } },
    });
    await prisma.scheduleBlock.updateMany({
      where: { taskId: id, startAt: { gte: start, lt: end }, status: "done" },
      data: { status: "planned" },
    });
    await prisma.task.update({ where: { id }, data: { status } });
    await recordActivity({
      userId: user.id,
      type: "task.revert",
      title: task.title,
      category,
      refId: id,
    });
  } else {
    await prisma.task.update({ where: { id }, data: { status } });
    await recordActivity({
      userId: user.id,
      type: status === "doing" ? "task.start" : "task.drop",
      title: task.title,
      category,
      refId: id,
    });
  }

  revalidatePath("/today");
  revalidatePath("/tasks");
  revalidatePath("/review");
}

export async function lockBlock(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const locked = formData.get("locked") === "true";
  if (!id) return;

  const block = await prisma.scheduleBlock.update({ where: { id }, data: { locked } });
  const user = await getCurrentUser();
  await recordActivity({
    userId: user.id,
    type: "block.lock",
    title: `${locked ? "锁定" : "解锁"}时间块：${block.title}`,
    refId: block.id,
  });

  revalidatePath("/today");
  revalidatePath("/week");
}

const blockSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1, "标题不能为空").max(60, "标题太长了"),
  start: z.string().regex(/^\d{2}:\d{2}$/, "时间格式应为 09:30"),
  minutes: z.coerce.number().int().min(10, "至少 10 分钟").max(720, "先拆成几段吧"),
  kind: z.enum(["task", "meet", "break"]),
});

export async function updateBlock(formData: FormData): Promise<void> {
  const parsed = blockSchema.safeParse({
    id: formData.get("id"),
    title: formData.get("title"),
    start: formData.get("start"),
    minutes: formData.get("minutes"),
    kind: formData.get("kind"),
  });
  if (!parsed.success) return;

  const block = await prisma.scheduleBlock.findUnique({ where: { id: parsed.data.id } });
  if (!block) return;

  const [h, m] = parsed.data.start.split(":").map(Number);
  const startAt = new Date(block.startAt);
  startAt.setHours(h, m, 0, 0);
  const endAt = new Date(startAt.getTime() + parsed.data.minutes * 60000);
  const locked = formData.get("locked") === "on";

  await prisma.scheduleBlock.update({
    where: { id: block.id },
    data: { title: parsed.data.title, kind: parsed.data.kind, startAt, endAt, locked },
  });

  const user = await getCurrentUser();
  await recordActivity({
    userId: user.id,
    type: "block.update",
    title: `改时间块：${block.title} → ${parsed.data.title}（${parsed.data.start}，${parsed.data.minutes} 分钟）`,
    refId: block.id,
  });

  revalidatePath("/today");
  revalidatePath("/week");
  revalidatePath("/review");
}

export async function removeBlock(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const block = await prisma.scheduleBlock.findUnique({ where: { id } });
  if (!block) return;

  await prisma.scheduleBlock.delete({ where: { id } });
  const user = await getCurrentUser();
  await recordActivity({
    userId: user.id,
    type: "block.remove",
    title: `移出今日：${block.title}`,
    refId: block.id,
  });

  revalidatePath("/today");
  revalidatePath("/week");
}

export async function deferLowestBlock(_formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  const { start, end } = dayRange();

  const candidates = await prisma.scheduleBlock.findMany({
    where: { userId: user.id, startAt: { gte: start, lt: end }, kind: "task", locked: false, status: "planned" },
    include: { task: true },
    orderBy: { startAt: "asc" },
  });
  if (candidates.length === 0) return;

  const target = [...candidates].sort((a, b) => {
    const pa = a.task?.priority ?? 2;
    const pb = b.task?.priority ?? 2;
    if (pa !== pb) return pb - pa;
    return b.endAt.getTime() - b.startAt.getTime() - (a.endAt.getTime() - a.startAt.getTime());
  })[0];

  await prisma.scheduleBlock.delete({ where: { id: target.id } });
  await recordActivity({
    userId: user.id,
    type: "block.defer",
    title: `顺延最低优先级：${target.title}`,
    category: categoryOf(target.task?.tags),
    refId: target.id,
  });

  revalidatePath("/today");
  revalidatePath("/week");
  revalidatePath("/review");
}

/** V10：AI 总开关。关掉后不显示排程草案入口，问答强制走本地统计 */
export async function setAiEnabled(formData: FormData): Promise<void> {
  const enabled = formData.get("enabled") === "true";
  const user = await getCurrentUser();
  await prisma.user.update({ where: { id: user.id }, data: { aiEnabled: enabled } });
  revalidatePath("/today");
  revalidatePath("/settings");
  revalidatePath("/review");
}

export type ScheduleResult = { ok: boolean; message: string };

/** 拖动改时间：只改起止，不改标题与归属；锁定块不允许拖 */
export async function moveBlock(blockId: string, startMinutes: number): Promise<ScheduleResult> {
  const user = await getCurrentUser();
  const block = await prisma.scheduleBlock.findUnique({ where: { id: blockId } });
  if (!block || block.userId !== user.id) return { ok: false, message: "这个时间块找不到了" };
  if (block.locked) return { ok: false, message: "这块锁定了，先解锁再拖" };

  const dur = Math.round((block.endAt.getTime() - block.startAt.getTime()) / 60000);
  const day = new Date(block.startAt);
  day.setHours(0, 0, 0, 0);

  const workStart = new Date(day);
  workStart.setHours(user.workStart, 0, 0, 0);
  const workEnd = new Date(day);
  workEnd.setHours(user.workEnd, 0, 0, 0);

  const startAt = new Date(day.getTime() + startMinutes * 60000);
  const endAt = new Date(startAt.getTime() + dur * 60000);
  if (startAt.getTime() < workStart.getTime() || endAt.getTime() > workEnd.getTime()) {
    return { ok: false, message: "超出今天的时段了" };
  }

  const clash = await prisma.scheduleBlock.findFirst({
    where: { userId: user.id, id: { not: block.id }, startAt: { lt: endAt }, endAt: { gt: startAt } },
  });
  if (clash) {
    return { ok: false, message: `${hm(clash.startAt)}–${hm(clash.endAt)} 被「${clash.title}」占着` };
  }

  await prisma.scheduleBlock.update({ where: { id: block.id }, data: { startAt, endAt } });
  await recordActivity({
    userId: user.id,
    type: "block.update",
    title: `拖动改时间：${block.title}（${hm(block.startAt)} → ${hm(startAt)}）`,
    refId: block.id,
  });

  revalidatePath("/today");
  revalidatePath("/week");
  return { ok: true, message: `已移到 ${hm(startAt)}–${hm(endAt)}` };
}
/**
 * 把顺延池里的任务排进今天：
 * 起点优先用「预计开始时间」，冲突就顺到下一个空档；没填就从现在开始找空档。
 * 时长优先用「预计完成所需时间」，没填按 30 分钟占位。
 */
export async function scheduleTask(taskId: string): Promise<ScheduleResult> {
  const user = await getCurrentUser();
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task || task.userId !== user.id) return { ok: false, message: "这个任务找不到了" };

  const { start } = dayRange();
  const dayStart = new Date(start);
  dayStart.setHours(user.workStart, 0, 0, 0);
  const dayEnd = new Date(start);
  dayEnd.setHours(user.workEnd, 0, 0, 0);

  const blocks = await prisma.scheduleBlock.findMany({
    where: { userId: user.id, startAt: { gte: dayStart, lt: new Date(dayEnd.getTime() + 86400000) } },
    orderBy: { startAt: "asc" },
  });

  if (blocks.some((b) => b.taskId === taskId)) {
    return { ok: false, message: "这件事今天已经排进去了" };
  }

  const dur = Math.min(720, Math.max(10, task.estimateMin ?? 30));
  const now = new Date();

  let cursor = new Date(start);
  if (task.expectedStartAt) {
    cursor.setHours(task.expectedStartAt.getHours(), task.expectedStartAt.getMinutes(), 0, 0);
  } else {
    cursor = new Date(Math.max(now.getTime(), dayStart.getTime()));
  }
  if (cursor.getTime() < now.getTime()) {
    cursor = new Date(Math.max(now.getTime(), dayStart.getTime()));
  }
  cursor.setSeconds(0, 0);
  cursor.setMinutes(Math.ceil(cursor.getMinutes() / 5) * 5);

  let slotEnd = new Date(cursor.getTime() + dur * 60000);
  let placed = false;
  for (let i = 0; i < 40; i++) {
    if (slotEnd.getTime() > dayEnd.getTime()) break;
    const conflict = blocks.find((b) => cursor < b.endAt && b.startAt < slotEnd);
    if (!conflict) {
      placed = true;
      break;
    }
    cursor = new Date(conflict.endAt);
    slotEnd = new Date(cursor.getTime() + dur * 60000);
  }

  if (!placed) {
    return { ok: false, message: "今天剩下的时间排不下，先顺延到明天吧" };
  }

  const block = await prisma.scheduleBlock.create({
    data: {
      userId: user.id,
      taskId: task.id,
      title: task.title,
      startAt: cursor,
      endAt: slotEnd,
      kind: "task",
      locked: false,
      status: "planned",
    },
  });

  await recordActivity({
    userId: user.id,
    type: "block.create",
    title: `排入今日：${task.title}（${hm(cursor)}–${hm(slotEnd)}）`,
    category: categoryOf(task.tags),
    refId: block.id,
  });

  revalidatePath("/today");
  revalidatePath("/week");
  revalidatePath("/review");

  return { ok: true, message: `已排入 ${hm(cursor)}–${hm(slotEnd)}` };
}

export type DraftItem = {
  taskId: string;
  title: string;
  startHM: string;
  endHM: string;
  minutes: number;
  priority: number;
  category: string;
};

export type DraftResult =
  | { ok: true; revisionId: string; items: DraftItem[]; reason: string; skipped: string[]; source: string }
  | { ok: false; message: string };

/**
 * 生成今日排程草案：
 * 硬约束（时段、已有块、时长、截止优先）全部由算法保证；
 * 模型只写一句取舍说明，不参与落位——它出错也不会产生非法日程。
 * 草案写进 PlanRevision，未确认前不动 ScheduleBlock。
 */
export async function createDraft(): Promise<DraftResult> {
  const user = await getCurrentUser();
  const { start } = dayRange();
  const dayStart = new Date(start);
  dayStart.setHours(user.workStart, 0, 0, 0);
  const dayEnd = new Date(start);
  dayEnd.setHours(user.workEnd, 0, 0, 0);

  const [blocks, tasks] = await Promise.all([
    prisma.scheduleBlock.findMany({
      where: { userId: user.id, startAt: { gte: dayStart, lt: dayEnd } },
      orderBy: { startAt: "asc" },
    }),
    prisma.task.findMany({
      where: { userId: user.id, deletedAt: null, status: { in: ["todo", "doing"] } },
    }),
  ]);

  const scheduled = new Set(blocks.map((b) => b.taskId).filter(Boolean) as string[]);
  const pool = tasks.filter((t) => !scheduled.has(t.id));
  if (pool.length === 0) {
    return { ok: false, message: "任务池里没有可排的了，先记一条" };
  }

  const sorted = [...pool].sort((a, b) => {
    const da = a.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const db = b.dueAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    if (da !== db) return da - db;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return (b.estimateMin ?? 30) - (a.estimateMin ?? 30);
  });

  const items: DraftItem[] = [];
  const skipped: string[] = [];
  const cursor = new Date(Math.max(Date.now(), dayStart.getTime()));
  cursor.setSeconds(0, 0);
  cursor.setMinutes(Math.ceil(cursor.getMinutes() / 5) * 5);
  let pointer = cursor;

  for (const t of sorted) {
    const dur = Math.min(720, Math.max(10, t.estimateMin ?? 30));
    let s = new Date(pointer);
    if (t.expectedStartAt) {
      const exp = new Date(dayStart);
      exp.setHours(t.expectedStartAt.getHours(), t.expectedStartAt.getMinutes(), 0, 0);
      if (exp.getTime() > s.getTime()) s = exp;
    }

    let placed = false;
    for (let guard = 0; guard < 12; guard++) {
      const e = new Date(s.getTime() + dur * 60000);
      if (e.getTime() > dayEnd.getTime()) break;
      const conflict = blocks.find((b) => s < b.endAt && b.startAt < e);
      if (!conflict) {
        items.push({
          taskId: t.id,
          title: t.title,
          startHM: hm(s),
          endHM: hm(e),
          minutes: dur,
          priority: t.priority,
          category: categoryOf(t.tags),
        });
        pointer = e;
        placed = true;
        break;
      }
      s = new Date(conflict.endAt);
    }
    if (!placed) skipped.push(t.title);
  }

  if (items.length === 0) {
    return { ok: false, message: "今天剩下的时间放不下任何一件，先顺延几项吧" };
  }

  const total = items.reduce((a, i) => a + i.minutes, 0);
  const baseReason = `按截止与优先级排了 ${items.length} 件，合计 ${minutesToHM(total)}${
    skipped.length ? `，${skipped.length} 件今天放不下` : ""
  }。`;

  const aiReason = await explainDraft(
    `${baseReason} 现在 ${hm(new Date())}，可用到 ${hm(dayEnd)}，已有 ${blocks.length} 个固定块。`,
  );

  const revision = await prisma.planRevision.create({
    data: {
      userId: user.id,
      date: dayStart,
      payload: JSON.stringify(items),
      reason: aiReason ?? baseReason,
      source: aiReason ? "ai" : "rule",
      approvedAt: null,
    },
  });

  return {
    ok: true,
    revisionId: revision.id,
    items,
    reason: revision.reason,
    skipped,
    source: revision.source,
  };
}

/** 确认草案：只把用户留下的那几件写成正式时间块 */
export async function applyDraft(
  revisionId: string,
  keepTaskIds: string[],
): Promise<{ ok: boolean; message: string }> {
  const user = await getCurrentUser();
  const revision = await prisma.planRevision.findUnique({ where: { id: revisionId } });
  if (!revision || revision.userId !== user.id) {
    return { ok: false, message: "草案过期了，重新生成一份吧" };
  }
  if (revision.approvedAt) {
    return { ok: false, message: "这份草案已经排过了" };
  }

  let parsed: DraftItem[] = [];
  try {
    parsed = JSON.parse(revision.payload) as DraftItem[];
  } catch {
    return { ok: false, message: "草案内容损坏，重新生成一份吧" };
  }

  const keep = parsed.filter((i) => keepTaskIds.includes(i.taskId));
  if (keep.length === 0) return { ok: false, message: "一件都没留，那就不排了" };

  let created = 0;
  let blocked = 0;
  for (const item of keep) {
    const [h, m] = item.startHM.split(":").map(Number);
    const s = new Date(revision.date);
    s.setHours(h, m, 0, 0);
    const e = new Date(s.getTime() + item.minutes * 60000);

    const clash = await prisma.scheduleBlock.findFirst({
      where: { userId: user.id, startAt: { lt: e }, endAt: { gt: s } },
    });
    if (clash) {
      blocked += 1;
      continue;
    }

    const block = await prisma.scheduleBlock.create({
      data: {
        userId: user.id,
        taskId: item.taskId,
        title: item.title,
        startAt: s,
        endAt: e,
        kind: "task",
        locked: false,
        status: "planned",
      },
    });
    created += 1;
    await recordActivity({
      userId: user.id,
      type: "block.create",
      title: `AI 草案排入：${item.title}（${item.startHM}–${item.endHM}）`,
      category: item.category,
      refId: block.id,
    });
  }

  await prisma.planRevision.update({
    where: { id: revision.id },
    data: { approvedAt: new Date() },
  });

  revalidatePath("/today");
  revalidatePath("/week");
  revalidatePath("/review");

  return {
    ok: created > 0,
    message: blocked > 0 ? `排入 ${created} 件，${blocked} 件因为撞块被跳过` : `已排入 ${created} 件`,
  };
}
