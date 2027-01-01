import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthFlags } from "@/lib/auth";
import { buildPublicStatus } from "@/lib/public-status";
import { readStatus, updateStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

const ALLOWED_EMOJIS = new Set(["💗", "🌷", "✨", "🫶", "🌿", "🍓"]);

export async function POST(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isFriendAuthorized && !auth.isOwner) {
    return NextResponse.json(
      { error: "Friend passcode required to send a cheer." },
      { status: 403 }
    );
  }

  let body: { from?: string; note?: string; emoji?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const from = typeof body.from === "string" ? body.from.trim().slice(0, 24) : "A friend";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 80) : undefined;
  const emoji = body.emoji && ALLOWED_EMOJIS.has(body.emoji) ? body.emoji : "💗";

  await updateStatus((current) => {
    current.events.push({
      id: `cheer-${crypto.randomUUID().slice(0, 8)}`,
      type: "cheer",
      timestamp: new Date().toISOString(),
      from: from || "A friend",
      emoji,
      ...(note ? { note } : {}),
    });
    return current;
  });

  const status = await buildPublicStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
