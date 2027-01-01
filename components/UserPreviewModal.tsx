"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock,
  Globe,
  Heart,
  Lock,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { formatDuration, getStageForScore } from "@/lib/health";
import { subscribeUserStories, toggleStoryLike } from "@/lib/firebase/service";
import { playSoftChime } from "@/lib/sound";
import { useOverlayBackHandler } from "@/lib/useHistoryBack";
import { CommunityStory, FriendSummary, StoryTag } from "@/lib/types";
import { MiniLungAvatar } from "./LungMascot";
import { StoryComments } from "./StoryComments";

export type PreviewRelation = "none" | "outgoing" | "incoming" | "friend";

interface UserPreviewModalProps {
  user: FriendSummary | null;
  viewerUid?: string | null;
  mySummary?: FriendSummary | null;
  relation: PreviewRelation;
  nowMs: number;
  soundEnabled?: boolean;
  onClose: () => void;
  onSendRequest: (u: FriendSummary) => Promise<void>;
  onAcceptRequest: (u: FriendSummary) => Promise<void>;
  onDeclineOrCancel: (u: FriendSummary) => Promise<void>;
  onSendCheer: (u: FriendSummary, emoji: string, note: string) => Promise<void>;
}

const CHEER_EMOJIS = ["💗", "🌷", "✨", "🫶", "🌿", "🍓"];

const TAG_META: Record<StoryTag, { label: string; color: string }> = {
  win: { label: "Small win", color: "bg-[#E9F8F1] text-[#227D57]" },
  milestone: { label: "Milestone", color: "bg-[#FFF5E6] text-[#B36C1E]" },
  honest: { label: "Honest day", color: "bg-[#FCEEF2] text-[#B24D6A]" },
  tip: { label: "What helped", color: "bg-[#EEF6FD] text-[#2E6EA8]" },
  gratitude: { label: "Gratitude", color: "bg-[#F4EEFC] text-[#6B4BAE]" },
};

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

export function UserPreviewModal({
  user,
  viewerUid = null,
  mySummary = null,
  relation,
  nowMs,
  soundEnabled = true,
  onClose,
  onSendRequest,
  onAcceptRequest,
  onDeclineOrCancel,
  onSendCheer,
}: UserPreviewModalProps) {
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"progress" | "stories">("progress");
  const [stories, setStories] = useState<CommunityStory[]>([]);
  const [visibleStoriesCount, setVisibleStoriesCount] = useState(4);
  const [loadingStories, setLoadingStories] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);

  useOverlayBackHandler(Boolean(lightboxUrl), () => setLightboxUrl(null), "lightbox-preview");
  const [cheerEmoji, setCheerEmoji] = useState("💗");
  const [cheerNote, setCheerNote] = useState("");

  useEffect(() => {
    if (!user || !viewerUid) {
      setStories([]);
      return;
    }
    setTab("progress");
    setVisibleStoriesCount(4);
    setLoadingStories(true);
    const unsub = subscribeUserStories(user.uid, viewerUid, (list) => {
      setStories(list);
      setLoadingStories(false);
    });
    return () => unsub();
  }, [user, viewerUid]);

  if (!user) return null;

  const isSelf = viewerUid === user.uid;
  const stage = getStageForScore(user.score ?? 50);
  const liveStreakMs = Math.max(0, nowMs - (user.streakAnchorMs || nowMs));
  const liveBestMs = Math.max(
    user.bestStreakMs ?? (user.bestStreakDays ?? 0) * 86_400_000,
    liveStreakMs
  );
  const bestLabel = formatDuration(liveBestMs);
  const ringR = 30;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(100, user.score ?? 0)) / 100);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  async function handleLike(story: CommunityStory) {
    if (!viewerUid) return;
    const liked = story.likes?.includes(viewerUid) ?? false;
    playSoftChime(liked ? "tap" : "cheer", soundEnabled);
    try {
      await toggleStoryLike(story.id, viewerUid, liked);
    } catch {
      // Ignore transient errors
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B1F]/40 p-4 backdrop-blur-md"
        onClick={onClose}
      >
        <div
          className="animate-modal-in relative max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-[34px] border border-white/90 bg-[#FFFDFC] shadow-[0_26px_80px_-22px_rgba(40,24,32,0.38)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Stage-tinted top banner */}
          <div
            className="relative px-6 pb-4 pt-6"
            style={{
              background: `radial-gradient(circle at 80% 10%, ${stage.glowA} 0%, transparent 60%), linear-gradient(155deg, ${stage.bgFrom} 0%, ${stage.bgTo} 100%)`,
            }}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#6B5A60] shadow-xs transition hover:bg-white"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3.5">
              <MiniLungAvatar stageId={user.stageId} score={user.score} size={64} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="font-display truncate text-xl font-semibold text-[#2C2327]">
                    {user.displayName}
                  </h3>
                  <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-extrabold text-[#6E5C62] tabular-nums">
                    Best {bestLabel}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#7C6A71]">@{user.username}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {user.country && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-[#6E5D63]">
                      <Globe className="h-2.5 w-2.5 text-[#5E8CC2]" />
                      {user.country}
                    </span>
                  )}
                  {user.ageGroup && (
                    <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-[#6E5D63]">
                      {user.ageGroup}
                    </span>
                  )}
                  {user.matchReason && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#ECF8F2] px-2 py-0.5 text-[10px] font-bold text-[#25805B]">
                      <Sparkles className="h-2.5 w-2.5" />
                      {user.matchReason}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {user.friendNote && (
              <p className="mt-3.5 rounded-2xl bg-white/75 px-3.5 py-2 text-xs font-medium italic text-[#5B4A50]">
                &ldquo;{user.friendNote}&rdquo;
              </p>
            )}

            {/* Progress / Stories Switcher */}
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-white/70 p-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  playSoftChime("tap", soundEnabled);
                  setTab("progress");
                }}
                className={`rounded-full py-1.5 transition ${
                  tab === "progress"
                    ? "bg-[#2C2327] text-white shadow-xs"
                    : "text-[#6D5C62] hover:text-[#2C2327]"
                }`}
              >
                Progress
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoftChime("tap", soundEnabled);
                  setTab("stories");
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 transition ${
                  tab === "stories"
                    ? "bg-[#2C2327] text-white shadow-xs"
                    : "text-[#6D5C62] hover:text-[#2C2327]"
                }`}
              >
                <span>Stories</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[9px] font-extrabold ${
                    tab === "stories"
                      ? "bg-white/20 text-white"
                      : "bg-[#F1E6EA] text-[#6F5E64]"
                  }`}
                >
                  {stories.length}
                </span>
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="space-y-4 p-5">
            {tab === "progress" ? (
              <>
                {/* Index Dial + Stage */}
                <div className="flex items-center gap-3.5 rounded-2xl border border-[#F1E6E9] bg-[#FCF8F9] p-3.5">
                  <div className="relative h-[72px] w-[72px] shrink-0">
                    <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90">
                      <circle
                        cx="36"
                        cy="36"
                        r={ringR}
                        fill="none"
                        stroke="#EFE4E8"
                        strokeWidth="6.5"
                      />
                      <circle
                        cx="36"
                        cy="36"
                        r={ringR}
                        fill="none"
                        stroke={stage.accent}
                        strokeWidth="6.5"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span
                      className="font-display absolute inset-0 flex items-center justify-center text-base font-bold tabular-nums"
                      style={{ color: stage.accent }}
                    >
                      {user.score}%
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A898F]">
                      Lung Recovery Index
                    </p>
                    <p className="font-display text-base font-semibold text-[#2C2327]">
                      {stage.label}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#7D6C72]">
                      {user.moodMessage || stage.tagline}
                    </p>
                  </div>
                </div>

                {/* 3 Snapshot Metrics */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border border-[#F2E9EC] bg-white p-3 text-center">
                    <div className="flex items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#95848A]">
                      <Clock className="h-3 w-3 text-[#2E986D]" />
                      Streak
                    </div>
                    <p className="font-display mt-0.5 text-sm font-bold text-[#2C2327] tabular-nums">
                      {formatDuration(liveStreakMs)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#F2E9EC] bg-white p-3 text-center">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-[#95848A]">
                      Best
                    </div>
                    <p className="font-display mt-0.5 text-sm font-bold text-[#2C2327] tabular-nums">
                      {bestLabel}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#F2E9EC] bg-white p-3 text-center">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-[#95848A]">
                      Today
                    </div>
                    <p
                      className={`font-display mt-0.5 text-sm font-bold tabular-nums ${
                        user.cigsToday > 0 ? "text-[#C55B76]" : "text-[#2E986D]"
                      }`}
                    >
                      {user.cigsToday} {user.cigsToday === 1 ? "cig" : "cigs"}
                    </p>
                  </div>
                </div>

                <p className="flex items-center justify-center gap-1.5 text-[10px] font-medium text-[#9A898F]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#3FA67B]" />
                  Exact age, medical info &amp; journal notes stay private
                </p>
              </>
            ) : (
              /* All Visible Stories Posted by This User */
              <div className="space-y-3">
                {loadingStories ? (
                  <div className="space-y-2">
                    <div className="h-20 animate-pulse rounded-2xl bg-[#F4ECEE]" />
                    <div className="h-20 animate-pulse rounded-2xl bg-[#F4ECEE]" />
                  </div>
                ) : stories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E6D9DD] bg-[#FCF9FA] px-4 py-8 text-center">
                    <p className="text-xs font-bold text-[#4C3D43]">
                      No stories shared yet
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-[#8B7B81]">
                      {relation === "friend" || isSelf
                        ? `Stories ${isSelf ? "you post" : `${user.displayName} posts`} will show up here.`
                        : "Public stories appear here — connect as friends to see circle-only ones too."}
                    </p>
                  </div>
                ) : (
                  <>
                  {stories.slice(0, visibleStoriesCount).map((story) => {
                    const tagDef = story.tag ? TAG_META[story.tag] : null;
                    const liked = Boolean(viewerUid && story.likes?.includes(viewerUid));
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
                          className="badge-shimmer relative overflow-hidden rounded-2xl border border-[#F0D38C] p-4 text-center shadow-sm"
                          style={{
                            background:
                              "radial-gradient(circle at 50% 0%, rgba(255,223,128,0.45) 0%, rgba(255,245,222,0.75) 45%, rgba(255,242,247,0.92) 100%)",
                          }}
                        >
                          <div className="relative z-10 flex items-center justify-between text-[9px] font-extrabold">
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2 py-0.5 text-[#9B6210]">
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
                            <span className="text-[#957A58]">{formatRelative(story.createdAt)}</span>
                          </div>

                          <div className="relative z-10 mx-auto mt-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#FFE596] via-[#F7BE45] to-[#D98C1A] shadow-md ring-2 ring-white">
                            <Trophy className="h-5 w-5 text-white" />
                          </div>
                          <p className="relative z-10 mt-2 text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#9B6210]">
                            Mission Accomplished
                          </p>
                          <p className="font-display relative z-10 mt-1 text-base font-bold text-[#2C2017]">
                            &ldquo;{cleanMissionTitle}&rdquo;
                          </p>

                          {story.imageUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                playSoftChime("pop", soundEnabled);
                                setLightboxUrl(story.imageUrl!);
                              }}
                              className="relative z-10 mt-2.5 block w-full overflow-hidden rounded-xl border border-white"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={story.imageUrl}
                                alt={cleanMissionTitle}
                                loading="lazy"
                                decoding="async"
                                className="max-h-44 w-full object-cover"
                              />
                            </button>
                          )}

                          <div className="relative z-10 mt-3 flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleLike(story)}
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-extrabold transition ${
                                liked
                                  ? "bg-gradient-to-r from-[#FF7DA0] to-[#F4B441] text-white"
                                  : "bg-white/90 text-[#8A5A1A] shadow-xs"
                              }`}
                            >
                              <Heart
                                className={`h-3 w-3 ${liked ? "fill-white text-white" : "text-[#E06A8A]"}`}
                              />
                              {story.likes?.length ?? 0} {liked ? "Celebrated!" : "Celebrate"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playSoftChime("tap", soundEnabled);
                                setOpenCommentsId((cur) => (cur === story.id ? null : story.id));
                              }}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold transition ${
                                openCommentsId === story.id
                                  ? "bg-[#9B6210] text-white"
                                  : "bg-white/90 text-[#8A5A1A] shadow-xs"
                              }`}
                              aria-label="Toggle comments"
                            >
                              <MessageCircle className="h-3 w-3" />
                              {Math.max(0, story.commentCount ?? 0)}
                            </button>
                          </div>

                          {openCommentsId === story.id && (
                            <StoryComments
                              storyId={story.id}
                              storyAuthorUid={story.authorUid}
                              viewerUid={viewerUid}
                              mySummary={mySummary}
                              soundEnabled={soundEnabled}
                              tone="gold"
                              compact
                            />
                          )}
                        </article>
                      );
                    }

                    return (
                      <article
                        key={story.id}
                        className="rounded-2xl border border-[#EFE5E8] bg-white p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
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
                          <span className="text-[10px] font-medium text-[#9B8A90]">
                            {formatRelative(story.createdAt)}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {story.isMissionBadge && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#F3D89A] bg-[#FFF3D1] px-2 py-0.5 text-[9px] font-extrabold text-[#9A6010]">
                              🏆 Mission Complete
                            </span>
                          )}
                          {tagDef && !story.isMissionBadge && (
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[9px] font-bold ${tagDef.color}`}
                            >
                              {tagDef.label}
                            </span>
                          )}
                        </div>

                        {story.text && (
                          <p className="mt-2 whitespace-pre-wrap text-xs font-medium leading-relaxed text-[#382C31]">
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
                            className="mt-2.5 block w-full overflow-hidden rounded-xl border border-[#EFE5E8]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={story.imageUrl}
                              alt="Story photo"
                              loading="lazy"
                              decoding="async"
                              className="max-h-52 w-full object-cover"
                            />
                          </button>
                        )}

                        <div className="mt-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleLike(story)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                              liked
                                ? "bg-[#FFE7EF] text-[#C8446C]"
                                : "bg-[#F6F0F2] text-[#76646B] hover:bg-[#FCECF1]"
                            }`}
                          >
                            <Heart
                              className={`h-3 w-3 ${liked ? "fill-[#FF6B94] text-[#FF6B94]" : ""}`}
                            />
                            {story.likes?.length ?? 0}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playSoftChime("tap", soundEnabled);
                              setOpenCommentsId((cur) => (cur === story.id ? null : story.id));
                            }}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                              openCommentsId === story.id
                                ? "bg-[#2C2327] text-white"
                                : "bg-[#F6F0F2] text-[#76646B] hover:bg-[#EFE6E9]"
                            }`}
                            aria-label="Toggle comments"
                          >
                            <MessageCircle className="h-3 w-3" />
                            {Math.max(0, story.commentCount ?? 0)}
                          </button>
                        </div>

                        {openCommentsId === story.id && (
                          <StoryComments
                            storyId={story.id}
                            storyAuthorUid={story.authorUid}
                            viewerUid={viewerUid}
                            mySummary={mySummary}
                            soundEnabled={soundEnabled}
                            compact
                          />
                        )}
                      </article>
                    );
                  })}
                  {stories.length > visibleStoriesCount && (
                    <button
                      type="button"
                      onClick={() => {
                        playSoftChime("tap", soundEnabled);
                        setVisibleStoriesCount((c) => c + 4);
                      }}
                      className="w-full rounded-full bg-[#F5EEEC] py-2 text-[11px] font-bold text-[#5C4B51] transition hover:bg-[#EBE0DD]"
                    >
                      Show more ({stories.length - visibleStoriesCount} left)
                    </button>
                  )}
                  </>
                )}
              </div>
            )}

            {/* Relationship Action Area (hidden when viewing self) */}
            {!isSelf && relation === "none" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => onSendRequest(user))}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2C2327] py-3 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#43353B] disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                {busy ? "Sending..." : "Send friend request"}
              </button>
            )}

            {!isSelf && relation === "outgoing" && (
              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#F5EEEC] py-2.5 text-xs font-bold text-[#6E5D63]">
                  <Check className="h-3.5 w-3.5 text-[#379C73]" />
                  Request sent
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => onDeclineOrCancel(user))}
                  className="rounded-full border border-[#EED9DF] px-4 py-2.5 text-xs font-bold text-[#A54865] transition hover:bg-[#FFF2F6]"
                >
                  Cancel
                </button>
              </div>
            )}

            {!isSelf && relation === "incoming" && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => onAcceptRequest(user))}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#2E9D70] py-3 text-xs font-bold text-white shadow-xs transition hover:bg-[#26875F]"
                >
                  <UserCheck className="h-4 w-4" />
                  Accept request
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => onDeclineOrCancel(user))}
                  className="rounded-full border border-[#EED9DF] px-4 py-3 text-xs font-bold text-[#8A6D77] hover:bg-[#FAF2F4]"
                >
                  Decline
                </button>
              </div>
            )}

            {!isSelf && relation === "friend" && (
              <div className="space-y-2.5 border-t border-[#F2E9EC] pt-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#5E4D53]">
                  <Heart className="h-3.5 w-3.5 fill-[#FF8FAB] text-[#FF8FAB]" />
                  Send {user.displayName} a quick cheer
                </p>
                <div className="flex justify-between gap-1">
                  {CHEER_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        playSoftChime("tap", soundEnabled);
                        setCheerEmoji(em);
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-base transition ${
                        cheerEmoji === em
                          ? "scale-110 bg-[#FFE4EC] ring-2 ring-[#FF8FAB]/50"
                          : "bg-[#F8F1F3]"
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={cheerNote}
                    onChange={(e) => setCheerNote(e.target.value)}
                    placeholder={`Proud of you, ${user.displayName}!`}
                    maxLength={80}
                    className="min-w-0 flex-1 rounded-full border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-medium outline-none focus:border-[#FF8FAB]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await onSendCheer(user, cheerEmoji, cheerNote);
                        setCheerNote("");
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2C2327] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Send className="h-3 w-3" />
                    Send
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1A1216]/85 p-4 backdrop-blur-md"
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
            alt="Full story photo"
            className="animate-modal-in max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
