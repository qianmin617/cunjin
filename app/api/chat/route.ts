import { answerLocal, askModel, type ChatMsg, type Digest } from "@/lib/ai";
import { getCurrentUser, getReview, getToday } from "@/lib/queries";
import { isAuthed } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function buildDigest(): Promise<{ digest: Digest; aiEnabled: boolean }> {
  const user = await getCurrentUser();
  const [review, today] = await Promise.all([getReview(user.id), getToday(user.id)]);

  const longest = [...review.tasks].sort(
    (a, b) =>
      b.logs.reduce((s, l) => s + l.minutes, 0) - a.logs.reduce((s, l) => s + l.minutes, 0),
  )[0];

  return {
    aiEnabled: user.aiEnabled,
    digest: {
      name: user.name,
      range: "最近 7 天",
      totalPlanned: review.totalPlanned,
      totalDone: review.totalDone,
      rate: review.totalPlanned > 0 ? Math.round((review.totalDone / review.totalPlanned) * 100) : 0,
      bias: review.bias,
      todayPlanned: Math.round(
        today.blocks.reduce((s, b) => s + (b.endAt.getTime() - b.startAt.getTime()) / 60000, 0),
      ),
      todayDone: today.logs.reduce((s, l) => s + l.minutes, 0),
      categories: review.categories,
      days: review.days.map((d) => ({
        label: `${d.date.getMonth() + 1}/${d.date.getDate()}`,
        planned: d.planned,
        done: d.done,
      })),
      longestTask: longest ? longest.title : "（暂无）",
      activityCount: review.activities.length,
    },
  };
}

export async function POST(req: Request) {
  if (!(await isAuthed())) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { messages?: ChatMsg[] };
  try {
    body = (await req.json()) as { messages?: ChatMsg[] };
  } catch {
    return Response.json({ answer: "请求格式不对。", source: "local" }, { status: 400 });
  }

  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-6);

  const last = [...messages].reverse().find((m) => m.role === "user");
  if (!last) {
    return Response.json({ answer: "先问点什么吧，比如「今天推进了多久」。", source: "local" });
  }

  const { digest, aiEnabled } = await buildDigest();

  const fromModel = aiEnabled ? await askModel(messages, digest) : null;
  if (fromModel) {
    return Response.json({ answer: fromModel, source: "model" });
  }

  return Response.json({
    answer: answerLocal(last.content, digest),
    source: "local",
    note: !aiEnabled
      ? "AI 已在设置里关闭，当前为本地统计回答"
      : process.env.AI_API_KEY
        ? "模型未响应，已切换到本地统计回答"
        : "未配置 AI_API_KEY，当前为本地统计回答",
  });
}
