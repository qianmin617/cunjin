import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function at(dayOffset: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  await prisma.activity.deleteMany();
  await prisma.taskLog.deleteMany();
  await prisma.scheduleBlock.deleteMany();
  await prisma.planRevision.deleteMany();
  await prisma.insight.deleteMany();
  await prisma.task.deleteMany();
  await prisma.user.deleteMany();

  const user = await prisma.user.create({
    data: { name: "我", workStart: 9, workEnd: 22, bufferRate: 0.2 },
  });

  const mk = (
    title: string,
    estimateMin: number,
    priority: number,
    dueAt: Date | null,
    status = "todo",
    tags = "",
  ) =>
    prisma.task.create({
      data: {
        userId: user.id,
        title,
        estimateMin,
        priority,
        status,
        dueAt,
        tags,
        note: "",
      },
    });

  const tDesign = await mk("改完课程设计第二章：系统设计", 120, 1, at(0, 23), "doing", "课程设计");
  const tMath = await mk("高数第三章习题 1–20", 90, 1, at(1, 22), "todo", "学习");
  const tPhys = await mk("物理质点运动学笔记整理", 45, 2, at(1, 22), "todo", "学习");
  const tMail = await mk("给导师发本周进度邮件", 15, 2, at(0, 18), "done", "杂务");
  const tSw = await mk("SolidWorks 草图：圆周阵列练习", 60, 3, at(2, 22), "todo", "技能");
  const tEng = await mk("英语听力精听 1 篇（CET-4）", 25, 2, at(0, 21), "todo", "英语");
  const tMeet = await mk("整理下周组会材料", 40, 2, at(0, 20), "doing", "课程设计");
  const tLife = await mk("洗衣服 + 收拾桌面", 20, 3, at(0, 22), "todo", "生活");
  const tRead = await mk("读《深度工作》第 2 章", 40, 3, at(3, 22), "todo", "阅读");

  const blocks = [
    { title: "组会（固定）", start: at(0, 9), end: at(0, 9, 30), kind: "meet", locked: true, taskId: null },
    { title: tDesign.title, start: at(0, 9, 40), end: at(0, 11, 40), kind: "task", locked: false, taskId: tDesign.id },
    { title: "午饭 + 休息", start: at(0, 12), end: at(0, 13), kind: "break", locked: true, taskId: null },
    { title: tMeet.title, start: at(0, 14), end: at(0, 14, 40), kind: "task", locked: false, taskId: tMeet.id },
    { title: tMail.title, start: at(0, 14, 50), end: at(0, 15, 5), kind: "task", locked: true, taskId: tMail.id },
    { title: tEng.title, start: at(0, 19), end: at(0, 19, 25), kind: "task", locked: false, taskId: tEng.id },
    { title: tMath.title, start: at(0, 19, 30), end: at(0, 21), kind: "task", locked: false, taskId: tMath.id },
  ];

  for (const b of blocks) {
    await prisma.scheduleBlock.create({
      data: {
        userId: user.id,
        taskId: b.taskId,
        title: b.title,
        startAt: b.start,
        endAt: b.end,
        kind: b.kind,
        locked: b.locked,
        status: b.taskId === tMail.id ? "done" : "planned",
      },
    });
  }

  const pool = [tDesign, tMath, tPhys, tEng, tMeet, tSw, tRead, tLife];
  const notes = [
    "推进了一半，卡在一个细节",
    "顺完了结构，下一段好写",
    "几处返工，比预想久",
    "状态不错，一气写完",
    "被打断两次，效率一般",
  ];
  const pastLogs: { taskId: string; startedAt: Date; endedAt: Date; minutes: number; progressNote: string }[] = [];
  let pi = 0;
  for (const off of [-1, -2, -3, -4]) {
    for (let i = 0; i < 3; i++) {
      const t = pool[(pi + i) % pool.length];
      const start = at(off, 9 + i * 3);
      const mins = 45 + ((pi + i) % 3) * 30;
      const end = new Date(start.getTime() + mins * 60000);
      await prisma.scheduleBlock.create({
        data: {
          userId: user.id,
          taskId: t.id,
          title: t.title,
          startAt: start,
          endAt: end,
          kind: "task",
          locked: false,
          status: "done",
        },
      });
      if (i < 2) {
        pastLogs.push({
          taskId: t.id,
          startedAt: start,
          endedAt: end,
          minutes: mins - 5,
          progressNote: notes[(pi + i) % notes.length],
        });
      }
    }
    pi += 3;
  }

  await prisma.taskLog.createMany({
    data: [
      {
        taskId: tDesign.id,
        startedAt: at(-1, 20),
        endedAt: at(-1, 22),
        minutes: 118,
        progressNote: "写完架构图与数据模型，模块表补完",
      },
      {
        taskId: tDesign.id,
        startedAt: at(0, 9, 40),
        endedAt: at(0, 10, 55),
        minutes: 75,
        progressNote: "AI 一节改写中，卡在工具调用说明",
      },
      {
        taskId: tMail.id,
        startedAt: at(0, 14, 50),
        endedAt: at(0, 15, 4),
        minutes: 14,
        progressNote: "发送完毕，导师回了一个「下周看」",
      },
      ...pastLogs,
    ],
  });

  await prisma.activity.createMany({
    data: [
      { type: "task.create", title: tDesign.title, category: "课程设计", createdAt: at(-5, 8, 40) },
      { type: "task.create", title: tMath.title, category: "学习", createdAt: at(-5, 8, 52) },
      { type: "task.start", title: tDesign.title, category: "课程设计", createdAt: at(-1, 20, 2) },
      { type: "task.done", title: tPhys.title, category: "学习", minutes: 48, createdAt: at(-2, 16, 30) },
      { type: "task.start", title: tEng.title, category: "英语", createdAt: at(-3, 19, 5) },
      { type: "task.done", title: tEng.title, category: "英语", minutes: 27, createdAt: at(-3, 19, 32) },
      { type: "block.lock", title: "锁定时间块：组会（固定）", createdAt: at(0, 8, 55) },
      { type: "task.start", title: tMeet.title, category: "课程设计", createdAt: at(0, 14, 1) },
      { type: "task.done", title: tMail.title, category: "杂务", minutes: 14, createdAt: at(0, 15, 5) },
      { type: "task.revert", title: "英语听力精听 1 篇（CET-4）", category: "英语", createdAt: at(0, 19, 26) },
    ].map((a) => ({ ...a, userId: user.id })),
  });

  await prisma.insight.create({
    data: {
      userId: user.id,
      period: "day",
      startDate: at(0, 0),
      metrics: JSON.stringify({
        plannedMin: 340,
        doneMin: 89,
        blocks: blocks.length,
        deferred: 2,
        bias: 1.4,
      }),
      text: "今天计划 340 分钟，实际推进 89 分钟，主要偏差来自上午被组会打断后没重新进入状态。",
    },
  });

  console.log("seeded:", {
    user: user.name,
    tasks: 9,
    blocks: blocks.length,
    logs: 3,
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
