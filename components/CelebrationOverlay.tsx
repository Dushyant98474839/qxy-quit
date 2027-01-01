"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Award,
  Flame,
  Globe,
  Heart,
  Shield,
  Sparkles,
  Sun,
  Trophy,
  Users,
  Wind,
  X,
} from "lucide-react";
import { StoryVisibility, UserMission } from "@/lib/types";

export interface CelebrationPayload {
  kind: "mission" | "badge";
  title: string;
  subtitle: string;
  icon?: string;
  accent?: string;
  imageUrl?: string;
  mission?: UserMission;
}

interface CelebrationOverlayProps {
  celebration: CelebrationPayload | null;
  canShareMission?: boolean;
  onClose: () => void;
  onShareMission?: (mission: UserMission, visibility: StoryVisibility) => Promise<void>;
}

const CONFETTI_COLORS = [
  "#FFD166",
  "#FF7DA0",
  "#52C997",
  "#68A8F2",
  "#A987F5",
  "#FF9F68",
  "#FFE799",
];

function BadgeGlyph({ icon, className }: { icon?: string; className?: string }) {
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
    case "award":
      return <Award className={className} />;
    default:
      return <Trophy className={className} />;
  }
}

export function CelebrationOverlay({
  celebration,
  canShareMission = false,
  onClose,
  onShareMission,
}: CelebrationOverlayProps) {
  const [sharing, setSharing] = useState<StoryVisibility | null>(null);

  const pieces = useMemo(() => {
    if (!celebration) return [];
    return Array.from({ length: 38 }, (_, i) => {
      const left = ((i * 97 + 13) % 100);
      const size = i % 3 === 0 ? 11 : i % 3 === 1 ? 8 : 13;
      const isRibbon = i % 2 === 0;
      const drift = ((i % 7) - 3) * 32;
      const spin = (i % 2 === 0 ? 1 : -1) * (360 + (i % 5) * 95);
      const dur = 2.4 + (i % 6) * 0.28;
      const delay = (i % 8) * 0.08;
      return {
        id: i,
        left: `${left}%`,
        width: `${isRibbon ? size : size * 0.85}px`,
        height: `${isRibbon ? size * 0.45 : size * 0.85}px`,
        borderRadius: isRibbon ? "3px" : "999px",
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        drift: `${drift}px`,
        spin: `${spin}deg`,
        dur: `${dur}s`,
        delay: `${delay}s`,
      };
    });
  }, [celebration]);

  useEffect(() => {
    if (!celebration) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [celebration, onClose]);

  if (!celebration) return null;

  const isMission = celebration.kind === "mission";
  const canShareNow =
    isMission &&
    canShareMission &&
    onShareMission &&
    celebration.mission &&
    !celebration.mission.sharedStoryId;
  const accent = celebration.accent ?? (isMission ? "#E59D1A" : "#38A97C");

  async function triggerShare(vis: StoryVisibility) {
    if (!celebration?.mission || !onShareMission) return;
    setSharing(vis);
    try {
      await onShareMission(celebration.mission, vis);
      onClose();
    } finally {
      setSharing(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#23191D]/55 p-5 backdrop-blur-md"
      onClick={onClose}
    >
      {/* Fullscreen Confetti Shower */}
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={
            {
              left: p.left,
              width: p.width,
              height: p.height,
              borderRadius: p.borderRadius,
              backgroundColor: p.color,
              "--drift": p.drift,
              "--spin": p.spin,
              "--dur": p.dur,
              "--delay": p.delay,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Celebratory Victory Card */}
      <div
        className="badge-shimmer animate-modal-in relative z-[72] w-full max-w-sm overflow-hidden rounded-[36px] border-2 border-[#F5DC9B] p-7 text-center shadow-[0_32px_90px_-18px_rgba(32,18,12,0.52)]"
        style={{
          background:
            "radial-gradient(circle at 50% 8%, rgba(255,224,130,0.65) 0%, rgba(255,248,228,0.92) 40%, rgba(255,243,248,0.96) 76%, rgba(235,252,243,0.98) 100%)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#7A6355] transition hover:bg-white"
          aria-label="Close celebration"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Sunburst halo + popping medallion */}
        <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
          <div
            className="sunburst-spin pointer-events-none absolute inset-0 rounded-full opacity-55"
            style={{
              background: `repeating-conic-gradient(from 0deg, ${accent}44 0deg 14deg, transparent 14deg 30deg)`,
              maskImage: "radial-gradient(circle, black 35%, transparent 72%)",
              WebkitMaskImage: "radial-gradient(circle, black 35%, transparent 72%)",
            }}
          />
          <div
            className="trophy-pop relative flex h-20 w-20 items-center justify-center rounded-full shadow-[0_14px_34px_-8px_rgba(217,140,26,0.65)] ring-4 ring-white"
            style={{
              background: isMission
                ? "linear-gradient(145deg, #FFE89E 0%, #F7BD3E 52%, #D88A16 100%)"
                : `linear-gradient(145deg, #FFFFFF 0%, ${accent} 100%)`,
            }}
          >
            <BadgeGlyph
              icon={isMission ? "trophy" : celebration.icon}
              className="h-9 w-9 text-white drop-shadow-sm"
            />
          </div>
        </div>

        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#9A6010] shadow-xs">
          <Sparkles className="h-3 w-3 text-[#E59D1A]" />
          {isMission ? "Mission Accomplished" : "New Badge Unlocked"}
        </span>

        <h2 className="font-display mt-3 text-2xl font-bold leading-tight text-[#2C2017]">
          {isMission ? `“${celebration.title}”` : celebration.title}
        </h2>
        <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#6E5B52]">
          {celebration.subtitle}
        </p>

        {celebration.imageUrl && (
          <div className="mt-4 overflow-hidden rounded-2xl border-2 border-white shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={celebration.imageUrl}
              alt={celebration.title}
              className="max-h-44 w-full object-cover"
            />
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-5 space-y-2">
          {canShareNow && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={Boolean(sharing)}
                onClick={() => void triggerShare("public")}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#2C2327] py-2.5 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                <Globe className="h-3.5 w-3.5" />
                {sharing === "public" ? "Sharing…" : "Share globally"}
              </button>
              <button
                type="button"
                disabled={Boolean(sharing)}
                onClick={() => void triggerShare("circle")}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFE4EC] py-2.5 text-xs font-bold text-[#B53D65] transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                <Users className="h-3.5 w-3.5" />
                {sharing === "circle" ? "Sharing…" : "Buddies only"}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className={`w-full rounded-full py-3 text-xs font-extrabold transition ${
              canShareNow
                ? "bg-white/80 text-[#5E4A40] hover:bg-white"
                : "bg-gradient-to-r from-[#2C2327] to-[#46363C] text-white shadow-sm hover:-translate-y-0.5"
            }`}
          >
            {canShareNow ? "Maybe later" : "Keep going!"}
          </button>
        </div>
      </div>
    </div>
  );
}
