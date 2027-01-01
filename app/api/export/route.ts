import { NextResponse } from "next/server";
import { getAuthFlags } from "@/lib/auth";
import { getPublicJsonSnapshot, readStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isFriendAuthorized && !auth.isOwner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snapshot = getPublicJsonSnapshot(data);
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="oxy-2027-status.json"',
      "Cache-Control": "no-store",
    },
  });
}
