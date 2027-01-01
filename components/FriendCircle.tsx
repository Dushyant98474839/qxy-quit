"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import {
  Check,
  Cloud,
  Eye,
  Heart,
  Link2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatDuration } from "@/lib/health";
import {
  acceptFriendRequest,
  declineOrCancelRequest,
  fetchRecommendedUsers,
  isFirebaseConfigured,
  removeFriendConnection,
  sendCloudCheer,
  sendFriendRequest,
} from "@/lib/firebase/service";
import { playSoftChime } from "@/lib/sound";
import { FriendRequest, FriendSummary, QuitEvent } from "@/lib/types";
import { MiniLungAvatar } from "./LungMascot";
import { StoriesSection } from "./StoriesSection";
import { PreviewRelation, UserPreviewModal } from "./UserPreviewModal";

interface FriendCircleProps {
  user: User | null;
  mySummary: FriendSummary | null;
  friends: FriendSummary[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  cheers: QuitEvent[];
  myName: string;
  nowMs: number;
  soundEnabled?: boolean;
  onOpenAuth: () => void;
  onShareLink: () => void;
  onToast: (msg: string) => void;
}

export function FriendCircle({
  user,
  mySummary,
  friends,
  incomingRequests,
  outgoingRequests,
  cheers,
  myName,
  nowMs,
  soundEnabled = true,
  onOpenAuth,
  onShareLink,
  onToast,
}: FriendCircleProps) {
  const [circleTab, setCircleTab] = useState<"stories" | "buddies">("stories");
  const [search, setSearch] = useState("");
  const [recommended, setRecommended] = useState<FriendSummary[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [previewUser, setPreviewUser] = useState<FriendSummary | null>(null);

  const friendUids = useMemo(() => new Set(friends.map((f) => f.uid)), [friends]);
  const incomingByUid = useMemo(() => {
    const map = new Map<string, FriendRequest>();
    for (const r of incomingRequests) map.set(r.fromUid, r);
    return map;
  }, [incomingRequests]);
  const outgoingByUid = useMemo(() => {
    const map = new Map<string, FriendRequest>();
    for (const r of outgoingRequests) map.set(r.toUid, r);
    return map;
  }, [outgoingRequests]);

  const loadRecs = useCallback(async () => {
    if (!user || !mySummary) {
      setRecommended([]);
      return;
    }
    setLoadingRecs(true);
    try {
      const list = await fetchRecommendedUsers(mySummary, friendUids, search);
      setRecommended(list);
    } catch {
      // Quietly keep previous list if rules haven't been pasted yet
    } finally {
      setLoadingRecs(false);
    }
  }, [user, mySummary, friendUids, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRecs();
    }, 220);
    return () => clearTimeout(t);
  }, [loadRecs]);

  function getRelation(uid: string): PreviewRelation {
    if (friendUids.has(uid)) return "friend";
    if (incomingByUid.has(uid)) return "incoming";
    if (outgoingByUid.has(uid)) return "outgoing";
    return "none";
  }

  async function handleSendRequest(target: FriendSummary) {
    if (!user || !mySummary) {
      onOpenAuth();
      return;
    }
    setBusyUid(target.uid);
    try {
      await sendFriendRequest(mySummary, target);
      playSoftChime("pop", soundEnabled);
      onToast(`Friend request sent to ${target.displayName}!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setBusyUid(null);
    }
  }

  async function handleAccept(req: FriendRequest) {
    setBusyUid(req.fromUid);
    try {
      await acceptFriendRequest(req);
      playSoftChime("quest", soundEnabled);
      onToast(`You and ${req.fromName} are now buddies!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not accept request.");
    } finally {
      setBusyUid(null);
    }
  }

  async function handleDeclineOrCancel(reqId: string, label: string) {
    try {
      await declineOrCancelRequest(reqId);
      playSoftChime("undo", soundEnabled);
      onToast(label);
    } catch {
      onToast("Could not update request.");
    }
  }

  async function handleRemoveFriend(friend: FriendSummary) {
    if (!user) return;
    await removeFriendConnection(user.uid, friend.uid);
    playSoftChime("undo", soundEnabled);
    onToast(`Removed ${friend.displayName} from your friends.`);
  }

  async function handleSendCheer(target: FriendSummary, emoji: string, note: string) {
    if (!user) {
      onOpenAuth();
      return;
    }
    await sendCloudCheer({
      fromUser: user,
      fromName: myName,
      toUid: target.uid,
      emoji,
      note,
    });
    playSoftChime("cheer", soundEnabled);
    onToast(`Cheer sent to ${target.displayName}!`);
  }

  function requestToSummary(req: FriendRequest): FriendSummary {
    return {
      uid: req.fromUid,
      displayName: req.fromName,
      username: req.fromUsername,
      photoURL: req.fromPhotoURL,
      score: req.fromScore ?? 50,
      stageId: req.fromStageId ?? "clearing",
      stageLabel: "In progress",
      streakAnchorMs: nowMs,
      cigsToday: 0,
      bestStreakDays: 0,
      netCleanScore: 0,
      moodMessage: "Sent you a friend request!",
      updatedAt: req.updatedAt,
    };
  }

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Minimal Sub-tab Switcher: Stories vs Buddies */}
      <div className="glass-card rounded-[28px] p-3">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F3E9EC]/90 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              playSoftChime("nav", soundEnabled);
              setCircleTab("stories");
            }}
            className={`rounded-full py-2 transition ${
              circleTab === "stories"
                ? "bg-white text-[#2C2327] shadow-xs"
                : "text-[#7A6970] hover:text-[#2C2327]"
            }`}
          >
            Stories
          </button>
          <button
            type="button"
            onClick={() => {
              playSoftChime("nav", soundEnabled);
              setCircleTab("buddies");
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 transition ${
              circleTab === "buddies"
                ? "bg-white text-[#2C2327] shadow-xs"
                : "text-[#7A6970] hover:text-[#2C2327]"
            }`}
          >
            <span>Buddies</span>
            {incomingRequests.length > 0 && (
              <span className="rounded-full bg-[#FF5B8A] px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                {incomingRequests.length}
              </span>
            )}
          </button>
        </div>

        {/* Live Search by @username or Name (shown on Buddies tab) */}
        {user && circleTab === "buddies" && (
          <div className="mt-2.5 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A08F95]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search buddies by @username, name, or country..."
                className="w-full rounded-full border border-[#EAE0E3] bg-white/95 py-2.5 pl-10 pr-4 text-xs font-medium outline-none focus:border-[#E88CA6]"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                playSoftChime("tap", soundEnabled);
                void loadRecs();
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#EAE0E3] bg-white/90 text-[#6F5E64] transition hover:bg-white"
              title="Refresh recommendations"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRecs ? "animate-spin" : ""}`} />
            </button>
          </div>
        )}
      </div>

      {/* Stories Tab */}
      {circleTab === "stories" && (
        <StoriesSection
          user={user}
          mySummary={mySummary}
          friends={friends}
          soundEnabled={soundEnabled}
          onOpenAuth={onOpenAuth}
          onAuthorClick={(authorUid, fallback) => {
            if (authorUid === mySummary?.uid && mySummary) {
              setPreviewUser(mySummary);
              return;
            }
            const known =
              friends.find((f) => f.uid === authorUid) ??
              recommended.find((r) => r.uid === authorUid);
            setPreviewUser(known ?? fallback);
          }}
          onToast={onToast}
        />
      )}

      {/* Incoming Friend Requests */}
      {circleTab === "buddies" && user && incomingRequests.length > 0 && (
        <div className="glass-card rounded-[32px] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display flex items-center gap-2 text-base font-semibold text-[#2C2327]">
              <UserCheck className="h-4 w-4 text-[#2E986D]" />
              Friend Requests
            </h3>
            <span className="rounded-full bg-[#FFEDF3] px-2.5 py-0.5 text-[10px] font-extrabold text-[#C64A72]">
              {incomingRequests.length} new
            </span>
          </div>

          <div className="space-y-2.5">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F0E3E7] bg-white/90 p-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    playSoftChime("pop", soundEnabled);
                    const match = recommended.find((u) => u.uid === req.fromUid);
                    setPreviewUser(match ?? requestToSummary(req));
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <MiniLungAvatar stageId={req.fromStageId} score={req.fromScore} size={44} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[#2C2327]">
                      {req.fromName}
                    </p>
                    <p className="truncate text-[11px] font-semibold text-[#85757B]">
                      @{req.fromUsername} · {req.fromScore}% recovery
                    </p>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyUid === req.fromUid}
                    onClick={() => void handleAccept(req)}
                    className="rounded-full bg-[#2E9D70] px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#26875F]"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeclineOrCancel(req.id, "Request declined.")}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F5EEEC] text-[#7D6C72] hover:bg-[#FCECEF] hover:text-[#C55472]"
                    aria-label="Decline request"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Users */}
      {circleTab === "buddies" && user && (
        <div className="glass-card rounded-[32px] p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#D9912E]" />
              <h3 className="font-display text-base font-semibold text-[#2C2327]">
                {search.trim() ? "Search Results" : "Recommended for You"}
              </h3>
            </div>
            <span className="text-[10px] font-bold text-[#95848A]">
              {recommended.length} {recommended.length === 1 ? "person" : "people"}
            </span>
          </div>

          {loadingRecs && recommended.length === 0 ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl bg-[#F4ECEE]/70"
                />
              ))}
            </div>
          ) : recommended.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E6D9DD] bg-white/55 px-5 py-7 text-center">
              <div className="mx-auto mb-2 flex justify-center -space-x-2">
                <MiniLungAvatar stageId="rosy" size={38} />
                <MiniLungAvatar stageId="clearing" size={38} />
                <MiniLungAvatar stageId="bloom" size={38} />
              </div>
              <p className="text-xs font-bold text-[#4C3D43]">
                {search.trim()
                  ? `No buddies found matching "${search}"`
                  : "You're an early pioneer here!"}
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[11px] font-medium text-[#8B7B81]">
                {search.trim()
                  ? "Try another @username or clear your search."
                  : "Once more friends create their profiles, we'll automatically recommend matches here by wellness focus and recovery stage."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recommended.map((person) => {
                const rel = getRelation(person.uid);
                const liveStreak = Math.max(0, nowMs - (person.streakAnchorMs || nowMs));
                const outReq = outgoingByUid.get(person.uid);
                const inReq = incomingByUid.get(person.uid);

                return (
                  <div
                    key={person.uid}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EFE5E8] bg-white/85 p-3.5 transition hover:bg-white hover:shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <MiniLungAvatar stageId={person.stageId} score={person.score} size={46} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold text-[#2C2327]">
                          {person.displayName}
                        </p>
                        <p className="truncate text-[11px] font-bold text-[#85757B]">
                          @{person.username}
                          {person.country ? ` · ${person.country}` : ""}
                        </p>
                        <p className="mt-1 text-[10px] font-semibold text-[#5E4E54] tabular-nums">
                          {person.score}% · {person.stageLabel} · {formatDuration(liveStreak)}
                        </p>
                        {person.matchReason && (
                          <span className="mt-1.5 inline-block rounded-full bg-[#F1FAF5] px-2 py-0.5 text-[9px] font-bold text-[#26825B]">
                            {person.matchReason}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          playSoftChime("pop", soundEnabled);
                          setPreviewUser(person);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#F5EEEC] py-2 text-[11px] font-bold text-[#524348] transition hover:bg-[#EBE0DD]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>

                      {rel === "none" && (
                        <button
                          type="button"
                          disabled={busyUid === person.uid}
                          onClick={() => void handleSendRequest(person)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#2C2327] py-2 text-[11px] font-bold text-white transition hover:bg-[#43353B] disabled:opacity-60"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {busyUid === person.uid ? "..." : "Request"}
                        </button>
                      )}
                      {rel === "outgoing" && outReq && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleDeclineOrCancel(outReq.id, "Request cancelled.")
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#ECF8F2] py-2 text-[11px] font-bold text-[#237B56]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Pending
                        </button>
                      )}
                      {rel === "incoming" && inReq && (
                        <button
                          type="button"
                          onClick={() => void handleAccept(inReq)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#2E9D70] py-2 text-[11px] font-bold text-white"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Accept
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Your Friends List */}
      {circleTab === "buddies" && (
      <div className="glass-card rounded-[32px] p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#2C2327]">
            Your Friends ({friends.length})
          </h3>
          {user && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#2F986E]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2F986E]" />
              Live
            </span>
          )}
        </div>

        {friends.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E6D9DD] bg-white/55 px-5 py-7 text-center">
            <p className="text-xs font-bold text-[#4C3D43]">
              No friends connected yet
            </p>
            <p className="mx-auto mt-1 max-w-xs text-[11px] font-medium text-[#8B7B81]">
              {user
                ? "Send a friend request to someone above — once they accept, both buddies show up live right here."
                : "Sign up with a profile above to discover people quitting in 2027 and add them as friends."}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {friends.map((f) => {
              const liveStreak = Math.max(0, nowMs - (f.streakAnchorMs || nowMs));
              return (
                <div
                  key={f.uid}
                  className="flex items-center gap-3 rounded-2xl border border-[#EFE5E8] bg-white/85 p-3.5 transition hover:bg-white"
                >
                  <MiniLungAvatar stageId={f.stageId} score={f.score} size={48} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-[#2C2327]">
                        {f.displayName}
                      </p>
                      <span className="shrink-0 rounded-full bg-[#F4ECEE] px-2 py-0.5 text-[9px] font-extrabold text-[#7D6C72]">
                        @{f.username}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#6F5E64] tabular-nums">
                      {f.score}% · {f.stageLabel} · clean {formatDuration(liveStreak)}
                      {f.country ? ` · ${f.country}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        playSoftChime("pop", soundEnabled);
                        setPreviewUser(f);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FFEDF3] px-3 py-1.5 text-[11px] font-bold text-[#C84A72] transition hover:bg-[#FFDDE8]"
                    >
                      <Heart className="h-3 w-3 fill-[#FF85A5] text-[#FF85A5]" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemoveFriend(f)}
                      className="rounded-full p-1.5 text-[#BCAAB0] transition hover:bg-[#FDECEF] hover:text-[#C85673]"
                      aria-label={`Remove ${f.displayName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Cheer Wall */}
      {circleTab === "buddies" && (
      <div className="glass-card rounded-[32px] p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 fill-[#FF8FAB] text-[#FF8FAB]" />
            <h3 className="font-display text-base font-semibold text-[#2C2327]">
              Cheer Wall
            </h3>
          </div>
          <span className="text-[11px] font-bold text-[#95848A]">
            {cheers.length} received
          </span>
        </div>

        {cheers.length === 0 ? (
          <p className="rounded-2xl bg-[#FBF7F8] py-6 text-center text-xs font-medium text-[#95848A]">
            Cheers from friends will land right here and brighten Oxy&apos;s day!
          </p>
        ) : (
          <div className="space-y-2">
            {cheers.slice(0, 12).map((c) => (
              <div
                key={c.id}
                className="flex items-center gap-3 rounded-2xl border border-[#F5E7EC] bg-[#FFF8FA] px-3.5 py-2.5"
              >
                <span className="text-xl">{c.emoji ?? "💗"}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#2C2327]">
                    {c.from ?? "A friend"}
                    {c.note && (
                      <span className="ml-1.5 font-medium text-[#6C5B61]">
                        &ldquo;{c.note}&rdquo;
                      </span>
                    )}
                  </p>
                  <p className="text-[10px] font-medium text-[#A08F95]">
                    {new Date(c.timestamp).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Progress & Stories Preview Modal */}
      <UserPreviewModal
        user={previewUser}
        viewerUid={user?.uid ?? null}
        relation={previewUser ? getRelation(previewUser.uid) : "none"}
        nowMs={nowMs}
        soundEnabled={soundEnabled}
        onClose={() => setPreviewUser(null)}
        onSendRequest={handleSendRequest}
        onAcceptRequest={async (u) => {
          const r = incomingByUid.get(u.uid);
          if (r) await handleAccept(r);
          setPreviewUser(null);
        }}
        onDeclineOrCancel={async (u) => {
          const r = incomingByUid.get(u.uid) ?? outgoingByUid.get(u.uid);
          if (r) {
            await handleDeclineOrCancel(
              r.id,
              incomingByUid.has(u.uid) ? "Request declined." : "Request cancelled."
            );
          }
          setPreviewUser(null);
        }}
        onSendCheer={handleSendCheer}
      />
    </div>
  );
}
