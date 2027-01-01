import { NextResponse } from "next/server";
import { buildPublicStatus } from "@/lib/public-status";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await buildPublicStatus();
  if (!status.authState.isFriendAuthorized && !status.authState.isOwner) {
    return NextResponse.json(
      {
        locked: true,
        profileName: status.profile.name,
        resolutionYear: status.profile.resolutionYear,
        authState: status.authState,
      },
      { status: 401 }
    );
  }
  return NextResponse.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}
