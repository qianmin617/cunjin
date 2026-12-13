import { prisma } from "./db";

export type ActivityType =
  | "task.create"
  | "task.start"
  | "task.done"
  | "task.revert"
  | "task.drop"
  | "block.create"
  | "block.lock"
  | "block.update"
  | "block.remove"
  | "block.defer";

export function categoryOf(tags: string | null | undefined): string {
  const first = (tags ?? "")
    .split(/[,，、/]/)
    .map((s) => s.trim())
    .filter(Boolean)[0];
  return first ?? "未分类";
}

export async function recordActivity(input: {
  userId: string;
  type: ActivityType;
  title: string;
  category?: string;
  minutes?: number;
  refId?: string;
}): Promise<void> {
  await prisma.activity.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title.slice(0, 120),
      category: input.category ?? "未分类",
      minutes: input.minutes ?? 0,
      refId: input.refId ?? null,
    },
  });
}

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  "task.create": "新建",
  "task.start": "开始",
  "task.done": "完成",
  "task.revert": "撤回",
  "task.drop": "放弃",
  "block.create": "排入",
  "block.lock": "锁定",
  "block.update": "改块",
  "block.remove": "移出",
  "block.defer": "顺延",
};
