import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthFlags } from "@/lib/auth";
import { buildPublicStatus } from "@/lib/public-status";
import { readStatus, updateStatus } from "@/lib/storage";
import { BreathProtocolId } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_PROTOCOLS = new Set<BreathProtocolId>(["calm", "4-7-8", "box"]);

export async function POST(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isOwner) {
    return NextResponse.json(
      { error: "Owner PIN required to log breathing session." },
      { status: 403 }
    );
  }

  let body: { protocol?: BreathProtocolId; durationSec?: number; note?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const protocol: BreathProtocolId =
    body.protocol && ALLOWED_PROTOCOLS.has(body.protocol) ? body.protocol : "calm";
  const durationSec = Math.max(12, Math.min(900, Math.round(Number(body.durationSec ?? 48))));
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 80) : undefined;

  await updateStatus((current) => {
    current.events.push({
      id: `breathe-${crypto.randomUUID().slice(0, 8)}`,
      type: "breathe",
      timestamp: new Date().toISOString(),
      protocol,
      durationSec,
      ...(note ? { note } : {}),
    });
    return current;
  });

  const status = await buildPublicStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
