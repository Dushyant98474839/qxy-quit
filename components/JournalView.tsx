"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Check,
  Compass,
  Flame,
  Globe,
  Heart,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  Users,
  Wind,
  X,
} from "lucide-react";
import { playSoftChime } from "@/lib/sound";
import {
  BadgeItem,
  ComputedHealth,
  MissionCategory,
  MoodId,
  QuitEvent,
  StoryVisibility,
  UserMission,
} from "@/lib/types";

interface JournalViewProps {
  events: QuitEvent[];
  missions: UserMission[];
  health: ComputedHealth;
  isOwner: boolean;
  canShareBadge?: boolean;
  soundEnabled?: boolean;
  onCheckIn: (mood: MoodId, cravingLevel: number, note: string) => Promise<void>;
  onAddMission: (title: string, category: MissionCategory, imageUrl?: string) => Promise<void>;
  onToggleMission: (id: string, done: boolean) => Promise<void>;
  onShareMission?: (mission: UserMission, visibility: StoryVisibility) => Promise<void>;
  onDeleteMission: (id: string) => Promise<void>;
}

const MOODS: { id: MoodId; label: string; emoji: string }[] = [
  { id: "steady", label: "Steady", emoji: "😌" },
  { id: "hopeful", label: "Hopeful", emoji: "🌱" },
  { id: "proud", label: "Proud", emoji: "✨" },
  { id: "stressed", label: "Stressed", emoji: "😮‍💨" },
  { id: "tired", label: "Tired", emoji: "🌙" },
];

const MISSION_CATEGORIES: { id: MissionCategory; label: string; style: string }[] = [
  { id: "health", label: "Health", style: "bg-[#FCEEF2] text-[#B84A69]" },
  { id: "family", label: "Loved ones", style: "bg-[#FFF3E8] text-[#B56925]" },
  { id: "fitness", label: "Fitness", style: "bg-[#E9F8F1] text-[#227D57]" },
  { id: "money", label: "Money", style: "bg-[#EEF6FD] text-[#2E6EA8]" },
  { id: "freedom", label: "Freedom", style: "bg-[#F4EEFC] text-[#6B4BAE]" },
];

function BadgeIcon({ icon, className }: { icon: string; className?: string }) {
  switch (icon) {
    case "sparkles":
      return <Sparkles className={className} />;
    case "wind":
      return <Wind className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "sun":
      return <Sun className={className} />;
    case "shield":
      return <Shield className={className} />;
    case "users":
      return <Users className={className} />;
    case "flame":
      return <Flame className={className} />;
    default:
      return <Award className={className} />;
  }
}

/** Compress mission photos small so multiple fit comfortably inside Firestore state/main */
async function compressMissionImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read that image."));
      el.src = objectUrl;
    });
    const maxDim = 680;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.72;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > 210_000 && quality > 0.32) {
      quality -= 0.08;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    if (dataUrl.length > 280_000) {
      throw new Error("That image is too large — try a smaller photo.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function JournalView({
  events,
  missions,
  health,
  isOwner,
  canShareBadge = false,
  soundEnabled = true,
  onCheckIn,
  onAddMission,
  onToggleMission,
  onShareMission,
  onDeleteMission,
}: JournalViewProps) {
  const [subTab, setSubTab] = useState<"missions" | "checkin" | "badges">("missions");

  // Mission composer state
  const [missionText, setMissionText] = useState("");
  const [missionCat, setMissionCat] = useState<MissionCategory>("health");
  const [missionImg, setMissionImg] = useState<string | null>(null);
  const [missionImgError, setMissionImgError] = useState<string | null>(null);
  const [processingImg, setProcessingImg] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [busyMission, setBusyMission] = useState(false);
  const [confirmDoneId, setConfirmDoneId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [shareBusyId, setShareBusyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!lightboxUrl) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxUrl(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxUrl]);

  // Daily check-in state
  const [mood, setMood] = useState<MoodId>("steady");
  const [craving, setCraving] = useState(2);
  const [note, setNote] = useState("");
  const [savingCheckin, setSavingCheckin] = useState(false);

  const activeMissions = useMemo(() => missions.filter((m) => !m.done), [missions]);
  const doneMissions = useMemo(() => missions.filter((m) => m.done), [missions]);
  const recentCheckins = useMemo(
    () => events.filter((e) => e.type === "checkin").slice(0, 8),
    [events]
  );

  const spotlight =
    activeMissions.length > 0
      ? activeMissions[spotlightIdx % activeMissions.length]
      : null;

  async function handleMissionFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMissionImgError(null);
    setProcessingImg(true);
    try {
      const dataUrl = await compressMissionImage(file);
      setMissionImg(dataUrl);
      playSoftChime("pop", soundEnabled);
    } catch (err) {
      setMissionImgError(err instanceof Error ? err.message : "Could not attach photo.");
    } finally {
      setProcessingImg(false);
    }
  }

  async function handleAddMissionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!missionText.trim() && !missionImg) return;
    setBusyMission(true);
    try {
      await onAddMission(missionText.trim(), missionCat, missionImg ?? undefined);
      setMissionText("");
      setMissionImg(null);
      setMissionImgError(null);
    } finally {
      setBusyMission(false);
    }
  }

  async function submitCheckIn(e: React.FormEvent) {
    e.preventDefault();
    setSavingCheckin(true);
    try {
      await onCheckIn(mood, craving, note);
      setNote("");
    } finally {
      setSavingCheckin(false);
    }
  }

  const { retention } = health;

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Top Sub-menu Switcher (matches Circle & Recovery pages!) */}
      <div className="glass-card rounded-[28px] p-3">
        <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F3E9EC]/90 p-1 text-xs font-bold">
          {(
            [
              { id: "missions", label: "Missions" },
              { id: "checkin", label: "Check-in" },
              { id: "badges", label: "Badges" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playSoftChime("nav", soundEnabled);
                setSubTab(item.id);
              }}
              className={`rounded-full py-2 transition ${
                subTab === item.id
                  ? "bg-white text-[#2C2327] shadow-xs"
                  : "text-[#7A6970] hover:text-[#2C2327]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================= MISSIONS SUB-TAB (Why I'm Doing This) ================= */}
      {subTab === "missions" && (
        <div className="space-y-4">
          {/* Gentle Reminder Spotlight */}
          {spotlight && (
            <div
              className="glass-card relative overflow-hidden rounded-[30px] p-5"
              style={{
                background:
                  "radial-gradient(circle at 85% 15%, rgba(255, 198, 214, 0.32) 0%, transparent 55%), linear-gradient(155deg, rgba(255,255,255,0.9) 0%, rgba(247,253,249,0.88) 100%)",
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#B65674]">
                    <Compass className="h-3 w-3" />
                    Remember why
                  </span>
                  {spotlight.title && (
                    <p className="font-display mt-2.5 text-lg font-semibold leading-snug text-[#2C2327]">
                      &ldquo;{spotlight.title}&rdquo;
                    </p>
                  )}
                  {spotlight.imageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        playSoftChime("pop", soundEnabled);
                        setLightboxUrl(spotlight.imageUrl!);
                      }}
                      className="mt-3 block w-full overflow-hidden rounded-2xl border border-white/80 shadow-xs"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={spotlight.imageUrl}
                        alt={spotlight.title || "Mission reminder"}
                        loading="lazy"
                        decoding="async"
                        className="max-h-44 w-full object-cover"
                      />
                    </button>
                  )}
                </div>
                {activeMissions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      playSoftChime("tap", soundEnabled);
                      setSpotlightIdx((i) => (i + 1) % activeMissions.length);
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/85 text-[#6F5E64] shadow-xs transition hover:bg-white"
                    title="Next reminder"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Add Mission Composer */}
          {isOwner && (
            <form
              onSubmit={handleAddMissionSubmit}
              className="glass-card rounded-[32px] p-5"
            >
              <div className="mb-3">
                <h2 className="font-display text-base font-semibold text-[#2C2327]">
                  Add a mission
                </h2>
                <p className="text-[11px] font-medium text-[#827278]">
                  Write down why you&apos;re quitting so Oxy can gently remind you.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  value={missionText}
                  onChange={(e) => setMissionText(e.target.value)}
                  placeholder="e.g. Run 5km without losing breath..."
                  maxLength={140}
                  className="min-w-0 flex-1 rounded-full border border-[#EAE0E3] bg-white px-4 py-2.5 text-xs font-medium outline-none focus:border-[#E88CA6]"
                />
                <button
                  type="submit"
                  disabled={busyMission || processingImg || (!missionText.trim() && !missionImg)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2C2327] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#43353B] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>

              {missionImg && (
                <div className="relative mt-3 overflow-hidden rounded-2xl border border-[#EAE0E3] bg-[#F6F0F2]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={missionImg}
                    alt="Mission preview"
                    className="max-h-48 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      playSoftChime("undo", soundEnabled);
                      setMissionImg(null);
                    }}
                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#2C2327]/75 text-white backdrop-blur-sm"
                    aria-label="Remove mission photo"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {missionImgError && (
                <p className="mt-2 text-[11px] font-bold text-[#B94664]">
                  {missionImgError}
                </p>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleMissionFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={processingImg}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E4D8DC] bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#4E3E44] transition hover:bg-[#FCF5F7]"
                >
                  {processingImg ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3 w-3 text-[#C65276]" />
                  )}
                  {missionImg ? "Change photo" : "Add photo"}
                </button>
                {MISSION_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      playSoftChime("tap", soundEnabled);
                      setMissionCat(c.id);
                    }}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                      missionCat === c.id
                        ? "bg-[#2C2327] text-white"
                        : "bg-[#F5EEEC] text-[#75646A] hover:bg-[#EBE0DD]"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </form>
          )}

          {/* Active Missions List */}
          <div className="glass-card rounded-[32px] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#2C2327]">
                Active Missions
              </h3>
              <span className="text-[11px] font-bold text-[#95848A]">
                {activeMissions.length} active · {doneMissions.length} done
              </span>
            </div>

            {activeMissions.length === 0 && doneMissions.length === 0 ? (
              <p className="rounded-2xl bg-[#FBF7F8] px-4 py-7 text-center text-xs font-medium text-[#95848A]">
                No missions yet. Add one reason above that matters to you.
              </p>
            ) : (
              <div className="space-y-2">
                {activeMissions.map((m) => {
                  const cat =
                    MISSION_CATEGORIES.find((c) => c.id === m.category) ??
                    MISSION_CATEGORIES[0];
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-[#F0E5E8] bg-white/85 p-3.5 transition hover:bg-white"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <button
                          type="button"
                          disabled={!isOwner}
                          onClick={() => {
                            playSoftChime("pop", soundEnabled);
                            setConfirmDoneId((cur) => (cur === m.id ? null : m.id));
                          }}
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 bg-white transition ${
                            confirmDoneId === m.id
                              ? "border-[#37A97C] bg-[#ECF8F2]"
                              : "border-[#DECED3] hover:border-[#37A97C]"
                          }`}
                          aria-label="Mark mission done"
                          title="Mark as done"
                        />
                        <div className="min-w-0 flex-1">
                          {m.title && (
                            <p className="text-xs font-bold leading-snug text-[#2C2327]">
                              {m.title}
                            </p>
                          )}
                          {m.imageUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                playSoftChime("pop", soundEnabled);
                                setLightboxUrl(m.imageUrl!);
                              }}
                              className="mt-2 block w-full overflow-hidden rounded-xl border border-[#EFE5E8]"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={m.imageUrl}
                                alt={m.title || "Mission photo"}
                                loading="lazy"
                                decoding="async"
                                className="max-h-48 w-full object-cover"
                              />
                            </button>
                          )}
                          <span
                            className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold ${cat.style}`}
                          >
                            {cat.label}
                          </span>
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => void onDeleteMission(m.id)}
                            className="shrink-0 rounded-full p-1.5 text-[#BCAAB0] transition hover:bg-[#FDECEF] hover:text-[#C85673]"
                            aria-label="Delete mission"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {confirmDoneId === m.id && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C9EEDB] bg-[#F2FBF6] px-3 py-2">
                          <span className="text-[11px] font-bold text-[#246E4E]">
                            Mark this mission as done?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                playSoftChime("tap", soundEnabled);
                                setConfirmDoneId(null);
                              }}
                              className="rounded-full px-2.5 py-1 text-[10px] font-bold text-[#6F5E64] hover:bg-white/80"
                            >
                              Not yet
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDoneId(null);
                                void onToggleMission(m.id, true);
                              }}
                              className="rounded-full bg-[#2E9D70] px-3 py-1 text-[10px] font-extrabold text-white transition hover:bg-[#25855E]"
                            >
                              Yes, done!
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {doneMissions.length > 0 && (
                  <div className="space-y-2 pt-3">
                    <p className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-[#9A898F]">
                      Completed ({doneMissions.length})
                    </p>
                    {doneMissions.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-start justify-between gap-2.5 rounded-2xl border border-[#C9EEDB] bg-[#F3FBF7] p-3.5"
                      >
                        <button
                          type="button"
                          disabled={!isOwner}
                          onClick={() => void onToggleMission(m.id, false)}
                          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#36AA7B] text-white transition hover:bg-[#2B9167]"
                          aria-label="Reopen mission"
                          title="Mark as active again"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <div className="min-w-0 flex-1">
                          {m.title && (
                            <p className="text-xs font-bold leading-snug text-[#277B57] line-through">
                              {m.title}
                            </p>
                          )}
                          {m.imageUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                playSoftChime("pop", soundEnabled);
                                setLightboxUrl(m.imageUrl!);
                              }}
                              className="mt-2 block w-full overflow-hidden rounded-xl border border-[#C9EEDB] opacity-80"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={m.imageUrl}
                                alt={m.title || "Completed mission photo"}
                                loading="lazy"
                                decoding="async"
                                className="max-h-36 w-full object-cover"
                              />
                            </button>
                          )}
                          {m.completedAt && (
                            <p className="mt-0.5 text-[9px] font-semibold text-[#5DA284]">
                              Done{" "}
                              {new Date(m.completedAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                              })}
                            </p>
                          )}

                          {/* One-time Share Badge control */}
                          {isOwner && canShareBadge && onShareMission && (
                            <div className="mt-2">
                              {m.sharedStoryId ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[9px] font-extrabold text-[#2E8560] border border-[#C3E9D6]">
                                  {m.sharedVisibility === "circle" ? (
                                    <Users className="h-2.5 w-2.5" />
                                  ) : (
                                    <Globe className="h-2.5 w-2.5" />
                                  )}
                                  Shared · {m.sharedVisibility === "circle" ? "Buddies" : "Global"}
                                </span>
                              ) : sharingId === m.id ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={shareBusyId === m.id}
                                    onClick={async () => {
                                      setShareBusyId(m.id);
                                      try {
                                        await onShareMission(m, "public");
                                        setSharingId(null);
                                      } finally {
                                        setShareBusyId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#2C2327] px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-[#43353B] disabled:opacity-50"
                                  >
                                    <Globe className="h-2.5 w-2.5" />
                                    Everyone
                                  </button>
                                  <button
                                    type="button"
                                    disabled={shareBusyId === m.id}
                                    onClick={async () => {
                                      setShareBusyId(m.id);
                                      try {
                                        await onShareMission(m, "circle");
                                        setSharingId(null);
                                      } finally {
                                        setShareBusyId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#FFE7EF] px-2.5 py-1 text-[10px] font-bold text-[#B84068] transition hover:bg-[#FFD6E4] disabled:opacity-50"
                                  >
                                    <Users className="h-2.5 w-2.5" />
                                    Buddies only
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSharingId(null)}
                                    className="px-1.5 py-1 text-[10px] font-bold text-[#7A6970]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playSoftChime("pop", soundEnabled);
                                    setSharingId(m.id);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#BFE6D2] bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#237B56] transition hover:bg-[#EAF8F1]"
                                >
                                  <Share2 className="h-2.5 w-2.5" />
                                  Share badge (once)
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => void onDeleteMission(m.id)}
                            className="shrink-0 rounded-full p-1.5 text-[#9BC0AF] transition hover:bg-[#FDECEF] hover:text-[#C85673]"
                            aria-label="Delete mission"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= CHECK-IN SUB-TAB ================= */}
      {subTab === "checkin" && (
        <div className="space-y-4">
          {isOwner && (
            <form onSubmit={submitCheckIn} className="glass-card rounded-[32px] p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#2C2327]">
                    Daily Check-in
                  </h2>
                  <p className="text-[11px] font-medium text-[#827278]">
                    {retention.checkedInToday
                      ? "Checked in today — add another reflection anytime."
                      : "Notice how your body feels today"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF5E8] px-2.5 py-1 text-[10px] font-extrabold text-[#B86E2A]">
                  <Flame className="h-3 w-3" />
                  {retention.checkInStreak}d streak
                </span>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      playSoftChime("tap", soundEnabled);
                      setMood(m.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      mood === m.id
                        ? "bg-[#2C2327] text-white shadow-xs"
                        : "bg-[#F5EEEC] text-[#6B5A60] hover:bg-[#EBE0DD]"
                    }`}
                  >
                    <span>{m.emoji}</span>
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-[#FAF5F6] px-3.5 py-2.5">
                <span className="text-[11px] font-bold text-[#6F5E64]">
                  Craving pull
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => {
                        playSoftChime("tap", soundEnabled);
                        setCraving(lv);
                      }}
                      className={`h-7 w-7 rounded-full text-[11px] font-extrabold transition ${
                        craving === lv
                          ? "bg-[#E06A8A] text-white"
                          : "bg-white text-[#86757B] hover:bg-[#FCEEF2]"
                      }`}
                    >
                      {lv}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="A tiny note for your future self..."
                  maxLength={120}
                  className="min-w-0 flex-1 rounded-full border border-[#EAE0E3] bg-white px-4 py-2.5 text-xs font-medium outline-none focus:border-[#E88CA6]"
                />
                <button
                  type="submit"
                  disabled={savingCheckin}
                  className="shrink-0 rounded-full bg-[#2C2327] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#43353B] disabled:opacity-60"
                >
                  {savingCheckin ? "Saving..." : "Log"}
                </button>
              </div>
            </form>
          )}

          {/* Recent Reflections (compact check-in notes only) */}
          {recentCheckins.length > 0 && (
            <div className="glass-card rounded-[32px] p-5">
              <h3 className="font-display mb-3 text-base font-semibold text-[#2C2327]">
                Recent Reflections
              </h3>
              <div className="space-y-2">
                {recentCheckins.map((ev) => {
                  const moodDef = MOODS.find((m) => m.id === ev.mood);
                  return (
                    <div
                      key={ev.id}
                      className="rounded-2xl border border-[#F2E9EC] bg-white/85 px-3.5 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#2C2327]">
                          {moodDef?.emoji ?? "📝"} {moodDef?.label ?? "Steady"} · pull{" "}
                          {ev.cravingLevel ?? 2}/5
                        </span>
                        <span className="text-[10px] font-medium text-[#A08F95]">
                          {new Date(ev.timestamp).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                      {ev.note && (
                        <p className="mt-1 text-xs font-medium text-[#6C5B61]">
                          {ev.note}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= BADGES SUB-TAB ================= */}
      {subTab === "badges" && (
        <div className="glass-card rounded-[32px] p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4.5 w-4.5 text-[#D89A30]" />
              <h3 className="font-display text-base font-semibold text-[#2C2327]">
                Milestones &amp; Badges
              </h3>
            </div>
            <span className="text-[11px] font-bold text-[#8A7980]">
              {retention.badges.filter((b: BadgeItem) => b.unlocked).length}/
              {retention.badges.length} unlocked
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {retention.badges.map((b) => (
              <div
                key={b.id}
                className={`rounded-2xl border p-3 text-center transition ${
                  b.unlocked
                    ? "border-[#EAE2D6] bg-white shadow-xs"
                    : "border-[#F0E7E9] bg-white/50 opacity-70"
                }`}
              >
                <div
                  className="mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: b.unlocked ? `${b.accent}1A` : "#F3ECEE",
                    color: b.unlocked ? b.accent : "#AD9CA2",
                  }}
                >
                  <BadgeIcon icon={b.icon} className="h-4.5 w-4.5" />
                </div>
                <p className="text-[11px] font-extrabold text-[#2C2327]">
                  {b.title}
                </p>
                <p className="mt-0.5 text-[9px] font-medium leading-tight text-[#8A7A80]">
                  {b.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fullscreen Mission Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1216]/85 p-4 backdrop-blur-md"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Close photo"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Full mission photo"
            className="animate-modal-in max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
