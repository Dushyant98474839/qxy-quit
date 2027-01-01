"use client";

import { useEffect, useState } from "react";
import { Loader2, Send, Trash2 } from "lucide-react";
import {
  addStoryComment,
  deleteStoryComment,
  getCountryFlag,
  subscribeStoryComments,
} from "@/lib/firebase/service";
import { playSoftChime } from "@/lib/sound";
import { FriendSummary, StoryComment } from "@/lib/types";
import { MiniLungAvatar } from "./LungMascot";

interface StoryCommentsProps {
  storyId: string;
  storyAuthorUid: string;
  viewerUid: string | null;
  mySummary: FriendSummary | null;
  soundEnabled?: boolean;
  tone?: "default" | "gold";
  compact?: boolean;
  onOpenAuth?: () => void;
  onAuthorClick?: (authorUid: string, fallback: FriendSummary) => void;
  onToast?: (msg: string) => void;
}

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function StoryComments({
  storyId,
  storyAuthorUid,
  viewerUid,
  mySummary,
  soundEnabled = true,
  tone = "default",
  compact = false,
  onOpenAuth,
  onAuthorClick,
  onToast,
}: StoryCommentsProps) {
  const [comments, setComments] = useState<StoryComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchLimit, setFetchLimit] = useState(15);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    return subscribeStoryComments(
      storyId,
      (list) => {
        setComments(list);
        setLoading(false);
      },
      fetchLimit
    );
  }, [storyId, fetchLimit]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!viewerUid || !mySummary) {
      onOpenAuth?.();
      return;
    }
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await addStoryComment({
        storyId,
        author: mySummary,
        text,
      });
      setText("");
      playSoftChime("pop", soundEnabled);
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Could not post comment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(comment: StoryComment) {
    playSoftChime("undo", soundEnabled);
    try {
      await deleteStoryComment(storyId, comment.id);
    } catch {
      onToast?.("Could not delete comment.");
    }
  }

  const isGold = tone === "gold";
  const surfaceClass = isGold
    ? "border-[#ECCF96]/70 bg-[#FFFDF8]/85"
    : "border-[#F1E6EA] bg-[#FCF8F9]/90";
  const inputClass = isGold
    ? "border-[#E9D19E] bg-white focus:border-[#E09B26]"
    : "border-[#E9DDE1] bg-white focus:border-[#E88CA6]";

  return (
    <div
      className={`relative z-10 mt-3 rounded-2xl border p-3 ${surfaceClass}`}
      onClick={(e) => e.stopPropagation()}
    >
      {comments.length >= fetchLimit && (
        <button
          type="button"
          onClick={() => {
            playSoftChime("tap", soundEnabled);
            setFetchLimit((n) => n + 20);
          }}
          className="mb-2 w-full rounded-full bg-white/80 py-1 text-[10px] font-bold text-[#7C6A71] transition hover:bg-white"
        >
          Show earlier comments
        </button>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-3 text-[#9B8990]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        </div>
      ) : comments.length === 0 ? (
        <p className="py-1.5 text-center text-[11px] font-medium text-[#95848A]">
          No comments yet — leave a kind word!
        </p>
      ) : (
        <div className={`space-y-2 ${compact ? "max-h-44 overflow-y-auto pr-0.5" : ""}`}>
          {comments.map((c) => {
            const flag = getCountryFlag(c.authorCountry);
            const canDelete = viewerUid === c.authorUid || viewerUid === storyAuthorUid;
            return (
              <div
                key={c.id}
                className="flex items-start gap-2 rounded-xl bg-white/90 px-2.5 py-2 shadow-[0_1px_2px_rgba(40,24,32,0.03)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!onAuthorClick) return;
                    playSoftChime("pop", soundEnabled);
                    onAuthorClick(c.authorUid, {
                      uid: c.authorUid,
                      displayName: c.authorName,
                      username: c.authorUsername,
                      country: c.authorCountry,
                      score: c.authorScore,
                      stageId: c.authorStageId,
                      stageLabel: "In progress",
                      streakAnchorMs: Date.now(),
                      cigsToday: 0,
                      bestStreakDays: 0,
                      netCleanScore: 0,
                      moodMessage: "",
                      updatedAt: c.createdAt,
                    });
                  }}
                  className={`shrink-0 pt-0.5 ${onAuthorClick ? "cursor-pointer" : "cursor-default"}`}
                  title={onAuthorClick ? `View ${c.authorName}` : undefined}
                >
                  <MiniLungAvatar stageId={c.authorStageId} score={c.authorScore} size={28} />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1">
                      <span className="truncate text-[11px] font-extrabold text-[#2C2327]">
                        {c.authorName}
                      </span>
                      {flag && <span className="text-[10px]">{flag}</span>}
                      <span className="shrink-0 text-[10px] font-medium text-[#9B8A90]">
                        {formatRelative(c.createdAt)}
                      </span>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(c)}
                        className="shrink-0 rounded-full p-0.5 text-[#C2B0B6] transition hover:bg-[#FDECEF] hover:text-[#C85673]"
                        aria-label="Delete comment"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-[12px] font-medium leading-snug text-[#3F3237]">
                    {c.text}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Comment Composer */}
      {viewerUid && mySummary ? (
        <form onSubmit={handleSubmit} className="mt-2.5 flex items-center gap-1.5">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={280}
            placeholder="Write a supportive comment..."
            className={`min-w-0 flex-1 rounded-full border px-3.5 py-2 text-[11px] font-medium outline-none transition ${inputClass}`}
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            aria-label="Post comment"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition disabled:opacity-45 ${
              isGold
                ? "bg-gradient-to-r from-[#E8A225] to-[#D17B16] hover:opacity-95"
                : "bg-[#2C2327] hover:bg-[#43353B]"
            }`}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
          </button>
        </form>
      ) : (
        onOpenAuth && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-2.5 w-full rounded-full bg-white py-1.5 text-[11px] font-bold text-[#6E5C62] shadow-xs transition hover:text-[#2C2327]"
          >
            Sign in to leave a comment
          </button>
        )
      )}
    </div>
  );
}
