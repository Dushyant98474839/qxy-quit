import { NextResponse } from "next/server";
import { getAuthFlags, hashSecret, OWNER_COOKIE, createSessionToken } from "@/lib/auth";
import { buildPublicStatus } from "@/lib/public-status";
import { readStatus, updateStatus } from "@/lib/storage";
import { CurrencyCode } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALLOWED_CURRENCIES: CurrencyCode[] = ["INR", "USD", "EUR", "GBP"];

export async function PATCH(req: Request) {
  const { data } = await readStatus();
  const auth = await getAuthFlags(data);
  if (!auth.isOwner) {
    return NextResponse.json(
      { error: "Owner PIN required to update settings." },
      { status: 403 }
    );
  }

  let body: {
    name?: string;
    yearsSmoked?: number;
    baselineCigsPerDay?: number;
    pricePerPack?: number;
    cigsPerPack?: number;
    currency?: CurrencyCode;
    quitStartDate?: string;
    friendNote?: string;
    newOwnerPin?: string | null;
    newFriendsPasscode?: string | null;
  } = {};

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let issuedOwnerToken: string | null = null;

  await updateStatus((current) => {
    if (typeof body.name === "string") {
      current.profile.name = body.name.trim().slice(0, 32) || "Me";
    }
    if (typeof body.yearsSmoked === "number" && Number.isFinite(body.yearsSmoked)) {
      current.profile.yearsSmoked = Math.max(0, Math.min(30, body.yearsSmoked));
    }
    if (
      typeof body.baselineCigsPerDay === "number" &&
      Number.isFinite(body.baselineCigsPerDay)
    ) {
      current.profile.baselineCigsPerDay = Math.max(
        1,
        Math.min(60, Math.round(body.baselineCigsPerDay))
      );
    }
    if (typeof body.pricePerPack === "number" && Number.isFinite(body.pricePerPack)) {
      current.profile.pricePerPack = Math.max(0, Math.min(5000, body.pricePerPack));
    }
    if (typeof body.cigsPerPack === "number" && Number.isFinite(body.cigsPerPack)) {
      current.profile.cigsPerPack = Math.max(1, Math.min(100, Math.round(body.cigsPerPack)));
    }
    if (body.currency && ALLOWED_CURRENCIES.includes(body.currency)) {
      current.profile.currency = body.currency;
    }
    if (typeof body.friendNote === "string") {
      current.profile.friendNote = body.friendNote.trim().slice(0, 100);
    }
    if (typeof body.quitStartDate === "string") {
      const parsed = new Date(body.quitStartDate);
      if (Number.isFinite(parsed.getTime())) {
        current.profile.quitStartDate = parsed.toISOString();
      }
    }
    if (typeof body.newOwnerPin === "string" && body.newOwnerPin.trim().length > 0) {
      current.auth.ownerPinHash = hashSecret(body.newOwnerPin.trim());
      issuedOwnerToken = createSessionToken("owner", current);
    } else if (body.newOwnerPin === null) {
      current.auth.ownerPinHash = null;
    }

    if (
      typeof body.newFriendsPasscode === "string" &&
      body.newFriendsPasscode.trim().length > 0
    ) {
      current.auth.friendsPasscodeHash = hashSecret(body.newFriendsPasscode.trim());
    } else if (body.newFriendsPasscode === null) {
      current.auth.friendsPasscodeHash = null;
    }

    return current;
  });

  const status = await buildPublicStatus();
  const res = NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  if (issuedOwnerToken) {
    res.cookies.set(OWNER_COOKIE, issuedOwnerToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
