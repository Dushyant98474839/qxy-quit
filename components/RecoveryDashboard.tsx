"use client";

"use client";

import { useState } from "react";
import {
  Activity,
  Award,
  Clock,
  Flame,
  HeartPulse,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatMoney } from "@/lib/health";
import { playSoftChime } from "@/lib/sound";
import { ComputedHealth, UserProfile } from "@/lib/types";

interface RecoveryDashboardProps {
  health: ComputedHealth;
  profile: UserProfile;
  soundEnabled: boolean;
}

export function RecoveryDashboard({
  health,
  profile,
  soundEnabled,
}: RecoveryDashboardProps) {
  const [subTab, setSubTab] = useState<"index" | "insights" | "timeline">("index");
  const { stage, pillars, projections, retention } = health;

  // Build crisp SVG projection polyline
  const chartW = 420;
  const chartH = 152;
  const padX = 32;
  const padY = 20;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const pts = projections.map((p, i) => {
    const x = padX + (i / Math.max(1, projections.length - 1)) * innerW;
    const y = padY + innerH - (Math.max(0, Math.min(100, p.score)) / 100) * innerH;
    return { ...p, x, y };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(
    padY + innerH
  ).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;

  const lifeHours = Math.floor(retention.lifeMinutesRegained / 60);
  const lifeMins = retention.lifeMinutesRegained % 60;

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Minimal Sub-menu Switcher (matches Circle page!) */}
      <div className="glass-card rounded-[28px] p-3">
        <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F3E9EC]/90 p-1 text-xs font-bold">
          {(
            [
              { id: "index", label: "Index" },
              { id: "insights", label: "Insights" },
              { id: "timeline", label: "Timeline" },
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

      {/* ================= INDEX SUB-TAB ================= */}
      {subTab === "index" && (
        <>
      {/* Transparent Recovery Index Formula Card */}
      <div className="glass-card rounded-[32px] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F6EFF1] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#7A626B]">
              <HeartPulse className="h-3 w-3 text-[#D65A7B]" />
              Lung Recovery Index
            </div>
            <h2 className="font-display mt-2 text-2xl font-semibold text-[#2C2327]">
              {health.score}% · {stage.label}
            </h2>
            <p className="mt-1 max-w-md text-xs font-medium leading-relaxed text-[#78686E]">
              {stage.tagline}
            </p>
          </div>
          <div className="rounded-2xl border border-[#EFE4E7] bg-white/80 px-3.5 py-2.5 text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A898F]">
              Exposure
            </p>
            <p className="font-display text-lg font-bold text-[#2C2327] tabular-nums">
              {health.packYears} <span className="text-xs font-semibold text-[#8A787F]">pk-yrs</span>
            </p>
          </div>
        </div>

        {/* Formula pills */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#FAF4F6] p-3 text-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A898F]">
              Baseline
            </p>
            <p className="font-display text-base font-bold text-[#4C3E43] tabular-nums">
              {health.startScore}%
            </p>
          </div>
          <div className="border-x border-[#EFE2E6]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#4C9B7A]">
              Healing +
            </p>
            <p className="font-display text-base font-bold text-[#258B61] tabular-nums">
              +{health.healingGain.toFixed(1)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#B66A80]">
              Smoke Load −
            </p>
            <p className="font-display text-base font-bold text-[#B94D6C] tabular-nums">
              −{health.smokePenalty.toFixed(1)}
            </p>
          </div>
        </div>

        {/* 4 Physiological Pillars */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {pillars.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-[#F0E5E8] bg-white/80 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-xs font-extrabold text-[#2C2327]">
                    {p.label}
                  </span>
                </div>
                <span className="text-xs font-extrabold tabular-nums" style={{ color: p.color }}>
                  {p.score}%
                </span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F1E9EB]">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${Math.max(4, p.score)}%`,
                    backgroundColor: p.color,
                  }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-[#8A7980]">
                <span className="capitalize">{p.status}</span>
                <span>{p.timeframe} · {p.weight}% weight</span>
              </div>
              <p className="mt-1.5 text-[11px] font-medium leading-snug text-[#7D6C72]">
                {p.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
        </>
      )}

      {/* ================= INSIGHTS SUB-TAB (Curve + Impact + Triggers) ================= */}
      {subTab === "insights" && (
        <>
      {/* Projected Recovery Trajectory SVG Chart */}
      <div className="glass-card rounded-[32px] p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECF8F2] text-[#2B996D]">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold leading-tight text-[#2C2327]">
                Smoke-Free Recovery Curve
              </h3>
              <p className="text-[11px] font-medium text-[#827278]">
                Where your index climbs if you stay clean from right now
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#ECF8F2] px-2.5 py-1 text-[10px] font-extrabold text-[#25825C] tabular-nums">
            1y goal: {health.maxYearCeiling}%
          </span>
        </div>

        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${chartW} ${chartH + 22}`} className="w-full min-w-[300px]">
            <defs>
              <linearGradient id="recGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stage.barTo} stopOpacity="0.34" />
                <stop offset="100%" stopColor={stage.barTo} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[25, 50, 75, 100].map((v) => {
              const y = padY + innerH - (v / 100) * innerH;
              return (
                <g key={v}>
                  <line
                    x1={padX}
                    x2={chartW - padX}
                    y1={y}
                    y2={y}
                    stroke="#ECE2E5"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={padX - 10}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[#A7979D] text-[8px] font-bold"
                  >
                    {v}
                  </text>
                </g>
              );
            })}

            <path d={areaPath} fill="url(#recGrad)" />
            <path
              d={linePath}
              fill="none"
              stroke={stage.accent}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {pts.map((p) => (
              <g key={p.label}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={p.current ? 5 : 3.4}
                  fill={p.current ? "#2C2327" : "#FFFFFF"}
                  stroke={p.current ? "#FFFFFF" : stage.accent}
                  strokeWidth={p.current ? 2 : 2.2}
                />
                <text
                  x={p.x}
                  y={p.y - 9}
                  textAnchor="middle"
                  className="fill-[#4E3E44] text-[9px] font-extrabold"
                >
                  {p.score}%
                </text>
                <text
                  x={p.x}
                  y={chartH + 10}
                  textAnchor="middle"
                  className="fill-[#8E7D83] text-[9px] font-bold"
                >
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* Real-world Impact Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass-card rounded-[24px] p-3.5 text-center">
          <Wallet className={`mx-auto mb-1.5 h-4 w-4 ${health.moneySaved < 0 ? "text-[#C55B76]" : "text-[#2E966C]"}`} />
          <p className={`font-display text-lg font-bold tabular-nums ${health.moneySaved < 0 ? "text-[#C55B76]" : "text-[#2C2327]"}`}>
            {formatMoney(health.moneySaved, profile.currency)}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
            Total Saved
          </p>
        </div>
        <div className="glass-card rounded-[24px] p-3.5 text-center">
          <Activity className="mx-auto mb-1.5 h-4 w-4 text-[#D25C7E]" />
          <p className="font-display text-lg font-bold text-[#2C2327] tabular-nums">
            {health.avoidedCigs}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
            Cigs skipped
          </p>
        </div>
        <div className="glass-card rounded-[24px] p-3.5 text-center">
          <ShieldCheck className="mx-auto mb-1.5 h-4 w-4 text-[#5C9CE6]" />
          <p className="font-display text-lg font-bold text-[#2C2327] tabular-nums">
            {retention.packsAvoided}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
            Packs avoided
          </p>
        </div>
        <div className="glass-card rounded-[24px] p-3.5 text-center">
          <Clock className="mx-auto mb-1.5 h-4 w-4 text-[#8E6FD4]" />
          <p className="font-display text-lg font-bold text-[#2C2327] tabular-nums">
            {lifeHours > 0 ? `${lifeHours}h ${lifeMins}m` : `${lifeMins}m`}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
            Est. time*
          </p>
        </div>
      </div>

      {/* Trigger Insights (when smoke notes exist) */}
      {retention.triggerStats.length > 0 && (
        <div className="glass-card rounded-[28px] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#CF6B4E]" />
            <h3 className="font-display text-base font-semibold text-[#2C2327]">
              Trigger Patterns
            </h3>
          </div>
          <div className="space-y-2.5">
            {retention.triggerStats.map((t) => (
              <div key={t.tag} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="capitalize text-[#3B3135]">{t.tag}</span>
                  <span className="text-[#86757B] tabular-nums">
                    {t.count}× ({t.percent}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2E9EC]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#E68A72] to-[#E8A58C]"
                    style={{ width: `${Math.max(8, t.percent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          {retention.topTrigger && (
            <p className="mt-3 rounded-2xl bg-[#FFF6F2] px-3.5 py-2 text-[11px] font-semibold text-[#8A5440]">
              Gentle tip: your top trigger is <strong>&ldquo;{retention.topTrigger}&rdquo;</strong>. Try one 4-2-6 breathing round right before that moment hits.
            </p>
          )}
        </div>
      )}
        </>
      )}

      {/* ================= TIMELINE SUB-TAB ================= */}
      {subTab === "timeline" && (
      <div className="glass-card rounded-[32px] p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4.5 w-4.5 text-[#D89A30]" />
            <h3 className="font-display text-base font-semibold text-[#2C2327]">
              Clinical Recovery Timeline
            </h3>
          </div>
          <span className="text-[11px] font-bold text-[#8B7B81]">
            {health.milestones.filter((m) => m.unlocked).length}/{health.milestones.length} hit
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {health.milestones.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl border p-3.5 transition ${
                m.unlocked
                  ? "border-[#BEE8D2] bg-[#F2FBF6]"
                  : "border-[#EFE5E8] bg-white/75"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#2C2327]">
                  {m.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    m.unlocked
                      ? "bg-[#38AA7C] text-white"
                      : "bg-[#EFE6E8] text-[#7D6C72]"
                  }`}
                >
                  {m.shortTime}
                </span>
              </div>
              <p className="mt-1 text-[11px] font-medium leading-snug text-[#76666C]">
                {m.detail}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#A5949A]">
                  {m.source}
                </span>
                {!m.unlocked && (
                  <span className="text-[9px] font-bold text-[#95848A] tabular-nums">
                    {Math.round(m.progress * 100)}%
                  </span>
                )}
              </div>
              {!m.unlocked && (
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE6E8]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#F092AB] to-[#79CFA7]"
                    style={{ width: `${Math.max(4, Math.round(m.progress * 100))}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <p className="mt-4 text-center text-[10px] font-medium leading-relaxed text-[#9C8B91]">
          *Estimates grounded in CDC, WHO &amp; American Cancer Society cessation timelines
          and observational ~11 min/cig figures — educational wellness tracking, not a medical diagnosis.
        </p>
      </div>
      )}
    </div>
  );
}
