"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Info, X } from "lucide-react";
import { callAction } from "@/lib/client-api";
import { minutesToHM } from "@/lib/format";

export default function SoftLimitNotice({ committed, limit }: { committed: number; limit: number }) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);
  const [pending, startTransition] = useTransition();

  if (committed <= limit || dismissed) return null;

  const over = committed - limit;

  function defer() {
    startTransition(async () => {
      try {
        await callAction("deferLowestBlock");
        router.refresh();
      } catch {
        // 顺延失败时保留提醒，用户可再点一次
      }
    });
  }

  return (
    <div className="soft-note mb-4" role="status" aria-live="polite">
      <Info size={15} strokeWidth={1.8} className="mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-[12.5px] font-medium">
          今天排了 {minutesToHM(committed)}，比 8 小时的舒适线多了 {minutesToHM(over)}。
        </p>
        <p className="text-[11.5px] mt-0.5" style={{ opacity: 0.85 }}>
          不影响你继续排，只是提醒一句：排太满的时候，最先崩的往往是晚上。
        </p>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <button type="button" className="btn !h-7 !text-[11.5px]" disabled={pending} onClick={defer}>
            {pending ? "处理中…" : "顺延最低优先级的一项"}
          </button>
          <button type="button" className="btn !h-7 !text-[11.5px]" onClick={() => setDismissed(true)}>
            知道了，今天就这样
          </button>
        </div>
      </div>
      <button
        type="button"
        className="shrink-0 opacity-60 hover:opacity-100"
        onClick={() => setDismissed(true)}
        aria-label="关闭提醒"
      >
        <X size={14} strokeWidth={1.8} />
      </button>
    </div>
  );
}
