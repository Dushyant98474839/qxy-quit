import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthFlags } from "@/lib/auth";
import { buildPublicStatus } from "@/lib/public-status";
import { readStatus, updateStatus } from "@/lib/storage";
import { MissionCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set<MissionCategory>([
  "health",
  "family",
  "money",
  "fitness",
  "freedom",
]);

export async function POST(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isOwner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { title?: string; category?: MissionCategory; imageUrl?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 140) : "";
  const imageUrl =
    typeof body.imageUrl === "string" &&
    body.imageUrl.startsWith("data:image/") &&
    body.imageUrl.length < 300_000
      ? body.imageUrl
      : undefined;
  if (!title && !imageUrl) {
    return NextResponse.json({ error: "Mission text or photo required" }, { status: 400 });
  }
  const category: MissionCategory =
    body.category && ALLOWED_CATEGORIES.has(body.category) ? body.category : "health";

  await updateStatus((current) => {
    const list = Array.isArray(current.missions) ? current.missions : [];
    list.unshift({
      id: `mission-${crypto.randomUUID().slice(0, 8)}`,
      title,
      category,
      ...(imageUrl ? { imageUrl } : {}),
      done: false,
      createdAt: new Date().toISOString(),
    });
    current.missions = list;
    return current;
  });

  return NextResponse.json(await buildPublicStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PATCH(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isOwner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { id?: string; done?: boolean } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  await updateStatus((current) => {
    const list = Array.isArray(current.missions) ? current.missions : [];
    const item = list.find((m) => m.id === body.id);
    if (item) {
      item.done = Boolean(body.done);
      item.completedAt = item.done ? new Date().toISOString() : undefined;
    }
    current.missions = list;
    return current;
  });

  return NextResponse.json(await buildPublicStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function DELETE(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isOwner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { id?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }

  await updateStatus((current) => {
    const list = Array.isArray(current.missions) ? current.missions : [];
    current.missions = list.filter((m) => m.id !== body.id);
    return current;
  });

  return NextResponse.json(await buildPublicStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}
