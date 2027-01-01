import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthFlags } from "@/lib/auth";
import { buildPublicStatus } from "@/lib/public-status";
import { readStatus, updateStatus } from "@/lib/storage";
import { MoodId } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_MOODS = new Set<MoodId>(["steady", "hopeful", "stressed", "proud", "tired"]);

export async function POST(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isOwner) {
    return NextResponse.json(
      { error: "Owner PIN required to check in." },
      { status: 403 }
    );
  }

  let body: { mood?: MoodId; cravingLevel?: number; note?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const mood: MoodId = body.mood && ALLOWED_MOODS.has(body.mood) ? body.mood : "steady";
  const cravingLevel = Math.max(1, Math.min(5, Math.round(Number(body.cravingLevel ?? 2))));
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 120) : undefined;

  await updateStatus((current) => {
    current.events.push({
      id: `checkin-${crypto.randomUUID().slice(0, 8)}`,
      type: "checkin",
      timestamp: new Date().toISOString(),
      mood,
      cravingLevel,
      ...(note ? { note } : {}),
    });
    return current;
  });

  const status = await buildPublicStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
