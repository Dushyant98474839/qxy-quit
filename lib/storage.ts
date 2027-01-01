import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { QuitStatusData } from "./types";

const LOCAL_FILE = path.join(process.cwd(), "data", "status.json");
const BLOB_PATHNAME = "quitit-status.json";

export type StorageMode = "blob" | "file" | "memory";

let memoryFallback: QuitStatusData | null = null;

export function createDefaultStatus(): QuitStatusData {
  return {
    version: 1,
    profile: {
      name: "Me",
      resolutionYear: 2027,
      quitStartDate: "2027-01-01T00:00:00+05:30",
      yearsSmoked: 3,
      baselineCigsPerDay: 8,
      pricePerPack: 350,
      cigsPerPack: 20,
      currency: "INR",
      friendNote: "Rooting for my softer, pinker 2027 lungs!",
    },
    auth: {
      ownerPinHash: null,
      friendsPasscodeHash: null,
      sessionSecret: crypto.randomBytes(24).toString("hex"),
    },
    events: [],
    missions: [],
    updatedAt: new Date().toISOString(),
  };
}

export function getStorageMode(): StorageMode {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return "blob";
  }
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return "memory";
  }
  return "file";
}

function normalizeData(parsed: Partial<QuitStatusData> | null | undefined): QuitStatusData {
  const def = createDefaultStatus();
  if (!parsed || typeof parsed !== "object") return def;
  return {
    version: typeof parsed.version === "number" ? parsed.version : 1,
    profile: {
      ...def.profile,
      ...(parsed.profile ?? {}),
    },
    auth: {
      ...def.auth,
      ...(parsed.auth ?? {}),
      sessionSecret: parsed.auth?.sessionSecret || def.auth.sessionSecret,
    },
    events: Array.isArray(parsed.events) ? parsed.events : [],
    missions: Array.isArray(parsed.missions) ? parsed.missions : [],
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : def.updatedAt,
  };
}

async function readFromBlob(): Promise<QuitStatusData> {
  const { list } = await import("@vercel/blob");
  const { blobs } = await list({ prefix: BLOB_PATHNAME });
  const exact = blobs.find((b) => b.pathname === BLOB_PATHNAME) ?? blobs[0];
  if (!exact) {
    const seed = createDefaultStatus();
    await writeToBlob(seed);
    return seed;
  }
  // Cache-busted fetch so overwrites reflect immediately
  const sep = exact.url.includes("?") ? "&" : "?";
  const res = await fetch(`${exact.url}${sep}t=${Date.now()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch blob status (${res.status})`);
  }
  const json = (await res.json()) as Partial<QuitStatusData>;
  return normalizeData(json);
}

async function writeToBlob(data: QuitStatusData): Promise<void> {
  const { put } = await import("@vercel/blob");
  const payload = JSON.stringify(data, null, 2);
  await put(BLOB_PATHNAME, payload, {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
  });
}

async function readFromFile(): Promise<QuitStatusData> {
  try {
    const raw = await fs.readFile(LOCAL_FILE, "utf8");
    return normalizeData(JSON.parse(raw) as Partial<QuitStatusData>);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      const seed = createDefaultStatus();
      await writeToFile(seed);
      return seed;
    }
    throw err;
  }
}

async function writeToFile(data: QuitStatusData): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  const tmpFile = `${LOCAL_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmpFile, LOCAL_FILE);
}

export async function readStatus(): Promise<{
  data: QuitStatusData;
  mode: StorageMode;
}> {
  const mode = getStorageMode();
  if (mode === "blob") {
    try {
      const data = await readFromBlob();
      return { data, mode: "blob" };
    } catch {
      // Fallback safely if blob fetch fails transiently
      if (memoryFallback) return { data: memoryFallback, mode: "memory" };
      const seed = createDefaultStatus();
      memoryFallback = seed;
      return { data: seed, mode: "memory" };
    }
  }
  if (mode === "file") {
    try {
      const data = await readFromFile();
      return { data, mode: "file" };
    } catch {
      if (memoryFallback) return { data: memoryFallback, mode: "memory" };
      const seed = createDefaultStatus();
      memoryFallback = seed;
      return { data: seed, mode: "memory" };
    }
  }
  if (!memoryFallback) {
    memoryFallback = createDefaultStatus();
  }
  return { data: memoryFallback, mode: "memory" };
}

export async function updateStatus(
  mutator: (current: QuitStatusData) => QuitStatusData | Promise<QuitStatusData>
): Promise<{ data: QuitStatusData; mode: StorageMode }> {
  const { data: current, mode } = await readStatus();
  const next = await mutator(structuredClone(current));
  next.updatedAt = new Date().toISOString();

  if (mode === "blob") {
    await writeToBlob(next);
    memoryFallback = next;
    return { data: next, mode: "blob" };
  }
  if (mode === "file") {
    await writeToFile(next);
    memoryFallback = next;
    return { data: next, mode: "file" };
  }
  memoryFallback = next;
  return { data: next, mode: "memory" };
}

export function getPublicJsonSnapshot(data: QuitStatusData) {
  return {
    version: data.version,
    profile: data.profile,
    events: data.events,
    updatedAt: data.updatedAt,
  };
}
