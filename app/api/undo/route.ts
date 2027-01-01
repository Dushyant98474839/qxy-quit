import { NextResponse } from "next/server";
import { getAuthFlags } from "@/lib/auth";
import { buildPublicStatus } from "@/lib/public-status";
import { readStatus, updateStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isOwner) {
    return NextResponse.json(
      { error: "Owner PIN required to undo logs." },
      { status: 403 }
    );
  }

  let body: { eventId?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  await updateStatus((current) => {
    if (body.eventId) {
      const idx = current.events.findIndex((e) => e.id === body.eventId);
      if (idx !== -1) current.events.splice(idx, 1);
      return current;
    }
    // Undo the most recent smoke or resist event
    for (let i = current.events.length - 1; i >= 0; i--) {
      if (current.events[i].type === "smoke" || current.events[i].type === "resist") {
        current.events.splice(i, 1);
        break;
      }
    }
    return current;
  });

  const status = await buildPublicStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
