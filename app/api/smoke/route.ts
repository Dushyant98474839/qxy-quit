import crypto from "crypto";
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
      { error: "Owner PIN required to log cigarettes." },
      { status: 403 }
    );
  }

  let body: { count?: number; note?: string; timestamp?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const count = Math.max(1, Math.min(20, Math.round(Number(body.count ?? 1))));
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 80) : undefined;
  const rawTs = body.timestamp ? new Date(body.timestamp) : new Date();
  const timestamp = Number.isFinite(rawTs.getTime())
    ? rawTs.toISOString()
    : new Date().toISOString();

  await updateStatus((current) => {
    current.events.push({
      id: `smoke-${crypto.randomUUID().slice(0, 8)}`,
      type: "smoke",
      timestamp,
      count,
      ...(note ? { note } : {}),
    });
    return current;
  });

  const status = await buildPublicStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
