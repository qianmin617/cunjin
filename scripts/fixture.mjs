import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const mode = process.argv[2] ?? "create";
const TITLE = "交互测试块";
const TASK_TITLE = "排程测试任务";
const ANCHOR_TITLE = "冒烟锚点任务";

async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!user) throw new Error("没有用户，先 npm run db:seed");

  if (mode === "create") {
    await prisma.task.deleteMany({ where: { title: { startsWith: TITLE } } });
    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title: TITLE,
        estimateMin: 540,
        priority: 3,
        status: "todo",
        tags: "测试",
        dueAt: new Date(),
      },
    });
    const start = new Date();
    start.setHours(6, 0, 0, 0);
    const end = new Date(start.getTime() + 540 * 60000);
    const block = await prisma.scheduleBlock.create({
      data: {
        userId: user.id,
        taskId: task.id,
        title: TITLE,
        startAt: start,
        endAt: end,
        kind: "task",
        locked: false,
        status: "planned",
      },
    });
    console.log(JSON.stringify({ taskId: task.id, blockId: block.id }));
  } else if (mode === "drag") {
    await prisma.task.deleteMany({ where: { title: { startsWith: "拖动测试" } } });
    const mk = async (name, startH, startM, minutes) => {
      const s = new Date();
      s.setHours(startH, startM, 0, 0);
      const t = await prisma.task.create({
        data: {
          userId: user.id,
          title: name,
          estimateMin: minutes,
          priority: 2,
          status: "todo",
          tags: "测试",
          dueAt: new Date(),
        },
      });
      await prisma.scheduleBlock.create({
        data: {
          userId: user.id,
          taskId: t.id,
          title: name,
          startAt: s,
          endAt: new Date(s.getTime() + minutes * 60000),
          kind: "task",
          locked: false,
          status: "planned",
        },
      });
      return t;
    };
    const a = await mk("拖动测试A", 16, 0, 45);
    const b = await mk("拖动测试B", 17, 0, 60);
    console.log(JSON.stringify({ a: a.id, b: b.id }));
  } else if (mode === "draft") {
    await prisma.task.deleteMany({ where: { title: { startsWith: "草案测试" } } });
    const mk = (name, estimateMin, priority) =>
      prisma.task.create({
        data: {
          userId: user.id,
          title: name,
          estimateMin,
          priority,
          status: "todo",
          tags: "测试",
          dueAt: new Date(),
        },
      });
    const a = await mk("草案测试A", 45, 1);
    const b = await mk("草案测试B", 60, 2);
    const c = await mk("草案测试C", 30, 3);
    console.log(JSON.stringify({ a: a.id, b: b.id, c: c.id }));
  } else if (mode === "one") {
    await prisma.task.deleteMany({ where: { title: { startsWith: ANCHOR_TITLE } } });
    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title: ANCHOR_TITLE,
        estimateMin: 45,
        priority: 2,
        status: "todo",
        tags: "测试",
        dueAt: new Date(),
      },
    });
    const s = new Date();
    s.setHours(6, 0, 0, 0);
    await prisma.scheduleBlock.create({
      data: {
        userId: user.id,
        taskId: task.id,
        title: ANCHOR_TITLE,
        startAt: s,
        endAt: new Date(s.getTime() + 45 * 60000),
        kind: "task",
        locked: false,
        status: "planned",
      },
    });
    console.log(JSON.stringify({ taskId: task.id }));
  } else if (mode === "tasks") {
    await prisma.task.deleteMany({ where: { title: { startsWith: TASK_TITLE } } });
    await prisma.scheduleBlock.deleteMany({ where: { title: "冲突占位" } });
    const mk = async (name, hour, minute, estimateMin) => {
      const s = new Date();
      s.setHours(hour, minute, 0, 0);
      return prisma.task.create({
        data: {
          userId: user.id,
          title: name,
          estimateMin,
          expectedStartAt: s,
          priority: 2,
          status: "todo",
          tags: "测试",
          dueAt: new Date(),
        },
      });
    };
    const a = await mk(`${TASK_TITLE}A`, 16, 20, 45);
    const b = await mk(`${TASK_TITLE}B`, 14, 30, 30);
    // 造一个 14:00–14:40 的固定块，用来验证「撞块顺延」
    const bs = new Date();
    bs.setHours(14, 0, 0, 0);
    await prisma.scheduleBlock.create({
      data: {
        userId: user.id,
        title: "冲突占位",
        startAt: bs,
        endAt: new Date(bs.getTime() + 40 * 60000),
        kind: "meet",
        locked: true,
        status: "planned",
      },
    });
    console.log(JSON.stringify({ a: a.id, b: b.id }));
  } else {
    const tasks = await prisma.task.findMany({
      where: {
        OR: [
          { title: { startsWith: TITLE } },
          { title: { startsWith: TASK_TITLE } },
          { title: { startsWith: ANCHOR_TITLE } },
          { title: { startsWith: "冒烟测试任务" } },
          { title: { startsWith: "草案测试" } },
          { title: { startsWith: "拖动测试" } },
        ],
      },
      select: { id: true },
    });
    for (const t of tasks) {
      await prisma.taskLog.deleteMany({ where: { taskId: t.id } });
      await prisma.scheduleBlock.deleteMany({ where: { taskId: t.id } });
      await prisma.activity.deleteMany({ where: { refId: t.id } });
      await prisma.task.delete({ where: { id: t.id } });
    }
    const orphan = await prisma.scheduleBlock.findMany({
      where: {
        OR: [
          { title: { startsWith: TITLE } },
          { title: { startsWith: TASK_TITLE } },
          { title: { startsWith: ANCHOR_TITLE } },
          { title: { startsWith: "冒烟测试任务" } },
          { title: { startsWith: "草案测试" } },
          { title: { startsWith: "拖动测试" } },
          { title: "冲突占位" },
        ],
      },
      select: { id: true },
    });
    for (const b of orphan) {
      await prisma.scheduleBlock.delete({ where: { id: b.id } });
    }
    console.log(`cleaned ${tasks.length} task(s), ${orphan.length} block(s)`);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
