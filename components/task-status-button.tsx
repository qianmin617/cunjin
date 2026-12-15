"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { callAction } from "@/lib/client-api";

export default function TaskStatusButton({
  id,
  status,
  title,
  children,
}: {
  id: string;
  status: string;
  title: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onClick() {
    if (pending) return;
    setPending(true);
    try {
      await callAction("setTaskStatus", { id, status });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" className="btn !h-7 !px-2" title={title} disabled={pending} onClick={onClick}>
      {children}
    </button>
  );
}
