"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { User } from "firebase/auth";
import {
  BookOpen,
  CalendarDays,
  Check,
  CloudFog,
  Eye,
  Flame,
  Heart,
  HeartPulse,
  Home,
  Lock,
  Settings,
  Share2,
  Undo2,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import {
  buildDailyHistory,
  computeHealth,
  formatDuration,
  formatMoney,
} from "@/lib/health";
import {
  completeUserOnboarding,
  createStory,
  deleteUserAccount,
  ensureUserWorkspace,
  isFirebaseConfigured,
  saveCloudStatus,
  signOutUser,
  subscribeAuth,
  subscribeCloudStatus,
  subscribeFriendsCircle,
  subscribeIncomingCheers,
  subscribeIncomingRequests,
  subscribeOutgoingRequests,
} from "@/lib/firebase/service";
import { playSoftChime } from "@/lib/sound";
import { useOverlayBackHandler } from "@/lib/useHistoryBack";
import {
  AppNavTab,
  BreathProtocolId,
  FriendRequest,
  FriendSummary,
  MedicalConditionId,
  MissionCategory,
  MoodId,
  PublicStatusResponse,
  QuitEvent,
  QuitStatusData,
  StoryVisibility,
  UserMission,
} from "@/lib/types";
import { AuthModal } from "./AuthModal";
import { BreathingStudio } from "./BreathingStudio";
import { CelebrationOverlay, CelebrationPayload } from "./CelebrationOverlay";
import { FriendCircle } from "./FriendCircle";
import { JournalView } from "./JournalView";
import { LungMascot } from "./LungMascot";
import { OnboardingScreen } from "./OnboardingScreen";
import { ProgressCalendar } from "./ProgressCalendar";
import { RecoveryDashboard } from "./RecoveryDashboard";
import { SettingsModal } from "./SettingsModal";

interface QuitAppProps {
  initialStatus: PublicStatusResponse | null;
  lockedMeta?: {
    profileName: string;
    resolutionYear: number;
    hasFriendsPasscode: boolean;
  } | null;
  initialMode?: "owner" | "friends";
}

const SMOKE_TAGS = ["stress", "coffee", "habit", "friends", "break"];
const CHEER_EMOJIS = ["💗", "🌷", "✨", "🫶", "🌿", "🍓"];
const BOOP_LINES = [
  "hehee, soft little boop!",
  "breathing with you, always",
  "every calm minute counts",
  "proud of you for checking in",
  "my lobes feel lighter already!",
];

const NAV_ITEMS: { id: AppNavTab; label: string; icon: typeof Home }[] = [
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "recovery", label: "Recovery", icon: HeartPulse },
  { id: "home", label: "Home", icon: Home },
  { id: "circle", label: "Circle", icon: Users },
  { id: "journal", label: "Journal", icon: BookOpen },
];

function buildClientPublicStatus(
  data: QuitStatusData,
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
    storageMode: "firebase",
    authState: {
      hasOwnerPin: false,
      hasFriendsPasscode: false,
      isOwner: true,
      isFriendAuthorized: true,
    },
    needsSetupWarning: false,
  };
}

export function QuitApp({
  initialStatus,
  lockedMeta,
  initialMode = "owner",
}: QuitAppProps) {
  const [status, setStatus] = useState<PublicStatusResponse | null>(initialStatus);
  const [viewMode, setViewMode] = useState<"owner" | "friends">(
    initialMode === "friends" || (initialStatus && !initialStatus.authState.isOwner)
      ? "friends"
      : "owner"
  );
  const [activeTab, setActiveTab] = useState<AppNavTab>("home");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [burst, setBurst] = useState<"smoke" | "sparkle" | "cheer" | "boop" | null>(null);
  const [boopQuote, setBoopQuote] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Firebase state
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [fbSummary, setFbSummary] = useState<FriendSummary | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured || initialMode === "friends");
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [cloudData, setCloudData] = useState<QuitStatusData | null>(null);
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [incomingCheers, setIncomingCheers] = useState<QuitEvent[]>([]);
  const cloudDataRef = useRef<QuitStatusData | null>(null);
  const fbSummaryRef = useRef<FriendSummary | null>(null);
  const onboardingInFlightRef = useRef(false);

  // Drawers & modals
  const [showSmokeDrawer, setShowSmokeDrawer] = useState(false);
  const [smokeCount, setSmokeCount] = useState(1);
  const [smokeNote, setSmokeNote] = useState("");
  const [showBreathModal, setShowBreathModal] = useState(false);

  const [showCheerDrawer, setShowCheerDrawer] = useState(false);
  const [cheerFrom, setCheerFrom] = useState("");
  const [cheerNote, setCheerNote] = useState("");
  const [cheerEmoji, setCheerEmoji] = useState("💗");

  const [showSettings, setShowSettings] = useState(false);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const [showPinModal, setShowPinModal] = useState<"owner" | "friend" | null>(
    lockedMeta ? "friend" : null
  );
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [celebration, setCelebration] = useState<CelebrationPayload | null>(null);

  useEffect(() => {
    cloudDataRef.current = cloudData;
  }, [cloudData]);
  useEffect(() => {
    fbSummaryRef.current = fbSummary;
  }, [fbSummary]);

  // Restore sound preference
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lulu_sound");
      if (saved === "0") setSoundEnabled(false);
    } catch {
      // Ignore storage errors
    }
  }, []);

  function toggleSound() {
    setSoundEnabled((cur) => {
      const next = !cur;
      try {
        window.localStorage.setItem("lulu_sound", next ? "1" : "0");
      } catch {
        // Ignore
      }
      if (next) playSoftChime("toggle", true);
      return next;
    });
  }

  // Gentle chime when user completes today's daily rituals
  const prevQuestsRef = useRef<number | null>(initialStatus?.health.retention.questsDoneCount ?? null);
  useEffect(() => {
    if (!status) return;
    const qDone = status.health.retention.questsDoneCount;
    const qTotal = status.health.retention.dailyQuests.length;
    if (
      prevQuestsRef.current !== null &&
      qDone === qTotal &&
      prevQuestsRef.current < qTotal
    ) {
      playSoftChime("quest", soundEnabled);
    }
    prevQuestsRef.current = qDone;
  }, [status, soundEnabled]);

  // Automatically celebrate whenever a brand-new badge unlocks! (Stored per-user in localStorage)
  const badgesBaselineReadyRef = useRef(false);
  useEffect(() => {
    if (!status || !authReady || (isFirebaseConfigured && initialMode === "owner" && !fbUser)) return;
    const storageKey = `oxy_seen_badges_${fbUser?.uid ?? "local"}`;
    const unlocked = status.health.retention.badges.filter((b) => b.unlocked);

    try {
      const savedRaw = window.localStorage.getItem(storageKey);
      if (!savedRaw) {
        // First time on this device: snapshot currently unlocked badges quietly so old badges don't spam
        window.localStorage.setItem(storageKey, JSON.stringify(unlocked.map((b) => b.id)));
        badgesBaselineReadyRef.current = true;
        return;
      }
      const seen = new Set<string>(JSON.parse(savedRaw) as string[]);
      const newlyUnlocked = unlocked.find((b) => !seen.has(b.id));
      if (newlyUnlocked) {
        seen.add(newlyUnlocked.id);
        window.localStorage.setItem(storageKey, JSON.stringify(Array.from(seen)));
        playSoftChime("levelup", soundEnabled);
        setBurst("sparkle");
        setTimeout(() => setBurst((cur) => (cur === "sparkle" ? null : cur)), 2200);
        setCelebration({
          kind: "badge",
          title: newlyUnlocked.title,
          subtitle: newlyUnlocked.detail,
          icon: newlyUnlocked.icon,
          accent: newlyUnlocked.accent,
        });
      }
      badgesBaselineReadyRef.current = true;
    } catch {
      // Ignore storage errors
    }
  }, [status, authReady, fbUser, initialMode, soundEnabled]);

const VALID_TABS: readonly AppNavTab[] = ["home", "recovery", "calendar", "circle", "journal"];

function parseTabFromHash(): AppNavTab | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.replace(/^#/, "").trim().toLowerCase();
  return (VALID_TABS as readonly string[]).includes(raw) ? (raw as AppNavTab) : null;
}

function tabUrl(tab: AppNavTab): string {
  if (typeof window === "undefined") return "";
  const base = window.location.pathname + window.location.search;
  return tab === "home" ? base : `${base}#${tab}`;
}

function switchTabUrl(tab: AppNavTab, mode: "push" | "replace") {
  if (typeof window === "undefined") return;
  const state = { oxyTab: tab, oxyOverlays: [] as string[] };
  if (mode === "replace") {
    window.history.replaceState(state, "", tabUrl(tab));
  } else {
    window.history.pushState(state, "", tabUrl(tab));
  }
}

function switchTab(tab: AppNavTab) {
    if (tab !== activeTab) {
      playSoftChime("nav", soundEnabled);
      setActiveTab(tab);
      switchTabUrl(tab, "push");
    }
  }

  // Hydrate initial tab from URL hash and keep phone Back button synced with tab history
  useEffect(() => {
    const hashTab = parseTabFromHash();
    const initialTab: AppNavTab = hashTab ?? "home";
    if (hashTab && hashTab !== "home") {
      setActiveTab(hashTab);
    }
    const existing =
      window.history.state && typeof window.history.state === "object"
        ? (window.history.state as { oxyTab?: unknown; oxyOverlays?: unknown })
        : null;
    if (!existing || !(VALID_TABS as readonly string[]).includes(String(existing.oxyTab))) {
      switchTabUrl(initialTab, "replace");
    }

    function onPopState(e: PopStateEvent) {
      const stateTab = e.state && typeof e.state === "object" ? (e.state as { oxyTab?: unknown }).oxyTab : null;
      const resolved: AppNavTab =
        typeof stateTab === "string" && (VALID_TABS as readonly string[]).includes(stateTab)
          ? (stateTab as AppNavTab)
          : parseTabFromHash() ?? "home";
      setActiveTab((prev) => (prev === resolved ? prev : resolved));
    }

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Register overlays so pressing phone Back closes them before navigating away
  useOverlayBackHandler(showSettings, () => setShowSettings(false), "settings");
  useOverlayBackHandler(
    showAuthDialog && !needsOnboarding,
    () => setShowAuthDialog(false),
    "auth"
  );
  useOverlayBackHandler(showBreathModal, () => setShowBreathModal(false), "breath");
  useOverlayBackHandler(showSmokeDrawer, () => setShowSmokeDrawer(false), "smoke");
  useOverlayBackHandler(showCheerDrawer, () => setShowCheerDrawer(false), "cheer");
  useOverlayBackHandler(
    Boolean(showPinModal && !lockedMeta),
    () => setShowPinModal(null),
    "pin"
  );
  useOverlayBackHandler(Boolean(celebration), () => setCelebration(null), "celebration");

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const triggerBurst = useCallback((kind: "smoke" | "sparkle" | "cheer" | "boop") => {
    setBurst(kind);
    setTimeout(() => setBurst((cur) => (cur === kind ? null : cur)), 2200);
  }, []);

  // Live 1s ticker for clean streak timer
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Close modals on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setShowSettings(false);
        if (!needsOnboarding) setShowAuthDialog(false);
        setShowBreathModal(false);
        setShowSmokeDrawer(false);
        setShowCheerDrawer(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [needsOnboarding]);

  // Firebase Auth & real-time Firestore subscriptions
  useEffect(() => {
    if (!isFirebaseConfigured || initialMode === "friends") return;

    let unsubState: (() => void) | null = null;
    let unsubFriends: (() => void) | null = null;
    let unsubCheers: (() => void) | null = null;
    let unsubInReq: (() => void) | null = null;
    let unsubOutReq: (() => void) | null = null;

    const unsubAuth = subscribeAuth(async (user) => {
      unsubState?.();
      unsubFriends?.();
      unsubCheers?.();
      unsubInReq?.();
      unsubOutReq?.();
      unsubState = null;
      unsubFriends = null;
      unsubCheers = null;
      unsubInReq = null;
      unsubOutReq = null;

      setFbUser(user);
      if (!user) {
        setAuthReady(true);
        setFbSummary(null);
        setNeedsOnboarding(false);
        setCloudData(null);
        setFriends([]);
        setIncomingRequests([]);
        setOutgoingRequests([]);
        setIncomingCheers([]);
        if (initialStatus) setStatus(initialStatus);
        return;
      }

      try {
        // Every new Firebase account starts cleanly in Firestore (never polluted by local seed file!)
        const { data, summary, needsOnboarding: missingProfile } =
          await ensureUserWorkspace(user);

        // Don't overwrite freshly submitted profile if onboarding just completed
        if (!onboardingInFlightRef.current) {
          setFbSummary(summary);
          setCloudData(data);
          setStatus(buildClientPublicStatus(data));
          setNeedsOnboarding(missingProfile);
        }
        setViewMode("owner");
        setAuthReady(true);

        unsubState = subscribeCloudStatus(user.uid, (remote) => {
          setCloudData(remote);
          setStatus(buildClientPublicStatus(remote));
        });

        unsubFriends = subscribeFriendsCircle(user.uid, (list) => {
          setFriends(list);
        });

        unsubInReq = subscribeIncomingRequests(user.uid, (reqs) => {
          setIncomingRequests(reqs);
        });

        unsubOutReq = subscribeOutgoingRequests(user.uid, (reqs) => {
          setOutgoingRequests(reqs);
        });

        unsubCheers = subscribeIncomingCheers(user.uid, (cheers) => {
          setIncomingCheers(cheers);
        });
      } catch (err) {
        setAuthReady(true);
        flashToast(
          err instanceof Error ? `Cloud sync issue: ${err.message}` : "Could not sync Firebase"
        );
      }
    });

    return () => {
      unsubAuth();
      unsubState?.();
      unsubFriends?.();
      unsubCheers?.();
      unsubInReq?.();
      unsubOutReq?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMode]);

  // Merge cloud incoming cheers seamlessly into visible status
  useEffect(() => {
    if (!fbUser || !cloudData || incomingCheers.length === 0) return;
    const existingIds = new Set(cloudData.events.map((e) => e.id));
    const fresh = incomingCheers.filter((c) => !existingIds.has(c.id));
    if (fresh.length === 0) return;
    const merged: QuitStatusData = {
      ...cloudData,
      events: [...cloudData.events, ...fresh],
      updatedAt: new Date().toISOString(),
    };
    setCloudData(merged);
    setStatus(buildClientPublicStatus(merged));
    if (fresh.some((c) => Date.now() - new Date(c.timestamp).getTime() < 20_000)) {
      triggerBurst("cheer");
      playSoftChime("cheer", soundEnabled);
      flashToast(`${fresh[0].from ?? "A buddy"} just sent you a cheer!`);
    }
    if (fbSummaryRef.current) {
      void saveCloudStatus(fbUser, merged, fbSummaryRef.current).then((s) => setFbSummary(s));
    }
  }, [incomingCheers, fbUser, cloudData, flashToast, soundEnabled, triggerBurst]);

  // Gentle auto-refresh for friends read-only view
  useEffect(() => {
    if (viewMode !== "friends" || !status || fbUser) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/status", { cache: "no-store" });
        if (res.ok) {
          const next = (await res.json()) as PublicStatusResponse;
          setStatus(next);
        }
      } catch {
        // Ignore silent poll errors
      }
    }, 15000);
    return () => clearInterval(id);
  }, [viewMode, status, fbUser]);

  // Helper to persist mutations to either Firestore OR local/Blob API
  async function mutateCloud(updater: (cur: QuitStatusData) => QuitStatusData) {
    if (!fbUser || !cloudDataRef.current) return false;
    const next = updater(structuredClone(cloudDataRef.current));
    next.updatedAt = new Date().toISOString();
    setCloudData(next);
    setStatus(buildClientPublicStatus(next));
    const savedSummary = await saveCloudStatus(fbUser, next, fbSummaryRef.current ?? undefined);
    setFbSummary(savedSummary);
    return true;
  }

  async function refreshLocalStatus() {
    const res = await fetch("/api/status", { cache: "no-store" });
    if (res.ok) {
      const next = (await res.json()) as PublicStatusResponse;
      setStatus(next);
      return next;
    }
    return null;
  }

  const isGuestLocked = isFirebaseConfigured && initialMode === "owner" && !fbUser;

  function requireAuth(message: string): boolean {
    if (isGuestLocked) {
      flashToast(message);
      playSoftChime("pop", soundEnabled);
      setShowAuthDialog(true);
      return false;
    }
    return true;
  }

  async function handleLogSmoke() {
    if (!requireAuth("Sign in first so your smoke log is saved safely.")) return;
    setBusy(true);
    try {
      const ev: QuitEvent = {
        id: `smoke-${Date.now().toString(36)}`,
        type: "smoke",
        timestamp: new Date().toISOString(),
        count: smokeCount,
        ...(smokeNote.trim() ? { note: smokeNote.trim().slice(0, 80) } : {}),
      };
      if (fbUser && cloudDataRef.current) {
        await mutateCloud((c) => {
          c.events.push(ev);
          return c;
        });
      } else {
        const res = await fetch("/api/smoke", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ count: smokeCount, note: smokeNote }),
        });
        if (res.status === 403) {
          setShowPinModal("owner");
          return;
        }
        if (!res.ok) throw new Error("Failed");
        setStatus((await res.json()) as PublicStatusResponse);
      }
      setShowSmokeDrawer(false);
      setSmokeCount(1);
      setSmokeNote("");
      triggerBurst("smoke");
      playSoftChime("smoke", soundEnabled);
      flashToast("Logged honestly. Next breath is fresher.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteBreath(protocol: BreathProtocolId, durationSec: number) {
    if (isGuestLocked) {
      flashToast("Great breath! Sign in to save sessions & build your streak.");
      return;
    }
    try {
      if (fbUser && cloudDataRef.current) {
        await mutateCloud((c) => {
          c.events.push({
            id: `breathe-${Date.now().toString(36)}`,
            type: "breathe",
            timestamp: new Date().toISOString(),
            protocol,
            durationSec,
          });
          return c;
        });
      } else {
        const res = await fetch("/api/breathe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ protocol, durationSec }),
        });
        if (res.ok) setStatus((await res.json()) as PublicStatusResponse);
      }
      triggerBurst("sparkle");
      flashToast("Breath reset saved!");
    } catch {
      flashToast("Completed locally — great breath!");
    }
  }

  async function handleCheckIn(mood: MoodId, cravingLevel: number, note: string) {
    if (!requireAuth("Sign in first so your daily check-in is saved safely.")) return;
    setBusy(true);
    try {
      if (fbUser && cloudDataRef.current) {
        await mutateCloud((c) => {
          c.events.push({
            id: `checkin-${Date.now().toString(36)}`,
            type: "checkin",
            timestamp: new Date().toISOString(),
            mood,
            cravingLevel,
            ...(note.trim() ? { note: note.trim().slice(0, 120) } : {}),
          });
          return c;
        });
      } else {
        const res = await fetch("/api/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mood, cravingLevel, note }),
        });
        if (res.status === 403) {
          setShowPinModal("owner");
          return;
        }
        if (!res.ok) throw new Error("Failed");
        setStatus((await res.json()) as PublicStatusResponse);
      }
      triggerBurst("sparkle");
      playSoftChime("quest", soundEnabled);
      flashToast("Check-in saved!");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendPublicCheer() {
    setBusy(true);
    try {
      const res = await fetch("/api/cheer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: cheerFrom.trim() || "A friend",
          note: cheerNote.trim(),
          emoji: cheerEmoji,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      setStatus((await res.json()) as PublicStatusResponse);
      setShowCheerDrawer(false);
      setCheerNote("");
      triggerBurst("cheer");
      playSoftChime("cheer", soundEnabled);
      flashToast("Cheer sent straight to Oxy!");
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo(eventId?: string) {
    if (!requireAuth("Sign in to manage your saved logs.")) return;
    setBusy(true);
    try {
      if (fbUser && cloudDataRef.current) {
        await mutateCloud((c) => {
          if (eventId) {
            const idx = c.events.findIndex((e) => e.id === eventId);
            if (idx !== -1) c.events.splice(idx, 1);
          } else {
            for (let i = c.events.length - 1; i >= 0; i--) {
              if (c.events[i].type === "smoke" || c.events[i].type === "resist") {
                c.events.splice(i, 1);
                break;
              }
            }
          }
          return c;
        });
        flashToast("Entry removed");
        playSoftChime("undo", soundEnabled);
      } else {
        const res = await fetch("/api/undo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(eventId ? { eventId } : {}),
        });
        if (res.ok) {
          setStatus((await res.json()) as PublicStatusResponse);
          flashToast("Entry removed");
          playSoftChime("undo", soundEnabled);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(payload: Record<string, unknown>) {
    if (isGuestLocked) {
      setShowAuthDialog(true);
      throw new Error("Sign in first to save your profile safely.");
    }
    if (fbUser) {
      if (!cloudDataRef.current) {
        throw new Error("Still loading your Firestore profile — wait a moment and try again.");
      }
      const next = structuredClone(cloudDataRef.current);
      if (typeof payload.name === "string") next.profile.name = payload.name.trim() || "Me";
      if (typeof payload.yearsSmoked === "number") next.profile.yearsSmoked = payload.yearsSmoked;
      if (typeof payload.baselineCigsPerDay === "number")
        next.profile.baselineCigsPerDay = payload.baselineCigsPerDay;
      if (typeof payload.pricePerPack === "number") next.profile.pricePerPack = payload.pricePerPack;
      if (typeof payload.cigsPerPack === "number") next.profile.cigsPerPack = payload.cigsPerPack;
      if (typeof payload.currency === "string")
        next.profile.currency = payload.currency as QuitStatusData["profile"]["currency"];
      if (typeof payload.friendNote === "string") next.profile.friendNote = payload.friendNote;
      if (typeof payload.quitStartDate === "string") {
        const parsed = new Date(payload.quitStartDate);
        if (Number.isFinite(parsed.getTime())) {
          next.profile.quitStartDate = parsed.toISOString();
        }
      }

      // Save everything atomically (public card, @username, private age/medical condition, AND baseline/events)
      if (typeof payload.username === "string" && typeof payload.age === "number") {
        const { data, summary } = await completeUserOnboarding(
          fbUser,
          {
            displayName: next.profile.name,
            username: payload.username,
            age: payload.age,
            country: typeof payload.country === "string" ? payload.country : "",
            medicalCondition: (payload.medicalCondition as MedicalConditionId) ?? "none",
            yearsSmoked: next.profile.yearsSmoked,
            baselineCigsPerDay: next.profile.baselineCigsPerDay,
            friendNote: next.profile.friendNote,
          },
          next
        );
        setCloudData(data);
        setFbSummary(summary);
        setNeedsOnboarding(false);
        setStatus(buildClientPublicStatus(data));
      } else {
        await mutateCloud(() => next);
      }
      flashToast("All changes saved to Firebase!");
      return;
    }
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(j.error || "Could not save settings");
    }
    setStatus((await res.json()) as PublicStatusResponse);
    flashToast("Settings saved!");
  }

  async function handleResetLogs() {
    if (!requireAuth("Sign in to manage your account logs.")) return;
    if (fbUser && cloudDataRef.current) {
      await mutateCloud((c) => {
        c.events = [];
        c.profile.quitStartDate = new Date().toISOString();
        return c;
      });
      flashToast("Fresh start ready.");
      return;
    }
    const res = await fetch("/api/reset", { method: "POST" });
    if (!res.ok) throw new Error("Could not reset");
    setStatus((await res.json()) as PublicStatusResponse);
    flashToast("Fresh start ready.");
  }

  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!showPinModal) return;
    setPinError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: showPinModal, code: pinInput }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setPinError(j.error || "Wrong passcode");
        return;
      }
      const next = await refreshLocalStatus();
      if (next) setViewMode(showPinModal === "owner" ? "owner" : "friends");
      setPinInput("");
      setShowPinModal(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    const url = `${window.location.origin}/friends`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      playSoftChime("copy", soundEnabled);
      flashToast("Friends link copied!");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      flashToast("Share /friends with your buddies!");
    }
  }

  function handleBoop() {
    playSoftChime("boop", soundEnabled);
    const activeMissionTitles = (status?.missions ?? [])
      .filter((m) => !m.done)
      .map((m) => `remember: ${m.title}`);
    const pool =
      activeMissionTitles.length > 0 && Math.random() < 0.55
        ? activeMissionTitles
        : BOOP_LINES;
    const quote = pool[Math.floor(Math.random() * pool.length)];
    setBoopQuote(quote);
    setTimeout(() => setBoopQuote((cur) => (cur === quote ? null : cur)), 2800);
  }

  async function handleAddMission(title: string, category: MissionCategory, imageUrl?: string) {
    if (!requireAuth("Sign in first to save your missions safely.")) return;
    const newMission: UserMission = {
      id: `mission-${Date.now().toString(36)}`,
      title: title.slice(0, 140),
      category,
      ...(imageUrl ? { imageUrl } : {}),
      done: false,
      createdAt: new Date().toISOString(),
    };
    if (fbUser && cloudDataRef.current) {
      await mutateCloud((c) => {
        c.missions = [newMission, ...(Array.isArray(c.missions) ? c.missions : [])];
        return c;
      });
    } else {
      const res = await fetch("/api/missions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, category, imageUrl }),
      });
      if (res.ok) setStatus((await res.json()) as PublicStatusResponse);
    }
    playSoftChime("pop", soundEnabled);
    flashToast("Mission added — Oxy will remind you!");
  }

  async function handleToggleMission(id: string, done: boolean) {
    if (!requireAuth("Sign in first to update your missions.")) return;
    if (fbUser && cloudDataRef.current) {
      await mutateCloud((c) => {
        const list = Array.isArray(c.missions) ? c.missions : [];
        const item = list.find((m) => m.id === id);
        if (item) {
          item.done = done;
          item.completedAt = done ? new Date().toISOString() : undefined;
        }
        c.missions = list;
        return c;
      });
    } else {
      const res = await fetch("/api/missions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, done }),
      });
      if (res.ok) setStatus((await res.json()) as PublicStatusResponse);
    }
    if (done) {
      const mission = (status?.missions ?? []).find((m) => m.id === id);
      playSoftChime("levelup", soundEnabled);
      triggerBurst("sparkle");
      setCelebration({
        kind: "mission",
        title: mission?.title || "Personal Mission",
        subtitle: "You set a promise for yourself and kept it. Be proud of this step!",
        imageUrl: mission?.imageUrl,
        mission: mission ? { ...mission, done: true } : undefined,
      });
    } else {
      playSoftChime("tap", soundEnabled);
    }
  }

  async function handleDeleteMission(id: string) {
    if (!requireAuth("Sign in first to delete missions.")) return;
    if (fbUser && cloudDataRef.current) {
      await mutateCloud((c) => {
        c.missions = (Array.isArray(c.missions) ? c.missions : []).filter((m) => m.id !== id);
        return c;
      });
    } else {
      const res = await fetch("/api/missions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) setStatus((await res.json()) as PublicStatusResponse);
    }
    playSoftChime("undo", soundEnabled);
    flashToast("Mission removed.");
  }

  async function handleShareMission(mission: UserMission, visibility: StoryVisibility) {
    if (!fbUser || !fbSummaryRef.current || !cloudDataRef.current) {
      flashToast("Sign in to share mission badges.");
      return;
    }
    if (!mission.done || mission.sharedStoryId) {
      flashToast("This mission badge has already been shared.");
      return;
    }

    const storyText = mission.title
      ? `Completed my mission: "${mission.title}"`
      : "Completed a personal quit mission!";
    const storyId = await createStory({
      author: fbSummaryRef.current,
      text: storyText,
      imageUrl: mission.imageUrl,
      visibility,
      circleFriendUids: friends.map((f) => f.uid),
      tag: "milestone",
      isMissionBadge: true,
      missionCategory: mission.category,
    });

    await mutateCloud((c) => {
      const list = Array.isArray(c.missions) ? c.missions : [];
      const item = list.find((m) => m.id === mission.id);
      if (item && !item.sharedStoryId) {
        item.sharedStoryId = storyId;
        item.sharedVisibility = visibility;
      }
      c.missions = list;
      return c;
    });

    playSoftChime("cheer", soundEnabled);
    triggerBurst("sparkle");
    flashToast(
      visibility === "circle"
        ? "Mission badge shared with your buddies!"
        : "Mission badge shared globally!"
    );
  }

  const allEvents = useMemo(
    () => status?.allEvents ?? status?.recentEvents ?? [],
    [status]
  );

  const cheersList = useMemo(
    () => allEvents.filter((e) => e.type === "cheer"),
    [allEvents]
  );

  // 1) Wait cleanly for Firebase session hydration
  if (!authReady) {
    return (
      <main
        className="flex min-h-screen items-center justify-center p-6"
        style={{
          background: "linear-gradient(155deg, #FFF7FA 0%, #F4ECEE 100%)",
        }}
      >
        <div className="glass-card flex flex-col items-center gap-3 rounded-[32px] px-8 py-7 text-center">
          <span className="font-display text-2xl font-bold text-[#2C2327]">oxy.</span>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#EFE4E8]">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#E882A0] to-[#39A97E]" />
          </div>
          <p className="text-[11px] font-semibold text-[#8A7980]">
            Loading your account...
          </p>
        </div>
      </main>
    );
  }

  // 2) Guests can browse freely — only block signed-in users whose profile is still incomplete!
  if (isFirebaseConfigured && initialMode === "owner" && fbUser && needsOnboarding && cloudData) {
    return (
      <OnboardingScreen
        user={fbUser}
        currentData={cloudData}
        onComplete={(data, summary) => {
          onboardingInFlightRef.current = true;
          setCloudData(data);
          setFbSummary(summary);
          setNeedsOnboarding(false);
          setStatus(buildClientPublicStatus(data));
          flashToast(`Welcome @${summary.username}!`);
          setTimeout(() => {
            onboardingInFlightRef.current = false;
          }, 2500);
        }}
      />
    );
  }

  // Locked friends passcode gate
  if (!status) {
    return (
      <main
        className="flex min-h-screen items-center justify-center p-5"
        style={{
          background: "linear-gradient(155deg, #FFF7FA 0%, #F2EBEE 100%)",
        }}
      >
        <div className="glass-card w-full max-w-sm rounded-[34px] p-7 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFE7EF] text-[#D85A7F]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#2C2327]">
            oxy. {lockedMeta?.resolutionYear ?? 2027}
          </h1>
          <p className="mt-1 text-xs font-medium text-[#7D6D73]">
            Enter the friend passcode to peek at {lockedMeta?.profileName ?? "this"}&apos;s journey
          </p>
          <form onSubmit={handlePinSubmit} className="mt-5 space-y-3">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Passcode"
              className="w-full rounded-2xl border border-[#E9DCE0] bg-white px-4 py-3 text-center text-sm font-bold outline-none focus:border-[#E88CA6]"
              autoFocus
            />
            {pinError && (
              <p className="text-xs font-bold text-[#C84E6B]">{pinError}</p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#2C2327] py-3 text-sm font-bold text-white transition hover:bg-[#43353B]"
            >
              {busy ? "Opening..." : "Open Progress"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const { health, profile, authState } = status;
  const stage = health.stage;
  const isOwnerView = viewMode === "owner" && (authState.isOwner || Boolean(fbUser));

  const streakAnchor = health.lastSmokeAt
    ? Math.max(
        new Date(health.lastSmokeAt).getTime(),
        new Date(profile.quitStartDate).getTime()
      )
    : new Date(profile.quitStartDate).getTime();
  const liveStreakMs = Math.max(0, nowMs - streakAnchor);
  const liveBestStreakMs = Math.max(health.longestStreakMs, liveStreakMs);
  const isAtPersonalBest = liveStreakMs > 0 && liveStreakMs >= health.longestStreakMs - 1000;

  const hasUndoableEvent = status.recentEvents.some(
    (e) => e.type === "smoke" || e.type === "resist"
  );

  // Subtle SVG circular gauge math for Hero Recovery Dial
  const ringR = 23;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(100, health.score)) / 100);

  const greeting = (() => {
    const h = new Date(nowMs).getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div
      className="relative min-h-screen transition-colors duration-700"
      style={{
        background: `radial-gradient(circle at 12% 10%, ${stage.glowA} 0%, transparent 45%), radial-gradient(circle at 88% 85%, ${stage.glowB} 0%, transparent 48%), linear-gradient(160deg, ${stage.bgFrom} 0%, ${stage.bgTo} 100%)`,
      }}
    >
      <div className="grain-overlay" />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1040px] gap-6 px-4 pb-28 pt-5 sm:px-6 lg:pb-12 lg:pt-8">
        {/* Desktop Floating Navigation Rail */}
        <aside className="hidden lg:flex lg:w-[228px] lg:shrink-0 lg:flex-col lg:gap-4">
          <div className="glass-card sticky top-8 flex flex-col gap-5 rounded-[32px] p-5">
            {/* Brand */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-display text-2xl font-bold tracking-tight text-[#2C2327]">
                  oxy.
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white"
                  style={{ backgroundColor: stage.accent }}
                >
                  {profile.resolutionYear}
                </span>
              </div>
              <button
                type="button"
                onClick={toggleSound}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5EEEC] text-[#6B5A60] transition hover:bg-[#EBE0DD]"
                title={soundEnabled ? "Mute chimes" : "Enable chimes"}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
            </div>

            {/* Menu buttons */}
            <nav className="flex flex-col gap-1" aria-label="Primary navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const isHome = item.id === "home";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 text-left text-xs transition ${
                      isHome
                        ? active
                          ? "my-1 bg-gradient-to-r from-[#FF6F9A] to-[#DF4271] py-3 font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(223,66,113,0.58)] ring-2 ring-[#FFD4E1]"
                          : "my-1 border border-[#F5CBD9] bg-gradient-to-r from-[#FFF1F5] to-[#FFE4EC] py-3 font-extrabold text-[#B8385F] shadow-[0_6px_16px_-10px_rgba(223,66,113,0.45)] hover:from-[#FFE8EF] hover:to-[#FFD8E4]"
                        : active
                          ? "bg-[#2C2327] py-2.5 font-bold text-white shadow-sm"
                          : "py-2.5 font-bold text-[#6D5C62] hover:bg-white/80 hover:text-[#2C2327]"
                    }`}
                  >
                    <Icon className={`shrink-0 ${isHome ? "h-[18px] w-[18px]" : "h-4 w-4"}`} />
                    <span className="flex-1">{item.label}</span>
                    {item.id === "circle" && (incomingRequests.length > 0 || friends.length > 0) && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                          incomingRequests.length > 0
                            ? "bg-[#FF5B8A] text-white"
                            : active
                              ? "bg-white/20 text-white"
                              : "bg-[#FFEDF3] text-[#C84A72]"
                        }`}
                      >
                        {incomingRequests.length > 0 ? incomingRequests.length : friends.length}
                      </span>
                    )}
                    {isHome && health.retention.questsDoneCount < health.retention.dailyQuests.length && (
                      <span
                        className={`h-2 w-2 rounded-full ${
                          active ? "bg-white" : "bg-[#E84D7B]"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Unified Account / Sync / Settings footer */}
            <div className="space-y-2 border-t border-[#F0E5E8] pt-4">
              <button
                type="button"
                onClick={() => {
                  playSoftChime("pop", soundEnabled);
                  setShowSettings(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-2xl border border-[#EFE5E8] bg-white/80 p-2.5 text-left transition hover:bg-white"
                title="Account, sync & settings"
              >
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4ECEE] text-[#5C4B51]">
                  {fbUser?.photoURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={fbUser.photoURL}
                      alt=""
                      className="h-9 w-9 rounded-xl object-cover"
                    />
                  ) : (
                    <Settings className="h-4 w-4" />
                  )}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                      fbUser ? "bg-[#2E9D70]" : "bg-[#5B94CC]"
                    }`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-extrabold text-[#2C2327]">
                    {fbUser ? fbSummary?.displayName || fbUser.displayName || profile.name : "Settings & Sync"}
                  </p>
                  <p className="truncate text-[9px] font-semibold text-[#8E7D83]">
                    {fbUser
                      ? fbSummary?.username
                        ? `@${fbSummary.username} · Synced`
                        : "Synced · Preferences"
                      : isFirebaseConfigured
                        ? "Sign in & preferences"
                        : "Local JSON · Preferences"}
                  </p>
                </div>
                <Settings className="h-3.5 w-3.5 shrink-0 text-[#9B8A90]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  playSoftChime("tap", soundEnabled);
                  setViewMode((m) => (m === "owner" ? "friends" : "owner"));
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5EEEC] py-2 text-[10px] font-bold text-[#615056] transition hover:bg-[#EBE0DD]"
              >
                <Eye className="h-3 w-3" />
                {viewMode === "owner" ? "Preview friends view" : "Back to my view"}
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Column */}
        <main className="mx-auto flex w-full max-w-[600px] flex-1 flex-col">
          {/* Mobile & Compact Header */}
          <header className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="font-display text-2xl font-bold tracking-tight text-[#2C2327]">
                oxy.
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white"
                style={{ backgroundColor: stage.accent }}
              >
                {profile.resolutionYear}
              </span>
            </div>

            <div className="hidden lg:block">
              <p className="text-[11px] font-bold text-[#8A7980]">
                {greeting}, {profile.name}
              </p>
              <h1 className="font-display text-xl font-semibold text-[#2C2327]">
                {activeTab === "home"
                  ? "Today with Oxy"
                  : activeTab === "recovery"
                    ? "Recovery Science"
                    : activeTab === "calendar"
                      ? "Progress Calendar"
                      : activeTab === "circle"
                        ? "Friend Circle"
                        : "Journal & Badges"}
              </h1>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Mobile sound & account */}
              <button
                type="button"
                onClick={toggleSound}
                className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-[#65545A] transition hover:bg-white lg:hidden"
                aria-label="Toggle sound"
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>

              {!isOwnerView && !fbUser && authState.hasOwnerPin && (
                <button
                  type="button"
                  onClick={() => {
                    setPinError(null);
                    setShowPinModal("owner");
                  }}
                  className="glass-pill inline-flex h-9 items-center gap-1 rounded-full px-3 text-[11px] font-bold text-[#615056]"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Owner
                </button>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-[#65545A] transition hover:bg-white"
                aria-label="Share friends link"
                title="Copy friends link"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#2F9E72]" /> : <Share2 className="h-3.5 w-3.5" />}
              </button>

              {isOwnerView && (
                <button
                  type="button"
                  onClick={() => {
                    playSoftChime("pop", soundEnabled);
                    setShowSettings(true);
                  }}
                  className="glass-pill relative flex h-9 w-9 items-center justify-center rounded-full text-[#65545A] transition hover:bg-white lg:hidden"
                  aria-label="Settings and account sync"
                  title="Settings & Sync"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span
                    className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-white ${
                      fbUser ? "bg-[#2E9D70]" : "bg-[#5B94CC]"
                    }`}
                  />
                </button>
              )}
            </div>
          </header>

          {/* Friends read-only banner */}
          {!isOwnerView && (
            <div className="mb-3 flex flex-col items-center gap-1 text-center">
              <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-bold text-[#7B5F69]">
                <Heart className="h-3 w-3 fill-[#FF8FAB] text-[#FF8FAB]" />
                Cheering on {profile.name}&apos;s {profile.resolutionYear} journey
              </span>
              {profile.friendNote && (
                <p className="text-xs font-medium text-[#7F6E74]">{profile.friendNote}</p>
              )}
            </div>
          )}

          {/* Optional subtle persistence hint */}
          {status.needsSetupWarning && (
            <div className="mb-3 rounded-2xl border border-[#F2D7BA] bg-[#FFF5E9]/90 px-3.5 py-2 text-center text-[11px] font-semibold text-[#8E5B35]">
              Temporary memory mode — connect <strong>Firebase</strong> or{" "}
              <strong>Vercel Blob</strong> to persist across reloads.
            </div>
          )}

          {/* ================= HOME TAB (Calm, Focused, Alive) ================= */}
          {activeTab === "home" && (
            <div className="space-y-4 animate-fade-up">
              {/* Hero Oxy Sanctuary Card */}
              <section className="glass-card relative overflow-hidden rounded-[36px] px-5 pb-6 pt-5 sm:px-7">
                {/* Speech Bubble */}
                <div className="mx-auto mb-1 w-fit max-w-[92%] rounded-full border border-[#F1E4E8] bg-white/95 px-4 py-1.5 text-center text-xs font-semibold text-[#4B3B41] shadow-xs transition-all">
                  {boopQuote ?? (isGuestLocked ? "Sign in so I can remember your journey!" : health.moodMessage)}
                </div>

                {/* Living Lulu */}
                <LungMascot
                  health={health}
                  burst={burst}
                  onBoop={handleBoop}
                />

                {/* Meaningful Recovery Gauge Row */}
                <button
                  type="button"
                  onClick={() => switchTab("recovery")}
                  className="group mt-1 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#F2E7EA] bg-white/75 p-3.5 text-left transition hover:bg-white"
                >
                  <div className="flex items-center gap-3">
                    <div className="relative h-14 w-14 shrink-0">
                      <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90">
                        <circle
                          cx="28"
                          cy="28"
                          r={ringR}
                          fill="none"
                          stroke="#EFE4E7"
                          strokeWidth="5.5"
                        />
                        <circle
                          cx="28"
                          cy="28"
                          r={ringR}
                          fill="none"
                          stroke={stage.accent}
                          strokeWidth="5.5"
                          strokeLinecap="round"
                          strokeDasharray={ringCirc}
                          strokeDashoffset={ringOffset}
                          className="transition-all duration-700"
                        />
                      </svg>
                      <span
                        className="font-display absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums"
                        style={{ color: stage.accent }}
                      >
                        {health.score}
                      </span>
                    </div>
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A898F]">
                        Lung Recovery Index
                      </p>
                      <p className="font-display text-base font-semibold leading-tight text-[#2C2327]">
                        {isGuestLocked ? "Ready when you are" : stage.label}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#7D6C72]">
                        {isGuestLocked
                          ? "Sign in to track recovery & savings"
                          : `CO ${health.bio.coPercentCleared}% clear · ${formatMoney(health.moneySaved, profile.currency)} total saved`}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F5EEEC] px-3 py-1.5 text-[10px] font-bold text-[#5C4B51] transition group-hover:bg-[#2C2327] group-hover:text-white">
                    Breakdown →
                  </span>
                </button>
              </section>

              {/* Primary Action Row (Clean, Honest, Un-gameable) */}
              {isOwnerView ? (
                <section className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        playSoftChime("pop", soundEnabled);
                        setShowBreathModal(true);
                      }}
                      className="flex items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#37A97C] to-[#56C296] px-4 py-3.5 text-sm font-extrabold text-white shadow-[0_12px_24px_-12px_rgba(47,158,114,0.65)] transition hover:-translate-y-0.5 active:translate-y-0"
                    >
                      <Wind className="h-4.5 w-4.5" />
                      Breathe
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!requireAuth("Sign in to log a cigarette and save your history safely.")) return;
                        playSoftChime("pop", soundEnabled);
                        setShowSmokeDrawer((v) => !v);
                      }}
                      disabled={busy}
                      className="flex items-center justify-center gap-2 rounded-full border border-[#F0CCD6] bg-white/90 px-4 py-3.5 text-sm font-extrabold text-[#A54A64] shadow-xs transition hover:-translate-y-0.5 hover:bg-[#FFF3F6] active:translate-y-0 disabled:opacity-60"
                    >
                      <CloudFog className="h-4.5 w-4.5" />
                      I smoked
                    </button>
                  </div>

                  {/* Honest, guilt-free Smoke Drawer with live impact preview */}
                  {showSmokeDrawer && (
                    <div className="glass-card animate-fade-up rounded-[26px] p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#3B2E33]">
                            No guilt — honest logs build real data
                          </p>
                          <p className="text-[10px] font-medium text-[#8C757D]">
                            {smokeCount} cig dips index ~{health.slipImpactEstimate * smokeCount} pts &amp; pauses CO clearance ~12h
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-full bg-[#F7EFF1] px-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              playSoftChime("tap", soundEnabled);
                              setSmokeCount((c) => Math.max(1, c - 1));
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm font-bold text-[#6E545C]"
                          >
                            −
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold tabular-nums">
                            {smokeCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              playSoftChime("tap", soundEnabled);
                              setSmokeCount((c) => Math.min(10, c + 1));
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm font-bold text-[#6E545C]"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="mb-3 flex flex-wrap gap-1.5">
                        {SMOKE_TAGS.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              playSoftChime("tap", soundEnabled);
                              setSmokeNote((cur) => (cur === tag ? "" : tag));
                            }}
                            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                              smokeNote === tag
                                ? "bg-[#D96987] text-white"
                                : "bg-[#F6EEF0] text-[#78636A] hover:bg-[#EFE1E5]"
                            }`}
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          value={smokeNote}
                          onChange={(e) => setSmokeNote(e.target.value)}
                          placeholder="What triggered it? (optional)"
                          maxLength={80}
                          className="min-w-0 flex-1 rounded-full border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-medium outline-none focus:border-[#D96987]"
                        />
                        <button
                          type="button"
                          onClick={handleLogSmoke}
                          disabled={busy}
                          className="shrink-0 rounded-full bg-[#2C2327] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#43353B]"
                        >
                          Log
                        </button>
                      </div>
                    </div>
                  )}

                  {hasUndoableEvent && !showSmokeDrawer && !isGuestLocked && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => handleUndo()}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold text-[#9A888E] transition hover:bg-white/70 hover:text-[#5E4D53]"
                      >
                        <Undo2 className="h-3 w-3" />
                        Undo last entry
                      </button>
                    </div>
                  )}
                </section>
              ) : (
                <section className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      playSoftChime("pop", soundEnabled);
                      setShowCheerDrawer((v) => !v);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F47B9E] to-[#FF96B4] py-3.5 text-sm font-bold text-white shadow-[0_12px_26px_-10px_rgba(244,123,158,0.65)] transition hover:-translate-y-0.5 active:translate-y-0"
                  >
                    <Heart className="h-4 w-4 fill-white" />
                    Send a cheer to {profile.name}
                  </button>

                  {showCheerDrawer && (
                    <div className="glass-card animate-fade-up rounded-[26px] p-4">
                      <div className="mb-3 flex justify-center gap-2">
                        {CHEER_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              playSoftChime("tap", soundEnabled);
                              setCheerEmoji(em);
                            }}
                            className={`flex h-9 w-9 items-center justify-center rounded-full text-lg transition ${
                              cheerEmoji === em
                                ? "scale-110 bg-[#FFE4EC] ring-2 ring-[#FF8FAB]/50"
                                : "bg-[#F9F1F3]"
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          value={cheerFrom}
                          onChange={(e) => setCheerFrom(e.target.value)}
                          placeholder="Your name"
                          maxLength={24}
                          className="rounded-full border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-medium outline-none focus:border-[#FF8FAB] sm:w-32"
                        />
                        <input
                          value={cheerNote}
                          onChange={(e) => setCheerNote(e.target.value)}
                          placeholder="You've got this!!"
                          maxLength={80}
                          className="min-w-0 flex-1 rounded-full border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-medium outline-none focus:border-[#FF8FAB]"
                        />
                        <button
                          type="button"
                          onClick={handleSendPublicCheer}
                          disabled={busy}
                          className="shrink-0 rounded-full bg-[#2C2327] px-4 py-2 text-xs font-bold text-white"
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 4 Clean Streak & Impact Stat Tiles */}
              {isGuestLocked ? (
                <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[28px] px-5 py-4">
                  <div>
                    <p className="text-xs font-extrabold text-[#2C2327]">
                      Save your streak, insights &amp; money saved
                    </p>
                    <p className="text-[11px] font-medium text-[#7D6C72]">
                      Sign in so nothing you log is ever lost when cookies refresh.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playSoftChime("pop", soundEnabled);
                      setShowAuthDialog(true);
                    }}
                    className="shrink-0 rounded-full bg-[#2C2327] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#43353B]"
                  >
                    Sign in / Sign up
                  </button>
                </section>
              ) : (
              <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="glass-card rounded-[24px] p-3.5 text-center">
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#9A898F]">
                    Current Streak
                  </p>
                  <p className="font-display mt-1 text-lg font-bold text-[#2C2327] tabular-nums">
                    {formatDuration(liveStreakMs)}
                  </p>
                </div>
                <div className="glass-card rounded-[24px] p-3.5 text-center">
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#9A898F]">
                    {isAtPersonalBest ? "Best · Now" : "Best Streak"}
                  </p>
                  <p className="font-display mt-1 text-lg font-bold text-[#2C2327] tabular-nums">
                    {formatDuration(liveBestStreakMs)}
                  </p>
                </div>
                <div className="glass-card rounded-[24px] p-3.5 text-center">
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#9A898F]">
                    Today
                  </p>
                  <p
                    className={`font-display mt-1 text-lg font-bold tabular-nums ${
                      health.cigsToday > 0 ? "text-[#C55B76]" : "text-[#2E986D]"
                    }`}
                  >
                    {health.cigsToday} {health.cigsToday === 1 ? "cig" : "cigs"}
                  </p>
                </div>
                <div className="glass-card rounded-[24px] p-3.5 text-center">
                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#9A898F]">
                    Total Saved
                  </p>
                  <p
                    className={`font-display mt-1 text-lg font-bold tabular-nums ${
                      health.moneySaved < 0 ? "text-[#C55B76]" : "text-[#2E986D]"
                    }`}
                  >
                    {formatMoney(health.moneySaved, profile.currency)}
                  </p>
                </div>
              </section>
              )}

              {/* Healthy Daily Ritual Loop (only when signed in) */}
              {isOwnerView && !isGuestLocked && (
                <section className="glass-card rounded-[30px] p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flame className="h-4 w-4 text-[#DF7F4D]" />
                      <h2 className="font-display text-base font-semibold text-[#2C2327]">
                        Daily Ritual
                      </h2>
                    </div>
                    <span className="rounded-full bg-[#F5EEEC] px-2.5 py-1 text-[10px] font-extrabold text-[#5D4C52] tabular-nums">
                      {health.retention.questsDoneCount}/{health.retention.dailyQuests.length} done
                    </span>
                  </div>

                  <div className="space-y-2">
                    {health.retention.dailyQuests.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          if (q.done) return;
                          if (q.actionKind === "breathe") {
                            playSoftChime("pop", soundEnabled);
                            setShowBreathModal(true);
                          } else if (q.actionKind === "checkin") {
                            switchTab("journal");
                          }
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                          q.done
                            ? "border-[#C7ECDA] bg-[#F2FBF6]"
                            : "border-[#F0E5E8] bg-white/80 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                              q.done
                                ? "bg-[#38AA7C] text-white"
                                : "border-2 border-[#E3D5D9] bg-white"
                            }`}
                          >
                            {q.done && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <div>
                            <p
                              className={`text-xs font-bold ${
                                q.done ? "text-[#227753] line-through" : "text-[#2C2327]"
                              }`}
                            >
                              {q.title}
                            </p>
                            <p className="text-[10px] font-medium text-[#85757B]">
                              {q.detail}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            q.done
                              ? "bg-[#DDF5E8] text-[#227753]"
                              : "bg-[#F5EEEC] text-[#6F5E64]"
                          }`}
                        >
                          {q.done ? "Done" : "Start →"}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ================= RECOVERY TAB ================= */}
          {activeTab === "recovery" &&
            (isGuestLocked ? (
              <div className="glass-card animate-fade-up rounded-[32px] p-8 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCEEF2] text-[#C65276]">
                  <HeartPulse className="h-6 w-6" />
                </div>
                <h2 className="font-display text-xl font-semibold text-[#2C2327]">
                  Your personal recovery insights
                </h2>
                <p className="mx-auto mt-1.5 max-w-xs text-xs font-medium leading-relaxed text-[#7D6C72]">
                  Sign in to track your Lung Recovery Index, projected curve, trigger patterns, and clinical milestones safely in the cloud.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playSoftChime("pop", soundEnabled);
                    setShowAuthDialog(true);
                  }}
                  className="mt-5 rounded-full bg-[#2C2327] px-6 py-3 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#43353B]"
                >
                  Sign in / Create account
                </button>
              </div>
            ) : (
              <RecoveryDashboard
                health={health}
                profile={profile}
                soundEnabled={soundEnabled}
              />
            ))}

          {/* ================= CALENDAR TAB ================= */}
          {activeTab === "calendar" &&
            (isGuestLocked ? (
              <div className="glass-card animate-fade-up rounded-[32px] p-8 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF7F1] text-[#2E986D]">
                  <CalendarDays className="h-6 w-6" />
                </div>
                <h2 className="font-display text-xl font-semibold text-[#2C2327]">
                  Your progress calendar
                </h2>
                <p className="mx-auto mt-1.5 max-w-xs text-xs font-medium leading-relaxed text-[#7D6C72]">
                  Sign in so every clean day, slip, and breathing session is saved permanently to your account.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playSoftChime("pop", soundEnabled);
                    setShowAuthDialog(true);
                  }}
                  className="mt-5 rounded-full bg-[#2C2327] px-6 py-3 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#43353B]"
                >
                  Sign in / Create account
                </button>
              </div>
            ) : (
              <ProgressCalendar
                events={allEvents}
                quitStartDate={profile.quitStartDate}
                isOwner={isOwnerView}
                soundEnabled={soundEnabled}
                onDeleteEvent={(id) => void handleUndo(id)}
              />
            ))}

          {/* ================= CIRCLE TAB ================= */}
          {activeTab === "circle" && (
            <FriendCircle
              user={fbUser}
              mySummary={fbSummary}
              friends={friends}
              incomingRequests={incomingRequests}
              outgoingRequests={outgoingRequests}
              cheers={cheersList}
              myName={profile.name}
              nowMs={nowMs}
              soundEnabled={soundEnabled}
              onOpenAuth={() => setShowAuthDialog(true)}
              onShareLink={() => void handleShare()}
              onToast={flashToast}
            />
          )}

          {/* ================= JOURNAL TAB ================= */}
          {activeTab === "journal" &&
            (isGuestLocked ? (
              <div className="glass-card animate-fade-up rounded-[32px] p-8 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4E8] text-[#C2782E]">
                  <BookOpen className="h-6 w-6" />
                </div>
                <h2 className="font-display text-xl font-semibold text-[#2C2327]">
                  Your missions, check-ins &amp; badges
                </h2>
                <p className="mx-auto mt-1.5 max-w-xs text-xs font-medium leading-relaxed text-[#7D6C72]">
                  Sign in before adding missions or reflections so your progress and photos are saved safely and never lost.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playSoftChime("pop", soundEnabled);
                    setShowAuthDialog(true);
                  }}
                  className="mt-5 rounded-full bg-[#2C2327] px-6 py-3 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#43353B]"
                >
                  Sign in / Create account
                </button>
              </div>
            ) : (
              <JournalView
                events={allEvents}
                missions={status.missions ?? []}
                health={health}
                isOwner={isOwnerView}
                canShareBadge={Boolean(fbUser)}
                soundEnabled={soundEnabled}
                onCheckIn={handleCheckIn}
                onAddMission={handleAddMission}
                onToggleMission={handleToggleMission}
                onShareMission={handleShareMission}
                onDeleteMission={handleDeleteMission}
              />
            ))}

        </main>
      </div>

      {/* Floating Frosted Bottom Navigation Dock (Mobile/Tablet) */}
      <nav
        aria-label="Mobile navigation"
        className="glass-dock fixed bottom-4 left-1/2 z-30 flex w-[calc(100%-28px)] max-w-[430px] -translate-x-1/2 items-center justify-between rounded-full p-1.5 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          if (item.id === "home") {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                aria-label={item.label}
                title={item.label}
                className="group relative flex flex-1 items-center justify-center"
              >
                <span
                  className={`relative -mt-2 flex h-12 w-12 items-center justify-center rounded-full ring-[3px] ring-white/95 transition duration-200 ${
                    active
                      ? "scale-105 bg-gradient-to-br from-[#FF759E] to-[#DF4271] text-white shadow-[0_10px_22px_-6px_rgba(223,66,113,0.58)]"
                      : "bg-gradient-to-br from-[#FFEBF1] to-[#FFD4E2] text-[#C83D68] shadow-[0_8px_18px_-8px_rgba(223,66,113,0.38)] group-hover:scale-105"
                  }`}
                >
                  <Icon className="h-[22px] w-[22px]" />
                  {health.retention.questsDoneCount < health.retention.dailyQuests.length && (
                    <span
                      className={`absolute right-2 top-2 h-2 w-2 rounded-full ring-2 ${
                        active ? "bg-white ring-[#E95280]" : "bg-[#E84D7B] ring-[#FFE1EB]"
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              aria-label={item.label}
              title={item.label}
              className={`relative flex flex-1 items-center justify-center rounded-full py-2.5 transition ${
                active
                  ? "bg-[#2C2327] text-white shadow-sm"
                  : "text-[#7A6970] hover:text-[#2C2327]"
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.id === "circle" && (incomingRequests.length > 0 || friends.length > 0) && !active && (
                <span
                  className={`absolute right-4 top-2 h-2 w-2 rounded-full ${
                    incomingRequests.length > 0 ? "bg-[#FF4F82]" : "bg-[#FF7CA0]"
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Breathing Reset Quick Modal */}
      {showBreathModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B1F]/40 p-4 backdrop-blur-md"
          onClick={() => setShowBreathModal(false)}
        >
          <div
            className="animate-modal-in relative w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowBreathModal(false)}
              className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#F4ECEA] text-[#6A5A60] hover:bg-[#EAE0DD]"
              aria-label="Close breathing studio"
            >
              <X className="h-4 w-4" />
            </button>
            <BreathingStudio
              health={health}
              soundEnabled={soundEnabled}
              compact
              onComplete={handleCompleteBreath}
            />
          </div>
        </div>
      )}

      {/* Fullscreen Celebration Overlay for Completed Missions & Unlocked Badges */}
      <CelebrationOverlay
        celebration={celebration}
        canShareMission={Boolean(fbUser)}
        onClose={() => setCelebration(null)}
        onShareMission={handleShareMission}
      />

      {/* Floating Toast */}
      {toast && (
        <div className="animate-fade-up fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[#2C2327] px-4 py-2 text-xs font-bold text-white shadow-lg lg:bottom-6">
          {toast}
        </div>
      )}

      {/* Owner PIN / Friend Passcode Modal */}
      {showPinModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B1F]/35 p-4 backdrop-blur-md"
          onClick={() => setShowPinModal(null)}
        >
          <div
            className="animate-modal-in w-full max-w-xs rounded-[30px] border border-white/90 bg-[#FFFDFC] p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-semibold text-[#2C2327]">
              {showPinModal === "owner" ? "Owner PIN" : "Friend Passcode"}
            </h3>
            <p className="mt-1 text-xs font-medium text-[#827278]">
              {showPinModal === "owner"
                ? "Unlock logging & settings"
                : "Enter passcode to view progress"}
            </p>
            <form onSubmit={handlePinSubmit} className="mt-4 space-y-3">
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN"
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-4 py-2.5 text-center text-sm font-bold outline-none focus:border-[#E88CA6]"
                autoFocus
              />
              {pinError && (
                <p className="text-xs font-bold text-[#C84E6B]">{pinError}</p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#2C2327] py-2.5 text-sm font-bold text-white"
              >
                {busy ? "Checking..." : "Unlock"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Firebase Auth & Profile Onboarding Modal */}
      <AuthModal
        open={showAuthDialog}
        user={fbUser}
        mySummary={fbSummary}
        currentData={cloudData}
        forceOnboarding={needsOnboarding}
        onClose={() => setShowAuthDialog(false)}
        onOnboardingDone={(data, summary) => {
          onboardingInFlightRef.current = true;
          setCloudData(data);
          setFbSummary(summary);
          setNeedsOnboarding(false);
          setStatus(buildClientPublicStatus(data));
          setAuthReady(true);
          setTimeout(() => {
            onboardingInFlightRef.current = false;
          }, 2500);
        }}
        onAuthSuccess={flashToast}
      />

      {/* Unified Settings & Account Modal */}
      {showSettings && (
        <SettingsModal
          status={status}
          fbUser={fbUser}
          fbSummary={fbSummary}
          isFirebaseUser={Boolean(fbUser)}
          onClose={() => setShowSettings(false)}
          onSaveProfile={handleSaveSettings}
          onReset={handleResetLogs}
          onOpenAuth={() => setShowAuthDialog(true)}
          onSignOut={async () => {
            await signOutUser();
            flashToast("Signed out.");
          }}
          onDeleteAccount={async () => {
            if (!fbUser) return;
            await deleteUserAccount(fbUser);
            flashToast("Account deleted.");
          }}
        />
      )}
    </div>
  );
}
