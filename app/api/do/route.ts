import { isAuthed } from "@/lib/auth";
import {
  applyDraft,
  createDraft,
  createTask,
  deferLowestBlock,
  lockBlock,
  moveBlock,
  removeBlock,
  scheduleTask,
  setAiEnabled,
  setTaskStatus,
  updateBlock,
} from "@/lib/actions";

export const dynamic = "force-dynamic";

type Payload = Record<string, unknown>;

function form(payload: Payload): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(payload)) {
    if (v === undefined || v === null) continue;
    fd.append(k, String(v));
  }
  return fd;
}

function str(payload: Payload, key: string): string {
  const v = payload[key];
  return v === undefined || v === null ? "" : String(v);
}

export async function POST(req: Request) {
  if (!(await isAuthed())) {
    return Response.json({ ok: false, message: "请先登录" }, { status: 401 });
  }

  let body: { name?: string; payload?: Payload };
  try {
    body = (await req.json()) as { name?: string; payload?: Payload };
  } catch {
    return Response.json({ ok: false, message: "请求格式有误" }, { status: 400 });
  }

  const name = body.name ?? "";
  const p: Payload = body.payload ?? {};

  try {
    switch (name) {
      case "createTask": {
        const res = await createTask(null, form(p));
        return Response.json(res);
      }
      case "setTaskStatus": {
        await setTaskStatus(form(p));
        return Response.json({ ok: true, message: "" });
      }
      case "lockBlock": {
        await lockBlock(form({ id: str(p, "id"), locked: String(Boolean(p.locked)) }));
        return Response.json({ ok: true, message: "" });
      }
      case "updateBlock": {
        await updateBlock(
          form({
            id: str(p, "id"),
            title: str(p, "title"),
            start: str(p, "start"),
            minutes: str(p, "minutes"),
            kind: str(p, "kind"),
            locked: p.locked ? "on" : "",
          })
        );
        return Response.json({ ok: true, message: "" });
      }
      case "removeBlock": {
        await removeBlock(form({ id: str(p, "id") }));
        return Response.json({ ok: true, message: "" });
      }
      case "deferLowestBlock": {
        await deferLowestBlock(form({}));
        return Response.json({ ok: true, message: "" });
      }
      case "setAiEnabled": {
        await setAiEnabled(form({ enabled: String(Boolean(p.enabled)) }));
        return Response.json({ ok: true, message: "" });
      }
      case "moveBlock": {
        return Response.json(await moveBlock(str(p, "blockId"), Number(p.startMinutes)));
      }
      case "scheduleTask": {
        return Response.json(await scheduleTask(str(p, "taskId")));
      }
      case "createDraft": {
        return Response.json(await createDraft());
      }
      case "applyDraft": {
        const keep = Array.isArray(p.keepTaskIds) ? p.keepTaskIds.map(String) : [];
        return Response.json(await applyDraft(str(p, "revisionId"), keep));
      }
      default:
        return Response.json({ ok: false, message: "未知操作" }, { status: 400 });
    }
  } catch (e) {
    console.error("[api/do]", name, e);
    return Response.json({ ok: false, message: "服务端处理失败，请重试" }, { status: 500 });
  }
}
