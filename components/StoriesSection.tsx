"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { User } from "firebase/auth";
import {
  Globe,
  Heart,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  createStory,
  deleteStory,
  getCountryFlag,
  subscribePublicStories,
  subscribeStories,
  toggleStoryLike,
} from "@/lib/firebase/service";
import { playSoftChime } from "@/lib/sound";
import { useOverlayBackHandler } from "@/lib/useHistoryBack";
import {
  CommunityStory,
  FriendSummary,
  StoryTag,
  StoryVisibility,
} from "@/lib/types";
import { MiniLungAvatar } from "./LungMascot";
import { StoryComments } from "./StoryComments";

interface StoriesSectionProps {
  user: User | null;
  mySummary: FriendSummary | null;
  friends: FriendSummary[];
  soundEnabled?: boolean;
  onOpenAuth: () => void;
  onAuthorClick?: (authorUid: string, fallback: FriendSummary) => void;
  onToast: (msg: string) => void;
}

const STORY_TAGS: { id: StoryTag; label: string; color: string }[] = [
  { id: "win", label: "Small win", color: "bg-[#E9F8F1] text-[#227D57]" },
  { id: "milestone", label: "Milestone", color: "bg-[#FFF5E6] text-[#B36C1E]" },
  { id: "honest", label: "Honest day", color: "bg-[#FCEEF2] text-[#B24D6A]" },
  { id: "tip", label: "What helped", color: "bg-[#EEF6FD] text-[#2E6EA8]" },
  { id: "gratitude", label: "Gratitude", color: "bg-[#F4EEFC] text-[#6B4BAE]" },
];

/** Compress any image client-side to a crisp JPEG data URL safely under Firestore's 1 MB doc limit */
async function compressImageFile(file: File): Promise<string> {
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

    const maxDim = 960;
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

    let quality = 0.78;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > 620_000 && quality > 0.35) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    if (dataUrl.length > 720_000) {
      throw new Error("That image is too large — try a smaller photo.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function StoriesSection({
  user,
  mySummary,
  friends,
  soundEnabled = true,
  onOpenAuth,
  onAuthorClick,
  onToast,
}: StoriesSectionProps) {
  const [stories, setStories] = useState<CommunityStory[]>([]);
  const [filter, setFilter] = useState<"all" | "public" | "circle">("all");
  const [visibleCount, setVisibleCount] = useState(6);
  const [fetchLimit, setFetchLimit] = useState(18);
  const [text, setText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [processingImg, setProcessingImg] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);

  useOverlayBackHandler(Boolean(lightboxUrl), () => setLightboxUrl(null), "lightbox-stories");
  const [visibility, setVisibility] = useState<StoryVisibility>("public");
  const [tag, setTag] = useState<StoryTag | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) {
      return subscribePublicStories((list) => setStories(list), fetchLimit);
    }
    return subscribeStories(user.uid, (list) => setStories(list), fetchLimit);
  }, [user, fetchLimit]);

  useEffect(() => {
    if (!lightboxUrl) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxUrl(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxUrl]);

  const filtered = useMemo(() => {
    if (filter === "all") return stories;
    return stories.filter((s) => s.visibility === filter);
  }, [stories, filter]);

  const visibleStories = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );
  const hasMoreStories = filtered.length > visibleCount || stories.length >= fetchLimit;

  // Lazy-load next batch automatically when scrolling near bottom
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMoreStories) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => c + 6);
          if (visibleCount + 6 >= fetchLimit) {
            setFetchLimit((l) => l + 18);
          }
        }
      },
      { rootMargin: "220px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreStories, visibleCount, fetchLimit]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProcessingImg(true);
    try {
      const compressed = await compressImageFile(file);
      setImageUrl(compressed);
      playSoftChime("pop", soundEnabled);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not attach image.");
    } finally {
      setProcessingImg(false);
    }
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !mySummary) {
      onOpenAuth();
      return;
    }
    if (!text.trim() && !imageUrl) return;
    setBusy(true);
    try {
      await createStory({
        author: mySummary,
        text,
        imageUrl: imageUrl ?? undefined,
        visibility,
        circleFriendUids: friends.map((f) => f.uid),
        tag,
      });
      setText("");
      setImageUrl(null);
      setTag(undefined);
      playSoftChime("quest", soundEnabled);
      onToast(
        visibility === "circle"
          ? "Shared privately with your circle!"
          : "Your story is live for everyone!"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not post story.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLike(story: CommunityStory) {
    if (!user) {
      onOpenAuth();
      return;
    }
    const liked = story.likes?.includes(user.uid) ?? false;
    playSoftChime(liked ? "tap" : "cheer", soundEnabled);
    try {
      await toggleStoryLike(story.id, user.uid, liked);
    } catch {
      // Quietly ignore transient errors
    }
  }

  async function handleDelete(story: CommunityStory) {
    playSoftChime("undo", soundEnabled);
    try {
      await deleteStory(story.id);
      onToast("Story removed.");
    } catch {
      onToast("Could not delete story.");
    }
  }

  return (
    <div className="space-y-4">
      {/* Story Composer (signed-in users only — guests see sign-in invite) */}
      {user ? (
      <form onSubmit={handlePost} className="glass-card rounded-[32px] p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#2C2327]">
              Share your story
            </h3>
            <p className="text-[11px] font-medium text-[#827278]">
              Share a photo, a small win, or how you&apos;re feeling today.
            </p>
          </div>
          <span className="text-[10px] font-bold text-[#9C8B91] tabular-nums">
            {text.length}/420
          </span>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={420}
          rows={3}
          placeholder="What happened today? A calm walk, a coffee without smoking, or a real tough day..."
          className="w-full resize-none rounded-2xl border border-[#EAE0E3] bg-white/95 px-4 py-3 text-sm font-medium leading-relaxed text-[#2C2327] outline-none placeholder:text-[#AE9CA2] focus:border-[#E88CA6]"
        />

        {/* Selected image preview */}
        {imageUrl && (
          <div className="relative mt-3 overflow-hidden rounded-2xl border border-[#EAE0E3] bg-[#F6F0F2]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt="Story attachment preview"
              className="max-h-64 w-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                playSoftChime("undo", soundEnabled);
                setImageUrl(null);
              }}
              className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#2C2327]/75 text-white backdrop-blur-sm transition hover:bg-[#2C2327]"
              aria-label="Remove picture"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Topic tags + Photo picker row */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={processingImg}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E4D8DC] bg-white px-3 py-1 text-[10px] font-extrabold text-[#4E3E44] transition hover:bg-[#FCF5F7] disabled:opacity-60"
          >
            {processingImg ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5 text-[#C65276]" />
            )}
            {imageUrl ? "Change photo" : "Add photo"}
          </button>

          {STORY_TAGS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                playSoftChime("tap", soundEnabled);
                setTag((cur) => (cur === t.id ? undefined : t.id));
              }}
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                tag === t.id
                  ? "bg-[#2C2327] text-white"
                  : "bg-[#F5EEEC] text-[#75646A] hover:bg-[#EBE0DD]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Visibility Switcher + Post CTA */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F2E9EC] pt-3.5">
          <div className="inline-flex rounded-full bg-[#F4ECEA] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                playSoftChime("tap", soundEnabled);
                setVisibility("public");
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
                visibility === "public"
                  ? "bg-white text-[#2C2327] shadow-xs"
                  : "text-[#7D6C72]"
              }`}
            >
              <Globe className="h-3 w-3 text-[#3E82C4]" />
              Everyone
            </button>
            <button
              type="button"
              onClick={() => {
                playSoftChime("tap", soundEnabled);
                setVisibility("circle");
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
                visibility === "circle"
                  ? "bg-white text-[#2C2327] shadow-xs"
                  : "text-[#7D6C72]"
              }`}
            >
              <Users className="h-3 w-3 text-[#C64A72]" />
              Circle only
            </button>
          </div>

          <button
            type="submit"
            disabled={busy || processingImg || (!text.trim() && !imageUrl)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2C2327] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:-translate-y-0.5 hover:bg-[#43353B] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {busy ? "Posting..." : "Post story"}
          </button>
        </div>

        {visibility === "circle" && (
          <p className="mt-2 flex items-center gap-1 text-[10px] font-medium text-[#8C757D]">
            <Lock className="h-3 w-3 text-[#C64A72]" />
            {friends.length > 0
              ? `Only visible to the ${friends.length} ${friends.length === 1 ? "person" : "people"} in your circle.`
              : "You have no friends in your circle yet — only you will see this until you add buddies."}
          </p>
        )}
      </form>
      ) : (
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[28px] px-5 py-4">
          <div>
            <p className="text-xs font-extrabold text-[#2C2327]">
              Browsing public stories
            </p>
            <p className="text-[11px] font-medium text-[#7D6C72]">
              Sign in to share your story, add photos, or support others.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="shrink-0 rounded-full bg-[#2C2327] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#43353B]"
          >
            Sign in / Sign up
          </button>
        </div>
      )}

      {/* Feed Filter Pills */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="inline-flex rounded-full bg-white/75 p-1 text-[11px] font-bold shadow-xs">
          {(
            user
              ? ([
                  { id: "all", label: "All stories" },
                  { id: "public", label: "Public" },
                  { id: "circle", label: "My circle" },
                ] as const)
              : ([{ id: "public", label: "Public stories" }] as const)
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                playSoftChime("tap", soundEnabled);
                setFilter(f.id);
                setVisibleCount(6);
              }}
              className={`rounded-full px-3 py-1 transition ${
                filter === f.id
                  ? "bg-[#2C2327] text-white"
                  : "text-[#7A6970] hover:text-[#2C2327]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-bold text-[#95848A]">
          {filtered.length} {filtered.length === 1 ? "story" : "stories"}
        </span>
      </div>

      {/* Stories Feed */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-[32px] px-6 py-10 text-center">
          <div className="mx-auto mb-2.5 flex justify-center">
            <MiniLungAvatar stageId="rosy" size={44} />
          </div>
          <p className="text-xs font-bold text-[#4C3D43]">
            {filter === "circle"
              ? "No circle-only stories yet"
              : "No stories shared yet"}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-[11px] font-medium text-[#8B7B81]">
            Be the first to share a moment — honest stories help everyone feel less alone.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleStories.map((story) => {
            const isMine = user?.uid === story.authorUid;
            const liked = Boolean(user && story.likes?.includes(user.uid));
            const tagDef = STORY_TAGS.find((t) => t.id === story.tag);
            const flag = getCountryFlag(story.authorCountry);

            const isMissionCard =
              Boolean(story.isMissionBadge) ||
              story.text.startsWith("Completed my mission:") ||
              story.text === "Completed a personal quit mission!";
            const cleanMissionTitle = story.text
              .replace(/^Completed my mission:\s*"?/, "")
              .replace(/"$/, "");

            if (isMissionCard) {
              return (
                <article
                  key={story.id}
                  className="badge-shimmer relative overflow-hidden rounded-[32px] border border-[#F0D38C] p-5 shadow-[0_22px_50px_-24px_rgba(202,146,38,0.34)] transition hover:-translate-y-0.5 sm:p-6"
                  style={{
                    background:
                      "radial-gradient(circle at 50% 0%, rgba(255,223,128,0.48) 0%, rgba(255,245,222,0.75) 38%, rgba(255,242,247,0.92) 72%, rgba(235,250,242,0.96) 100%)",
                  }}
                >
                  {/* Floating celebratory sparkles & confetti flecks */}
                  <span className="confetti-spark-1 pointer-events-none absolute left-5 top-5 text-sm text-[#E5A324]">
                    ✦
                  </span>
                  <span className="confetti-spark-2 pointer-events-none absolute right-8 top-6 text-base text-[#F06D94]">
                    ✧
                  </span>
                  <span className="confetti-spark-3 pointer-events-none absolute left-10 bottom-16 text-xs text-[#39A97E]">
                    ●
                  </span>
                  <span className="confetti-spark-1 pointer-events-none absolute right-14 bottom-20 h-2 w-2 rounded-sm bg-[#FFD166] rotate-12" />
                  <span className="confetti-spark-2 pointer-events-none absolute right-6 top-1/2 h-2.5 w-1 rounded-full bg-[#FF8FAB] -rotate-45" />

                  {/* Author header row */}
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        playSoftChime("pop", soundEnabled);
                        onAuthorClick?.(story.authorUid, {
                          uid: story.authorUid,
                          displayName: story.authorName,
                          username: story.authorUsername,
                          photoURL: story.authorPhotoURL ?? null,
                          country: story.authorCountry,
                          score: story.authorScore,
                          stageId: story.authorStageId,
                          stageLabel: "In progress",
                          streakAnchorMs: Date.now(),
                          cigsToday: 0,
                          bestStreakDays: story.authorStreakDays,
                          netCleanScore: story.authorStreakDays,
                          moodMessage: "",
                          updatedAt: story.createdAt,
                        });
                      }}
                      className="flex min-w-0 items-center gap-2.5 text-left"
                    >
                      <MiniLungAvatar
                        stageId={story.authorStageId}
                        score={story.authorScore}
                        size={40}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-extrabold text-[#2C2327] hover:underline">
                            {story.authorName}
                          </p>
                          {flag && <span className="text-xs">{flag}</span>}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                              story.visibility === "circle"
                                ? "bg-[#FFEDF3]/90 text-[#B83E67]"
                                : "bg-white/85 text-[#3574AD]"
                            }`}
                          >
                            {story.visibility === "circle" ? (
                              <>
                                <Lock className="h-2.5 w-2.5" />
                                Circle
                              </>
                            ) : (
                              <>
                                <Globe className="h-2.5 w-2.5" />
                                Public
                              </>
                            )}
                          </span>
                        </div>
                        <p className="text-[10px] font-semibold text-[#8A756A]">
                          @{story.authorUsername} · {formatRelative(story.createdAt)}
                        </p>
                      </div>
                    </button>

                    {isMine && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(story)}
                        className="shrink-0 rounded-full p-1.5 text-[#B49A7D] transition hover:bg-white/60 hover:text-[#C85673]"
                        aria-label="Delete story"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Centerpiece Gold Trophy Medallion */}
                  <div className="relative z-10 mt-4 flex flex-col items-center text-center">
                    <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#FFE596] via-[#F7BE45] to-[#D98C1A] shadow-[0_12px_28px_-8px_rgba(217,140,26,0.65)] ring-4 ring-white/90">
                      <div className="absolute -inset-2 rounded-full border border-dashed border-[#E6B84C]/65" />
                      <Trophy className="h-7 w-7 text-white drop-shadow-sm" />
                    </div>

                    <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#FFFDF8]/90 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#9B6210] shadow-xs">
                      <Sparkles className="h-3 w-3 text-[#E59D1A]" />
                      Mission Accomplished
                    </span>

                    <h4 className="font-display mt-2.5 max-w-md text-xl font-bold leading-tight text-[#2C2017] sm:text-2xl">
                      &ldquo;{cleanMissionTitle}&rdquo;
                    </h4>

                    {story.missionCategory && (
                      <span className="mt-2 rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-bold capitalize text-[#7E5A28]">
                        {story.missionCategory === "family" ? "Loved ones" : story.missionCategory}
                      </span>
                    )}
                  </div>

                  {/* Attached mission photo */}
                  {story.imageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        playSoftChime("pop", soundEnabled);
                        setLightboxUrl(story.imageUrl!);
                      }}
                      className="relative z-10 mt-4 block w-full overflow-hidden rounded-2xl border-2 border-white/90 bg-white shadow-sm transition hover:opacity-95"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={story.imageUrl}
                        alt={cleanMissionTitle}
                        loading="lazy"
                        decoding="async"
                        className="max-h-80 w-full object-cover"
                      />
                    </button>
                  )}

                  {/* Celebratory Footer */}
                  <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECCF96]/60 pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleLike(story)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold transition active:scale-95 ${
                          liked
                            ? "bg-gradient-to-r from-[#FF7DA0] to-[#F4B441] text-white shadow-sm"
                            : "bg-white/90 text-[#8A5A1A] shadow-xs hover:bg-white"
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${liked ? "fill-white text-white" : "text-[#E06A8A]"}`}
                        />
                        <span>{story.likes?.length ?? 0}</span>
                        <span>{liked ? "Celebrated!" : "Celebrate"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playSoftChime("tap", soundEnabled);
                          setOpenCommentsId((cur) => (cur === story.id ? null : story.id));
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
                          openCommentsId === story.id
                            ? "bg-[#9B6210] text-white shadow-xs"
                            : "bg-white/90 text-[#8A5A1A] shadow-xs hover:bg-white"
                        }`}
                        aria-label="Toggle comments"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>{Math.max(0, story.commentCount ?? 0)}</span>
                      </button>
                    </div>

                    {story.authorStreakDays > 0 && (
                      <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-extrabold text-[#267F59]">
                        🔥 Best streak: {story.authorStreakDays}d
                      </span>
                    )}
                  </div>

                  {openCommentsId === story.id && (
                    <StoryComments
                      storyId={story.id}
                      storyAuthorUid={story.authorUid}
                      viewerUid={user?.uid ?? null}
                      mySummary={mySummary}
                      soundEnabled={soundEnabled}
                      tone="gold"
                      onOpenAuth={onOpenAuth}
                      onAuthorClick={onAuthorClick}
                      onToast={onToast}
                    />
                  )}
                </article>
              );
            }

            return (
              <article
                key={story.id}
                className="glass-card rounded-[28px] p-5 transition hover:bg-white/90"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      playSoftChime("pop", soundEnabled);
                      onAuthorClick?.(story.authorUid, {
                        uid: story.authorUid,
                        displayName: story.authorName,
                        username: story.authorUsername,
                        photoURL: story.authorPhotoURL ?? null,
                        country: story.authorCountry,
                        score: story.authorScore,
                        stageId: story.authorStageId,
                        stageLabel: "In progress",
                        streakAnchorMs: Date.now(),
                        cigsToday: 0,
                        bestStreakDays: story.authorStreakDays,
                        netCleanScore: story.authorStreakDays,
                        moodMessage: "",
                        updatedAt: story.createdAt,
                      });
                    }}
                    className="flex min-w-0 items-center gap-3 text-left transition hover:opacity-80"
                    title={`View ${story.authorName}'s profile & stories`}
                  >
                    <MiniLungAvatar
                      stageId={story.authorStageId}
                      score={story.authorScore}
                      size={44}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-extrabold text-[#2C2327] hover:underline">
                          {story.authorName}
                        </p>
                        {flag && <span className="text-xs">{flag}</span>}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                            story.visibility === "circle"
                              ? "bg-[#FFEDF3] text-[#C0446C]"
                              : "bg-[#EEF6FD] text-[#3574AD]"
                          }`}
                        >
                          {story.visibility === "circle" ? (
                            <>
                              <Lock className="h-2.5 w-2.5" />
                              Circle
                            </>
                          ) : (
                            <>
                              <Globe className="h-2.5 w-2.5" />
                              Public
                            </>
                          )}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] font-semibold text-[#8A7980]">
                        @{story.authorUsername} · {story.authorScore}% recovery ·{" "}
                        {formatRelative(story.createdAt)}
                      </p>
                    </div>
                  </button>

                  {isMine && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(story)}
                      className="shrink-0 rounded-full p-1.5 text-[#BCAAB0] transition hover:bg-[#FDECEF] hover:text-[#C85673]"
                      aria-label="Delete story"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {story.isMissionBadge && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#FFF3D1] to-[#FFE7BA] px-2.5 py-0.5 text-[10px] font-extrabold text-[#9A6010] border border-[#F3D89A]">
                      🏆 Mission Complete
                    </span>
                  )}
                  {tagDef && !story.isMissionBadge && (
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${tagDef.color}`}
                    >
                      {tagDef.label}
                    </span>
                  )}
                </div>

                {story.text && (
                  <p className="mt-2.5 whitespace-pre-wrap text-[13px] font-medium leading-relaxed text-[#382C31]">
                    {story.text}
                  </p>
                )}

                {story.imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      playSoftChime("pop", soundEnabled);
                      setLightboxUrl(story.imageUrl!);
                    }}
                    className="mt-3 block w-full overflow-hidden rounded-2xl border border-[#EFE5E8] bg-[#F8F2F4] text-left transition hover:opacity-95"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={story.imageUrl}
                      alt={`${story.authorName}'s story photo`}
                      loading="lazy"
                      decoding="async"
                      className="max-h-80 w-full object-cover"
                    />
                  </button>
                )}

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F3E9EC] pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleLike(story)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                        liked
                          ? "bg-[#FFE7EF] text-[#C8446C]"
                          : "bg-[#F6F0F2] text-[#76646B] hover:bg-[#FCECF1] hover:text-[#C8446C]"
                      }`}
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${liked ? "fill-[#FF6B94] text-[#FF6B94]" : ""}`}
                      />
                      <span>{story.likes?.length ?? 0}</span>
                      <span>{liked ? "Supported" : "Support"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playSoftChime("tap", soundEnabled);
                        setOpenCommentsId((cur) => (cur === story.id ? null : story.id));
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                        openCommentsId === story.id
                          ? "bg-[#2C2327] text-white"
                          : "bg-[#F6F0F2] text-[#76646B] hover:bg-[#EFE6E9] hover:text-[#2C2327]"
                      }`}
                      aria-label="Toggle comments"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>{Math.max(0, story.commentCount ?? 0)}</span>
                    </button>
                  </div>

                  {story.authorStreakDays > 0 && (
                    <span className="text-[10px] font-bold text-[#2D9167]">
                      Best streak: {story.authorStreakDays}d
                    </span>
                  )}
                </div>

                {openCommentsId === story.id && (
                  <StoryComments
                    storyId={story.id}
                    storyAuthorUid={story.authorUid}
                    viewerUid={user?.uid ?? null}
                    mySummary={mySummary}
                    soundEnabled={soundEnabled}
                    onOpenAuth={onOpenAuth}
                    onAuthorClick={onAuthorClick}
                    onToast={onToast}
                  />
                )}
              </article>
            );
          })}

          {/* Lazy-load scroll sentinel + manual Load more button */}
          {hasMoreStories && (
            <div ref={sentinelRef} className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => {
                  playSoftChime("tap", soundEnabled);
                  setVisibleCount((c) => c + 6);
                  if (visibleCount + 6 >= fetchLimit) {
                    setFetchLimit((l) => l + 18);
                  }
                }}
                className="rounded-full border border-[#E7DDE0] bg-white/85 px-5 py-2 text-xs font-bold text-[#5C4B51] shadow-xs transition hover:bg-white"
              >
                Load more stories
              </button>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1216]/80 p-4 backdrop-blur-md"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
            aria-label="Close photo"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Full story photo"
            className="animate-modal-in max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
