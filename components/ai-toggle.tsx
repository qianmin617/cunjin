"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { callAction } from "@/lib/client-api";

export default function AiToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onClick() {
    if (pending) return;
    setPending(true);
    try {
      await callAction("setAiEnabled", { enabled: !enabled });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" className="btn !h-7 !text-[11.5px]" disabled={pending} onClick={onClick}>
      {enabled ? "关闭 AI" : "开启 AI"}
    </button>
  );
}
