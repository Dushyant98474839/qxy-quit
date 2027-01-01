import { getAuthFlags } from "./auth";
import { buildDailyHistory, computeHealth } from "./health";
import { readStatus } from "./storage";
import { PublicStatusResponse } from "./types";

export function assemblePublicStatus(
  data: Parameters<typeof computeHealth>[0],
  mode: PublicStatusResponse["storageMode"],
  authState: PublicStatusResponse["authState"],
  nowMs: number = Date.now()
): PublicStatusResponse {
  const health = computeHealth(data, nowMs);
  const dailyHistory = buildDailyHistory(data, 42, nowMs);
  const sorted = [...data.events].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return {
    profile: data.profile,
    health,
    recentEvents: sorted.slice(0, 40),
    allEvents: sorted.slice(0, 500),
    missions: Array.isArray(data.missions) ? data.missions : [],
    dailyHistory,
    updatedAt: data.updatedAt,
    storageMode: mode,
    authState,
    needsSetupWarning: mode === "memory",
  };
}

export async function buildPublicStatus(): Promise<PublicStatusResponse> {
  const { data, mode } = await readStatus();
  const authState = await getAuthFlags(data);
  return assemblePublicStatus(data, mode, authState);
}
