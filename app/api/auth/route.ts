import { NextResponse } from "next/server";
import {
  checkFriendsPasscode,
  checkOwnerPin,
  createSessionToken,
  FRIEND_COOKIE,
  OWNER_COOKIE,
} from "@/lib/auth";
import { buildPublicStatus } from "@/lib/public-status";
import { readStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { role?: "owner" | "friend" | "logout"; code?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (body.role === "logout") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(OWNER_COOKIE);
    res.cookies.delete(FRIEND_COOKIE);
    return res;
  }

  const { data } = await readStatus();
  const code = typeof body.code === "string" ? body.code : "";

  if (body.role === "owner") {
    const ok = checkOwnerPin(code, data);
    if (!ok) {
      return NextResponse.json({ error: "Wrong owner PIN" }, { status: 401 });
    }
    const token = createSessionToken("owner", data);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(OWNER_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return res;
  }

  if (body.role === "friend") {
    const ok = checkFriendsPasscode(code, data) || checkOwnerPin(code, data);
    if (!ok) {
      return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
    }
    const token = createSessionToken("friend", data);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(FRIEND_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
    return res;
  }

  return NextResponse.json({ error: "Unknown role" }, { status: 400 });
}

export async function GET() {
  const status = await buildPublicStatus();
  return NextResponse.json(status.authState, { headers: { "Cache-Control": "no-store" } });
}
