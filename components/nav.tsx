"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ChartColumn, ListTodo, Settings, SunMedium } from "lucide-react";

const items = [
  { href: "/today", label: "今日", icon: SunMedium },
  { href: "/tasks", label: "任务", icon: ListTodo },
  { href: "/week", label: "日程", icon: CalendarDays },
  { href: "/review", label: "复盘", icon: ChartColumn },
  { href: "/settings", label: "设置", icon: Settings },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <>
      <aside
        className="hidden md:flex w-[212px] shrink-0 flex-col border-r px-3 py-5 sticky top-0 h-dvh"
        style={{ borderColor: "var(--line)", background: "var(--card)" }}
      >
        <div className="px-2 pb-4">
          <div className="text-[15px] font-semibold tracking-wide">寸进</div>
          <div className="text-[11.5px] muted mt-0.5">任务与日程工作台</div>
        </div>
        <nav className="flex flex-col gap-1">
          {items.map((it) => {
            const active = pathname === it.href;
            const Icon = it.icon;
            return (
              <Link key={it.href} href={it.href} className="nav-item" data-active={active}>
                <Icon size={16} strokeWidth={1.8} />
                {it.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto px-2 text-[11.5px] muted leading-relaxed">
          本地 SQLite
          <br />
          点时间块可编辑，右键更多
        </div>
      </aside>

      <div
        className="md:hidden sticky top-0 z-20 flex gap-0.5 overflow-x-auto border-b px-2 py-2"
        style={{ borderColor: "var(--line)", background: "var(--card)" }}
      >
        {items.map((it) => {
          const active = pathname === it.href;
          const Icon = it.icon;
          return (
            <Link
              key={it.href}
              href={it.href}
              className="nav-item shrink-0 !px-2 !text-[12.5px] !gap-1.5"
              data-active={active}
            >
              <Icon size={14} strokeWidth={1.8} />
              {it.label}
            </Link>
          );
        })}
      </div>
    </>
  );
}
