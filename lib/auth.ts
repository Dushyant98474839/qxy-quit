import crypto from "crypto";
import { cookies } from "next/headers";
import { QuitStatusData } from "./types";

export const OWNER_COOKIE = "lulu_owner";
export const FRIEND_COOKIE = "lulu_friend";

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(secret, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifySecret(secret: string, stored: string | null): boolean {
  if (!stored) return false;
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(secret, salt, 32);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function getEffectiveSecret(data: QuitStatusData): string {
  return process.env.SESSION_SECRET || data.auth.sessionSecret || "lulu-2027-local";
}

export function createSessionToken(role: "owner" | "friend", data: QuitStatusData): string {
  const secret = getEffectiveSecret(data);
  const payload = `${role}.2027`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
  expectedRole: "owner" | "friend",
  data: QuitStatusData
): boolean {
  if (!token) return false;
  const expected = createSessionToken(expectedRole, data);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function getAuthFlags(data: QuitStatusData): Promise<{
  hasOwnerPin: boolean;
  hasFriendsPasscode: boolean;
  isOwner: boolean;
  isFriendAuthorized: boolean;
}> {
  const hasOwnerPin = Boolean(process.env.OWNER_PIN || data.auth.ownerPinHash);
  const hasFriendsPasscode = Boolean(
    process.env.FRIENDS_PASSCODE || data.auth.friendsPasscodeHash
  );

  const jar = await cookies();
  const ownerCookie = jar.get(OWNER_COOKIE)?.value;
  const friendCookie = jar.get(FRIEND_COOKIE)?.value;

  const isOwner = !hasOwnerPin
    ? true
    : verifySessionToken(ownerCookie, "owner", data);

  const isFriendAuthorized = !hasFriendsPasscode
    ? true
    : isOwner || verifySessionToken(friendCookie, "friend", data);

  return {
    hasOwnerPin,
    hasFriendsPasscode,
    isOwner,
    isFriendAuthorized,
  };
}

export function checkOwnerPin(pin: string, data: QuitStatusData): boolean {
  const trimmed = pin.trim();
  if (!trimmed) return false;
  if (process.env.OWNER_PIN) {
    const a = Buffer.from(trimmed);
    const b = Buffer.from(process.env.OWNER_PIN);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verifySecret(trimmed, data.auth.ownerPinHash);
}

export function checkFriendsPasscode(passcode: string, data: QuitStatusData): boolean {
  const trimmed = passcode.trim();
  if (!trimmed) return false;
  if (process.env.FRIENDS_PASSCODE) {
    const a = Buffer.from(trimmed);
    const b = Buffer.from(process.env.FRIENDS_PASSCODE);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verifySecret(trimmed, data.auth.friendsPasscodeHash);
}
