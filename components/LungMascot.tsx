"use client";

import { useEffect, useRef, useState } from "react";
import { getStageForScore } from "@/lib/health";
import { ComputedHealth, LungStageId } from "@/lib/types";

interface LungMascotProps {
  health: ComputedHealth;
  burst?: "smoke" | "sparkle" | "cheer" | "boop" | null;
  breathPhase?: "inhale" | "hold" | "exhale" | null;
  breathDurationSec?: number;
  onBoop?: () => void;
  size?: "hero" | "compact";
}

interface BurstParticle {
  id: number;
  tx: string;
  ty: string;
  rot: string;
  glyph: string;
  color: string;
}

export function LungMascot({
  health,
  burst,
  breathPhase = null,
  breathDurationSec,
  onBoop,
  size = "hero",
}: LungMascotProps) {
  const { score, stage, acuteMood, unlockedAccessories } = health;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [booped, setBooped] = useState(false);
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const [hour, setHour] = useState<number>(12);

  useEffect(() => {
    setHour(new Date().getHours());
  }, []);

  const isCoughing = (acuteMood === "coughing" || burst === "smoke") && !breathPhase;
  const isProud = acuteMood === "proud" || burst === "sparkle";
  const isCheered = acuteMood === "cheered" || burst === "cheer";
  const isBoopHappy = booped || burst === "boop";
  const isNight = hour >= 22 || hour < 6;

  const hasSprout =
    unlockedAccessories.includes("sprout") ||
    stage.id === "clearing" ||
    stage.id === "rosy" ||
    stage.id === "bloom";
  const hasBandaid =
    !unlockedAccessories.includes("bandaid_off") &&
    (stage.id === "sos" || stage.id === "dusty");
  const hasDaisy =
    unlockedAccessories.includes("daisy") ||
    stage.id === "rosy" ||
    stage.id === "bloom";
  const hasScarf = unlockedAccessories.includes("scarf") || stage.id === "bloom";
  const hasButterfly = unlockedAccessories.includes("butterfly");
  const hasHalo = unlockedAccessories.includes("halo") || stage.id === "bloom";
  const hasCrown = unlockedAccessories.includes("crown");

  const smudgeOpacity = Math.max(0, Math.min(0.6, ((85 - score) / 80) * 0.56));
  const showSmokePuffs =
    isCoughing || stage.id === "sos" || (stage.id === "dusty" && score < 35);
  const showSparkles =
    isProud ||
    isCheered ||
    breathPhase === "hold" ||
    stage.id === "clearing" ||
    stage.id === "rosy" ||
    stage.id === "bloom";
  const bronchialOpacity = breathPhase
    ? breathPhase === "inhale" || breathPhase === "hold"
      ? 0.42
      : 0.22
    : Math.max(0.1, (score / 100) * 0.26);

  // Subtle interactive pointer/eye tracking
  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setGaze({
      x: Math.max(-3.2, Math.min(3.2, nx * 3.4)),
      y: Math.max(-2.4, Math.min(2.4, ny * 2.5)),
    });
  }

  function handlePointerLeave() {
    setGaze({ x: 0, y: 0 });
  }

  function spawnParticles(kind: "boop" | "sparkle" | "cheer") {
    const base = Date.now();
    const glyphs =
      kind === "cheer"
        ? ["♥", "✦", "♥", "✿", "✦"]
        : kind === "sparkle"
          ? ["✦", "✧", "✦", "⋆", "✦"]
          : ["♥", "✦", "·", "♥", "✧"];
    const colors =
      kind === "cheer"
        ? ["#FF7DA0", "#FFD166", "#FF9BB8", "#7AD0A8", "#FF7DA0"]
        : kind === "sparkle"
          ? ["#FFD166", "#58C294", "#FF8FAB", "#85C1FF", "#FFD166"]
          : ["#FF8FAB", "#FFD166", "#58C294", "#FF7DA0", "#FFB3C6"];

    const next: BurstParticle[] = glyphs.map((glyph, i) => {
      const angle = -Math.PI / 2 + (i - 2) * 0.45 + (Math.random() - 0.5) * 0.2;
      const dist = 54 + Math.random() * 28;
      return {
        id: base + i,
        tx: `${Math.round(Math.cos(angle) * dist)}px`,
        ty: `${Math.round(Math.sin(angle) * dist - 14)}px`,
        rot: `${Math.round((Math.random() - 0.5) * 48)}deg`,
        glyph,
        color: colors[i % colors.length],
      };
    });
    setParticles((cur) => [...cur.slice(-8), ...next]);
    setTimeout(() => {
      setParticles((cur) => cur.filter((p) => !next.some((n) => n.id === p.id)));
    }, 1250);
  }

  useEffect(() => {
    if (burst === "sparkle") spawnParticles("sparkle");
    if (burst === "cheer") spawnParticles("cheer");
  }, [burst]);

  function handleClick() {
    setBooped(true);
    spawnParticles("boop");
    onBoop?.();
    setTimeout(() => setBooped(false), 680);
  }

  const breathClass = breathPhase
    ? ""
    : isCoughing
      ? "lulu-breath-wheeze"
      : stage.id === "sos"
        ? "lulu-breath-tired"
        : "lulu-breath-calm";

  const breathTransform =
    breathPhase === "inhale"
      ? "scale(1.11, 1.13) translateY(-6px)"
      : breathPhase === "hold"
        ? "scale(1.12, 1.14) translateY(-7px)"
        : breathPhase === "exhale"
          ? "scale(0.96, 0.94) translateY(3px)"
          : undefined;

  const breathDuration = breathPhase
    ? `${Math.max(0.8, breathDurationSec ?? (breathPhase === "exhale" ? 6 : 4))}s`
    : undefined;

  const sizeClass =
    size === "compact"
      ? "h-[168px] w-[190px]"
      : "h-[248px] w-[274px] sm:h-[268px] sm:w-[298px]";

  return (
    <div
      ref={wrapRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      className={`relative mx-auto flex ${sizeClass} cursor-pointer select-none items-center justify-center`}
      role="button"
      tabIndex={0}
      aria-label={`Oxy lung mascot at ${score}% recovery (${stage.label}). Tap to boop!`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      {/* Multi-layered soft ambient aura */}
      <div
        className="pointer-events-none absolute inset-2 rounded-full blur-2xl transition-all duration-1000"
        style={{
          transform:
            breathPhase === "inhale" || breathPhase === "hold"
              ? "scale(1.18)"
              : breathPhase === "exhale"
                ? "scale(0.92)"
                : "scale(1)",
          background: isCoughing
            ? "radial-gradient(circle, rgba(154,144,154,0.34) 0%, rgba(154,144,154,0) 72%)"
            : breathPhase === "inhale" || breathPhase === "hold"
              ? "radial-gradient(circle, rgba(110,224,180,0.44) 0%, rgba(255,190,214,0.34) 48%, transparent 76%)"
              : stage.id === "bloom"
                ? "radial-gradient(circle, rgba(255,184,210,0.52) 0%, rgba(255,228,158,0.30) 48%, transparent 76%)"
                : `radial-gradient(circle, ${stage.glowA} 0%, ${stage.glowB} 55%, transparent 76%)`,
        }}
      />

      {/* Subtle breathing pulse ring in breath mode */}
      {breathPhase && (
        <div
          className="pointer-events-none absolute inset-5 rounded-full border-2 transition-all ease-in-out"
          style={{
            borderColor:
              breathPhase === "hold" ? "rgba(245,196,81,0.55)" : "rgba(86,194,148,0.45)",
            transform:
              breathPhase === "inhale" || breathPhase === "hold"
                ? "scale(1.16)"
                : "scale(0.84)",
            transitionDuration: breathDuration ?? "3.6s",
          }}
        />
      )}

      {/* Ground shadow */}
      <div
        className={`pointer-events-none absolute bottom-4 h-5 w-36 rounded-full transition-all duration-700 ${
          isCoughing ? "opacity-25" : breathPhase ? "" : "lulu-shadow"
        }`}
        style={{
          background: stage.lungDark,
          opacity: breathPhase === "inhale" || breathPhase === "hold" ? 0.1 : 0.17,
          transform:
            breathPhase === "inhale" || breathPhase === "hold" ? "scaleX(0.84)" : "scaleX(1)",
        }}
      />

      {/* Floating boop/cheer/sparkle particles */}
      {particles.map((p) => (
        <span
          key={p.id}
          className="lulu-burst-particle pointer-events-none absolute left-1/2 top-1/3 z-20 text-lg font-bold"
          style={
            {
              color: p.color,
              "--tx": p.tx,
              "--ty": p.ty,
              "--rot": p.rot,
            } as React.CSSProperties
          }
        >
          {p.glyph}
        </span>
      ))}

      {/* Main SVG Character */}
      <div
        className={`relative z-10 h-full w-full ${booped ? "lulu-squish" : ""}`}
        style={
          breathTransform
            ? {
                transform: breathTransform,
                transformOrigin: "50% 80%",
                transition: `transform ${breathDuration} cubic-bezier(0.37, 0, 0.63, 1)`,
              }
            : undefined
        }
      >
        <svg
          viewBox="0 0 280 250"
          className={`h-full w-full overflow-visible ${breathClass}`}
          role="presentation"
        >
          <defs>
            <radialGradient id="lobeLeftGrad" cx="36%" cy="28%" r="74%">
              <stop offset="0%" stopColor={stage.lungLight} />
              <stop offset="58%" stopColor={stage.lungMain} />
              <stop offset="100%" stopColor={stage.lungDark} />
            </radialGradient>
            <radialGradient id="lobeRightGrad" cx="64%" cy="28%" r="74%">
              <stop offset="0%" stopColor={stage.lungLight} />
              <stop offset="58%" stopColor={stage.lungMain} />
              <stop offset="100%" stopColor={stage.lungDark} />
            </radialGradient>
            <linearGradient id="tracheaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={stage.lungLight} />
              <stop offset="50%" stopColor={stage.lungMain} />
              <stop offset="100%" stopColor={stage.lungDark} />
            </linearGradient>
            <filter id="softGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle late-night crescent moon charm */}
          {isNight && !breathPhase && (
            <g transform="translate(36, 48)" opacity="0.55" className="lulu-float-slow">
              <path
                d="M12 2 A11 11 0 1 0 22 16 A8.5 8.5 0 1 1 12 2 Z"
                fill="#E8C988"
              />
            </g>
          )}

          {/* Golden halo for 9m / Restored Flow */}
          {hasHalo && !isCoughing && (
            <g className="lulu-float-slow">
              <ellipse
                cx="140"
                cy="25"
                rx="29"
                ry="7.5"
                fill="none"
                stroke="#F7C957"
                strokeWidth="4.6"
                filter="url(#softGlow)"
                opacity="0.92"
              />
              <ellipse
                cx="140"
                cy="25"
                rx="29"
                ry="7.5"
                fill="none"
                stroke="#FFF4C2"
                strokeWidth="1.6"
                opacity="0.95"
              />
            </g>
          )}

          {/* Crown at 1 year */}
          {hasCrown && !isCoughing && (
            <g transform="translate(122, 16)" className="lulu-float-slow">
              <path
                d="M3 20 L6 6 L14 14 L18 4 L22 14 L30 6 L33 20 Z"
                fill="#FFD166"
                stroke="#8B6331"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <circle cx="18" cy="14" r="2.2" fill="#FF8FAB" />
            </g>
          )}

          {/* Tiny healing sprout on top of trachea */}
          {hasSprout && !hasCrown && (
            <g
              transform="translate(140, 44)"
              className="lulu-sway"
              opacity={isCoughing ? 0.55 : 1}
            >
              <path
                d="M0 4 Q0 -10 1 -16"
                fill="none"
                stroke="#4D9E74"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d="M1 -12 Q-14 -24 -18 -9 Q-7 -2 1 -10 Z"
                fill="#7FD9AA"
                stroke="#3C805D"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M1 -15 Q16 -27 20 -12 Q9 -4 1 -12 Z"
                fill="#A2EAC4"
                stroke="#3C805D"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Stubby rounded feet */}
          <g stroke={stage.lungOutline} strokeWidth="3.2" strokeLinecap="round">
            <ellipse cx="98" cy="213" rx="14.5" ry="9.5" fill={stage.lungDark} />
            <ellipse cx="182" cy="213" rx="14.5" ry="9.5" fill={stage.lungDark} />
          </g>

          {/* Animated arms */}
          <g
            className={
              isProud || isBoopHappy
                ? "lulu-wave-happy"
                : breathPhase
                  ? ""
                  : "lulu-wave-idle-l"
            }
          >
            <path
              d="M44 134 Q22 127 23 142 Q24 155 44 150"
              fill={stage.lungMain}
              stroke={stage.lungOutline}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <g
            className={
              isProud || isBoopHappy
                ? "lulu-wave-happy-r"
                : breathPhase
                  ? ""
                  : "lulu-wave-idle-r"
            }
          >
            <path
              d="M236 134 Q258 127 257 142 Q256 155 236 150"
              fill={stage.lungMain}
              stroke={stage.lungOutline}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Trachea */}
          <g>
            <path
              d="M126 52 Q126 42 140 42 Q154 42 154 52 L154 96 L126 96 Z"
              fill="url(#tracheaGrad)"
              stroke={stage.lungOutline}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M131 58 Q140 61 149 58 M131 69 Q140 72 149 69 M131 80 Q140 83 149 80"
              fill="none"
              stroke={stage.lungOutline}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.3"
            />
          </g>

          {/* Inhale oxygen particles pulled smoothly into the trachea */}
          {breathPhase === "inhale" && (
            <g fill="#7ADDB3" filter="url(#softGlow)">
              <circle cx="134" cy="36" r="4" className="lulu-o2-inhale" />
              <circle
                cx="146"
                cy="30"
                r="3.2"
                fill="#FFFFFF"
                className="lulu-o2-inhale"
                style={{ animationDelay: "0.45s" }}
              />
              <circle
                cx="140"
                cy="24"
                r="4.5"
                fill="#A8F0CE"
                className="lulu-o2-inhale"
                style={{ animationDelay: "0.85s" }}
              />
            </g>
          )}

          {/* Cozy Cloud Scarf at 14d+ */}
          {hasScarf && (
            <g>
              <path
                d="M119 81 Q140 88 161 81 Q165 89 158 95 Q140 100 122 95 Q115 89 119 81 Z"
                fill="#FFFDF9"
                stroke={stage.lungOutline}
                strokeWidth="2.3"
                strokeLinejoin="round"
              />
              <path
                d="M148 93 Q154 106 151 116 Q145 117 142 114 Q142 103 139 95 Z"
                fill="#FFF6EE"
                stroke={stage.lungOutline}
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
              <circle cx="131" cy="89" r="2" fill="#82CBA6" />
              <circle cx="140" cy="91" r="2" fill="#FF9EB8" />
            </g>
          )}

          {/* Left plump mochi lung lobe */}
          <path
            d="M134 94
               C122 72, 76 74, 56 108
               C36 142, 42 194, 78 206
               C106 215, 130 198, 134 176
               C136 164, 136 112, 134 94 Z"
            fill="url(#lobeLeftGrad)"
            stroke={stage.lungOutline}
            strokeWidth="3.4"
            strokeLinejoin="round"
            className="transition-colors duration-700"
          />

          {/* Right plump mochi lung lobe */}
          <path
            d="M146 94
               C158 72, 204 74, 224 108
               C244 142, 238 194, 202 206
               C174 215, 150 198, 146 176
               C144 164, 144 112, 146 94 Z"
            fill="url(#lobeRightGrad)"
            stroke={stage.lungOutline}
            strokeWidth="3.4"
            strokeLinejoin="round"
            className="transition-colors duration-700"
          />

          {/* Center bridge */}
          <path
            d="M126 118 Q140 124 154 118 L154 164 Q140 156 126 164 Z"
            fill={stage.lungMain}
            className="transition-colors duration-700"
          />
          <path
            d="M126 164 Q140 156 154 164"
            fill="none"
            stroke={stage.lungOutline}
            strokeWidth="2.3"
            strokeLinecap="round"
            opacity="0.28"
          />

          {/* Soft inner bronchial tree silhouette that illuminates during healing & inhale! */}
          <g
            fill="none"
            stroke={breathPhase === "inhale" || breathPhase === "hold" ? "#FFFFFF" : stage.lungLight}
            strokeWidth={breathPhase ? "3.2" : "2.6"}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={bronchialOpacity}
            className="transition-all duration-700"
          >
            <path d="M134 102 C118 112, 102 126, 88 152" />
            <path d="M104 126 C92 126, 80 122, 72 116" />
            <path d="M92 150 C80 156, 70 166, 66 178" />
            <path d="M98 168 C98 178, 102 186, 108 192" />
            <path d="M146 102 C162 112, 178 126, 192 152" />
            <path d="M176 126 C188 126, 200 122, 208 116" />
            <path d="M188 150 C200 156, 210 166, 214 178" />
            <path d="M182 168 C182 178, 178 186, 172 192" />
          </g>

          {/* Plush glossy specular highlights */}
          <ellipse
            cx="80"
            cy="108"
            rx="16.5"
            ry="8.5"
            transform="rotate(-28 80 108)"
            fill="#FFFFFF"
            opacity="0.46"
          />
          <circle cx="64" cy="122" r="4" fill="#FFFFFF" opacity="0.36" />
          <ellipse
            cx="200"
            cy="108"
            rx="16.5"
            ry="8.5"
            transform="rotate(28 200 108)"
            fill="#FFFFFF"
            opacity="0.46"
          />
          <circle cx="216" cy="122" r="4" fill="#FFFFFF" opacity="0.36" />

          {/* Subtle smoky spots that gradually fade as recovery rises */}
          {smudgeOpacity > 0.04 && (
            <g fill="#5C5358" opacity={smudgeOpacity} className="transition-opacity duration-700">
              <ellipse cx="70" cy="176" rx="11" ry="8" opacity="0.35" />
              <circle cx="88" cy="190" r="6" opacity="0.28" />
              <ellipse cx="208" cy="174" rx="12" ry="9" opacity="0.34" />
              <circle cx="190" cy="188" r="5.5" opacity="0.24" />
              <circle cx="62" cy="154" r="4.5" opacity="0.21" />
              <circle cx="218" cy="150" r="4" opacity="0.21" />
            </g>
          )}

          {/* Tiny band-aid until 72h */}
          {hasBandaid && (
            <g transform="translate(204, 172) rotate(-18)">
              <rect
                x="-14"
                y="-7"
                width="28"
                height="14"
                rx="6"
                fill="#FCE8D0"
                stroke="#9D7A62"
                strokeWidth="2"
              />
              <rect x="-5" y="-6" width="10" height="12" fill="#F4D3B1" opacity="0.88" />
              <circle cx="-9" cy="0" r="1.2" fill="#C4A083" />
              <circle cx="9" cy="0" r="1.2" fill="#C4A083" />
            </g>
          )}

          {/* Daisy at 30d / Rosy+ */}
          {hasDaisy && !isCoughing && (
            <g transform="translate(76, 86) rotate(-18)" className="lulu-sway">
              <circle cx="0" cy="-9" r="6" fill="#FFFFFF" stroke="#B79FA6" strokeWidth="1.4" />
              <circle cx="8.5" cy="-2.8" r="6" fill="#FFFFFF" stroke="#B79FA6" strokeWidth="1.4" />
              <circle cx="5.2" cy="7.2" r="6" fill="#FFFFFF" stroke="#B79FA6" strokeWidth="1.4" />
              <circle cx="-5.2" cy="7.2" r="6" fill="#FFFFFF" stroke="#B79FA6" strokeWidth="1.4" />
              <circle cx="-8.5" cy="-2.8" r="6" fill="#FFFFFF" stroke="#B79FA6" strokeWidth="1.4" />
              <circle cx="0" cy="0" r="5.5" fill="#FFD166" stroke="#C59234" strokeWidth="1.4" />
            </g>
          )}

          {/* Rosy cheeks */}
          <ellipse
            cx="88"
            cy="154"
            rx={isBoopHappy ? "13" : "11"}
            ry={isBoopHappy ? "7.4" : "6.5"}
            fill={stage.cheek}
            opacity={isCoughing ? 0.24 : isProud || isBoopHappy ? 0.88 : 0.65}
            className="transition-all duration-300"
          />
          <ellipse
            cx="192"
            cy="154"
            rx={isBoopHappy ? "13" : "11"}
            ry={isBoopHappy ? "7.4" : "6.5"}
            fill={stage.cheek}
            opacity={isCoughing ? 0.24 : isProud || isBoopHappy ? 0.88 : 0.65}
            className="transition-all duration-300"
          />

          {/* Face expressions (with live gaze tracking on open eyes!) */}
          {breathPhase ? (
            <g stroke={stage.lungOutline} strokeWidth="3.3" strokeLinecap="round" fill="none">
              {/* Serene closed breathing eyes */}
              <path d="M96 140 Q105 146 114 140" />
              <path d="M166 140 Q175 146 184 140" />
              {breathPhase === "exhale" ? (
                <ellipse
                  cx="140"
                  cy="151"
                  rx="4.5"
                  ry="4"
                  fill={stage.lungOutline}
                  opacity="0.72"
                />
              ) : (
                <path d="M132 149 Q140 155 148 149" />
              )}
            </g>
          ) : isCoughing ? (
            <g stroke={stage.lungOutline} strokeWidth="3.6" strokeLinecap="round" fill="none">
              <path d="M97 134 L111 140 L97 146" />
              <path d="M183 134 L169 140 L183 146" />
              <ellipse
                cx="140"
                cy="149"
                rx="6.5"
                ry="7.5"
                fill="#6E434E"
                stroke={stage.lungOutline}
                strokeWidth="2.4"
              />
              <path
                d="M212 126 Q218 136 212 142 Q206 136 212 126 Z"
                fill="#A8D8EA"
                stroke="#689CB3"
                strokeWidth="1.6"
              />
            </g>
          ) : isProud || isBoopHappy || stage.id === "bloom" ? (
            <g>
              <path
                d="M95 142 Q105 129 115 142"
                fill="none"
                stroke={stage.lungOutline}
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path
                d="M165 142 Q175 129 185 142"
                fill="none"
                stroke={stage.lungOutline}
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path
                d="M130 146 Q135 154 140 148 Q145 154 150 146"
                fill="none"
                stroke={stage.lungOutline}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {(stage.id === "bloom" || isBoopHappy) && (
                <>
                  <circle cx="94" cy="127" r="2.2" fill="#FFD166" />
                  <circle cx="186" cy="127" r="2.2" fill="#FFD166" />
                </>
              )}
            </g>
          ) : stage.id === "sos" ? (
            <g>
              <g transform={`translate(${gaze.x}, ${gaze.y})`}>
                <circle cx="105" cy="142" r="7.5" fill={stage.lungOutline} />
                <circle cx="102.5" cy="139.5" r="2.6" fill="#FFFFFF" />
                <circle cx="175" cy="142" r="7.5" fill={stage.lungOutline} />
                <circle cx="172.5" cy="139.5" r="2.6" fill="#FFFFFF" />
              </g>
              <path d="M96 128 L112 132" stroke={stage.lungOutline} strokeWidth="2.8" strokeLinecap="round" />
              <path d="M184 128 L168 132" stroke={stage.lungOutline} strokeWidth="2.8" strokeLinecap="round" />
              <path
                d="M132 152 Q136 147 140 151 Q144 147 148 152"
                fill="none"
                stroke={stage.lungOutline}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g>
              <g className="lulu-blink">
                <g transform={`translate(${gaze.x}, ${gaze.y})`}>
                  <ellipse cx="105" cy="140" rx="7.6" ry="8.4" fill={stage.lungOutline} />
                  <circle cx="102.2" cy="136.4" r="3.1" fill="#FFFFFF" />
                  <circle cx="108.2" cy="142.8" r="1.4" fill="#FFFFFF" opacity="0.88" />

                  <ellipse cx="175" cy="140" rx="7.6" ry="8.4" fill={stage.lungOutline} />
                  <circle cx="172.2" cy="136.4" r="3.1" fill="#FFFFFF" />
                  <circle cx="178.2" cy="142.8" r="1.4" fill="#FFFFFF" opacity="0.88" />
                </g>
              </g>
              {stage.id === "dusty" ? (
                <path
                  d="M133 148 Q140 153 147 148"
                  fill="none"
                  stroke={stage.lungOutline}
                  strokeWidth="2.9"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M130 146 Q140 156.5 150 146"
                  fill="none"
                  stroke={stage.lungOutline}
                  strokeWidth="3.1"
                  strokeLinecap="round"
                />
              )}
            </g>
          )}

          {/* Animated fluttering butterfly friend at 90d */}
          {hasButterfly && !isCoughing && (
            <g className="lulu-butterfly">
              <ellipse cx="-6" cy="-2" rx="6" ry="5" fill="#FFD166" opacity="0.92" className="lulu-wing-l" />
              <ellipse cx="6" cy="-2" rx="6" ry="5" fill="#FFB3C6" opacity="0.92" className="lulu-wing-r" />
              <ellipse cx="-5" cy="4" rx="4" ry="3.5" fill="#FFE699" className="lulu-wing-l" />
              <ellipse cx="5" cy="4" rx="4" ry="3.5" fill="#FFD1DC" className="lulu-wing-r" />
              <line x1="0" y1="-5" x2="0" y2="7" stroke="#683A47" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          )}

          {/* Gentle rising oxygen bubbles in healthy stages */}
          {!isCoughing && score >= 50 && (
            <g fill="#FFFFFF" opacity="0.65">
              <circle cx="46" cy="110" r="3.6" className="lulu-o2-1" stroke="#A6E3C6" strokeWidth="1.2" />
              <circle cx="238" cy="118" r="3" className="lulu-o2-2" stroke="#FFD1DF" strokeWidth="1.2" />
              {score >= 70 && (
                <circle cx="66" cy="70" r="2.8" className="lulu-o2-3" stroke="#A6E3C6" strokeWidth="1.2" />
              )}
            </g>
          )}

          {/* Smoke puffs */}
          {showSmokePuffs && (
            <g fill="#B7B0B5">
              <circle cx="54" cy="76" r="9" className="lulu-puff-1" opacity="0.65" />
              <circle cx="42" cy="64" r="6" className="lulu-puff-2" opacity="0.55" />
              <circle cx="226" cy="78" r="8" className="lulu-puff-2" opacity="0.6" />
              {isCoughing && (
                <>
                  <circle cx="140" cy="144" r="6" fill="#C7C1C5" className="lulu-cough-puff" />
                  <circle cx="152" cy="136" r="9" fill="#B5AEB2" className="lulu-cough-puff-2" />
                </>
              )}
            </g>
          )}

          {/* Sparkles & floating heart */}
          {(showSparkles || isCheered) && !isCoughing && (
            <g>
              <path
                d="M42 78 L44 71 L46 78 L53 80 L46 82 L44 89 L42 82 L35 80 Z"
                fill="#FFD166"
                className="lulu-twinkle-1"
              />
              <path
                d="M234 90 L235.5 84.5 L237 90 L242.5 91.5 L237 93 L235.5 98.5 L234 93 L228.5 91.5 Z"
                fill="#6BD0A2"
                className="lulu-twinkle-2"
              />
              {(isCheered || stage.id === "bloom") && (
                <g transform="translate(222, 58)" className="lulu-heart-pop">
                  <path
                    d="M0 4 C0 -2 -9 -2 -9 4 C-9 10 0 15 0 15 C0 15 9 10 9 4 C9 -2 0 -2 0 4 Z"
                    fill="#FF8FAB"
                  />
                </g>
              )}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

/** Compact lung buddy avatar for Friend Circle cards */
export function MiniLungAvatar({
  stageId,
  score = 65,
  size = 44,
}: {
  stageId?: LungStageId;
  score?: number;
  size?: number;
}) {
  const stage = getStageForScore(
    stageId === "sos"
      ? 20
      : stageId === "dusty"
        ? 40
        : stageId === "clearing"
          ? 60
          : stageId === "rosy"
            ? 78
            : stageId === "bloom"
              ? 94
              : score
  );

  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-2xl border border-white/90 shadow-xs"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, ${stage.bgFrom}, ${stage.bgTo})`,
      }}
    >
      <svg viewBox="0 0 80 72" className="h-[78%] w-[78%]">
        <path
          d="M36 14 Q36 10 40 10 Q44 10 44 14 L44 30 L36 30 Z"
          fill={stage.lungMain}
          stroke={stage.lungOutline}
          strokeWidth="2.6"
        />
        <path
          d="M38 28 C33 18, 16 20, 10 34 C4 48, 8 62, 22 65 C31 67, 37 61, 38 54 Z"
          fill={stage.lungMain}
          stroke={stage.lungOutline}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M42 28 C47 18, 64 20, 70 34 C76 48, 72 62, 58 65 C49 67, 43 61, 42 54 Z"
          fill={stage.lungMain}
          stroke={stage.lungOutline}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="28" cy="44" r="3" fill={stage.lungOutline} />
        <circle cx="52" cy="44" r="3" fill={stage.lungOutline} />
        <path
          d="M36 49 Q40 53 44 49"
          fill="none"
          stroke={stage.lungOutline}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
