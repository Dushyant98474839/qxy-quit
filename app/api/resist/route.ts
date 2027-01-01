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
      { error: "Owner PIN required to log a win." },
      { status: 403 }
    );
  }

  let body: { note?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const note = typeof body.note === "string" ? body.note.trim().slice(0, 80) : undefined;

  await updateStatus((current) => {
    current.events.push({
      id: `resist-${crypto.randomUUID().slice(0, 8)}`,
      type: "resist",
      timestamp: new Date().toISOString(),
      ...(note ? { note } : {}),
    });
    return current;
  });

  const status = await buildPublicStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
