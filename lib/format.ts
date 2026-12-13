export function hm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function minutesToHM(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} 分钟`;
  if (m === 0) return `${h} 小时`;
  return `${h} 小时 ${m} 分`;
}

/** 预计用时：没填就说没填，不假装是 30 分钟 */
export function estimateText(min: number | null | undefined): string {
  return min && min > 0 ? minutesToHM(min) : "未估时";
}

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function weekday(d: Date): string {
  return WEEK[d.getDay()];
}

export function dateLabel(d: Date): string {
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${weekday(d)}`;
}

export function dueLabel(d: Date | null): string {
  if (!d) return "无截止";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "今天";
  if (diff === 1) return "明天";
  if (diff === 2) return "后天";
  if (diff < 0) return `逾期 ${Math.abs(diff)} 天`;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function statusLabel(s: string): string {
  return s === "todo" ? "待办" : s === "doing" ? "进行中" : s === "done" ? "已完成" : "已放弃";
}

export function statusClass(s: string): string {
  return s === "doing" ? "pill pill-doing" : s === "done" ? "pill pill-done" : s === "dropped" ? "pill pill-drop" : "pill pill-todo";
}

export function priorityLabel(p: number): string {
  return p === 1 ? "高" : p === 2 ? "中" : "低";
}

export function priorityColor(p: number): string {
  return p === 1 ? "var(--danger)" : p === 2 ? "var(--accent)" : "var(--sub)";
}
