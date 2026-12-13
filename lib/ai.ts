export type DigestCategory = {
  category: string;
  minutes: number;
  tasks: number;
  done: number;
  bias: number;
};

export type Digest = {
  name: string;
  range: string;
  totalPlanned: number;
  totalDone: number;
  rate: number;
  bias: number;
  todayPlanned: number;
  todayDone: number;
  categories: DigestCategory[];
  days: { label: string; planned: number; done: number }[];
  longestTask: string;
  activityCount: number;
};

export type ChatMsg = { role: "user" | "assistant"; content: string };

export function minutesToText(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} 分钟`;
  if (m === 0) return `${h} 小时`;
  return `${h} 小时 ${m} 分`;
}

export function digestText(d: Digest): string {
  const cats = d.categories
    .map((c) => `- ${c.category}：实际 ${c.minutes} 分钟，任务 ${c.tasks} 个，完成 ${c.done} 个，估时偏差 ×${c.bias}`)
    .join("\n");
  const days = d.days.map((x) => `- ${x.label}：承诺 ${x.planned} 分钟，实际 ${x.done} 分钟`).join("\n");
  return [
    `用户：${d.name}`,
    `统计区间：${d.range}`,
    `近 7 天承诺 ${d.totalPlanned} 分钟，实际推进 ${d.totalDone} 分钟，推进率 ${d.rate}%`,
    `估时偏差中位数 ×${d.bias}（实际耗时 ÷ 原估时）`,
    `今日：承诺 ${d.todayPlanned} 分钟，实际 ${d.todayDone} 分钟`,
    `最耗时任务：${d.longestTask}`,
    `操作记录条数：${d.activityCount}`,
    `分类归档：\n${cats || "（暂无分类数据）"}`,
    `每日明细：\n${days}`,
  ].join("\n");
}

const SUGGESTIONS = [
  "今天推进了多久？",
  "哪一类最耗时？",
  "估时偏差说明什么？",
  "明天该怎么排？",
];

function topCategory(d: Digest): DigestCategory | null {
  return [...d.categories].sort((a, b) => b.minutes - a.minutes)[0] ?? null;
}

export function answerLocal(q: string, d: Digest): string {
  const text = q.trim();
  const has = (...words: string[]) => words.some((w) => text.includes(w));

  if (has("今天", "今日")) {
    if (d.todayPlanned === 0 && d.todayDone === 0) return "今天还没有时间块，也没有进度日志。先记一条任务、排进时间块，晚上才有账可算。";
    return `今天承诺 ${minutesToText(d.todayPlanned)}，实际推进 ${minutesToText(d.todayDone)}。${
      d.todayDone > d.todayPlanned * 0.8 ? "推进得不错。" : "推进明显低于承诺，看看是不是块排得太满。"
    }`;
  }

  if (has("哪类", "分类", "类别", "最多", "耗时")) {
    const top = topCategory(d);
    if (!top) return "近 7 天还没有按分类的记录。给任务填上「分类」（如 课程设计 / 学习 / 英语），这里就能归档了。";
    const rest = d.categories
      .slice(1, 4)
      .map((c) => `${c.category} ${minutesToText(c.minutes)}`)
      .join("、");
    return `近 7 天最耗时的是「${top.category}」，实际 ${minutesToText(top.minutes)}，共 ${top.tasks} 个任务、完成 ${
      top.done
    } 个。${rest ? `其次是 ${rest}。` : ""}`;
  }

  if (has("偏差", "估时", "准", "估计")) {
    if (d.bias > 1.15) return `你的估时偏差是 ×${d.bias}：实际大约是你预估的 ${d.bias} 倍，偏乐观。建议排程时把估时整体上调 ${Math.round((d.bias - 1) * 100)}%，或者把任务拆小一点。`;
    if (d.bias < 0.85) return `你的估时偏差是 ×${d.bias}：实际比你预估的少，你偏保守，可以适当把估时调低，让日程排得更满一点。`;
    return `你的估时偏差是 ×${d.bias}，很接近 1，说明估时是可信的——这种情况下排出来的日程通常能兑现。`;
  }

  if (has("完成", "效率", "怎么样", "如何", "表现")) {
    return `近 7 天承诺 ${minutesToText(d.totalPlanned)}，实际推进 ${minutesToText(d.totalDone)}，推进率 ${d.rate}%。${
      d.rate >= 70 ? "计划的兑现度不错。" : "计划普遍排得比实际能做的高，建议减少每天排入的任务量。"
    }`;
  }

  if (has("建议", "怎么排", "明天", "下一步", "改进")) {
    const top = topCategory(d);
    const lines = [
      `1. 按你的偏差 ×${d.bias} 排：明天给每个任务乘上这个系数再定时间块。`,
      `2. 承诺别超过实际：近 7 天平均每天实际 ${minutesToText(Math.round(d.totalDone / 7))}，明天照这个量排就够。`,
      top ? `3. 「${top.category}」占了你最多时间，如果它不是重点，明天要主动给它设上限。` : "3. 先给任务填分类，才能看出时间花在哪。",
    ];
    return lines.join("\n");
  }

  if (has("日志", "记录", "操作", "归档")) {
    return `近 7 天一共留下 ${d.activityCount} 条操作记录，系统会在你新建、开始、完成、撤回任务和锁定时间块时自动写入，并按任务分类归档到「分类归档」表里。`;
  }

  return [
    `近 7 天：承诺 ${minutesToText(d.totalPlanned)}，实际 ${minutesToText(d.totalDone)}，推进率 ${d.rate}%，估时偏差 ×${d.bias}。`,
    `可以这样问我：${SUGGESTIONS.join(" / ")}`,
  ].join("\n");
}

export async function askModel(messages: ChatMsg[], d: Digest): Promise<string | null> {  const key = process.env.AI_API_KEY;
  if (!key) return null;

  const base = (process.env.AI_BASE_URL ?? "https://api.deepseek.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL ?? "deepseek-chat";

  const system = [
    "你是一个个人效率复盘助手。只依据下面这份真实统计数据回答，不要编造任何未提供的数字或事件。",
    "回答用中文，控制在 3 句话以内，直接给结论，必要时给一句可执行建议。",
    "如果数据里没有答案，直接说「这份数据里没有这一项」，并告诉用户可以问什么。",
    "",
    digestText(d),
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 400,
        messages: [{ role: "system", content: system }, ...messages.slice(-6)],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const out = data.choices?.[0]?.message?.content?.trim();
    return out && out.length > 0 ? out : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 通用的一次性补全，用于「排程取舍说明」这类短文本 */
async function completeText(system: string, user: string): Promise<string | null> {
  const key = process.env.AI_API_KEY;
  if (!key) return null;
  const base = (process.env.AI_BASE_URL ?? "https://api.deepseek.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL ?? "deepseek-chat";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 120,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const out = data.choices?.[0]?.message?.content?.trim();
    return out && out.length > 0 ? out : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 排程取舍说明：数字由算法算好，模型只负责把它说成人话。
 * 模型不可用时返回 null，调用方回落到模板文案。
 */
export async function explainDraft(facts: string): Promise<string | null> {
  const out = await completeText(
    "你是个人排程助手。根据给定的排程事实，用一句中文说明这次排程的取舍，不超过 40 字。只能使用事实里出现的数字，不要编造，不要加前缀。",
    facts,
  );
  if (!out) return null;
  return out.replace(/\s+/g, "").slice(0, 80);
}
