"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pause, Play, RotateCcw, Sparkles, Wind } from "lucide-react";
import { playSoftChime } from "@/lib/sound";
import { BreathProtocolId, ComputedHealth } from "@/lib/types";
import { LungMascot } from "./LungMascot";

interface BreathingStudioProps {
  health: ComputedHealth;
  soundEnabled: boolean;
  onComplete: (protocol: BreathProtocolId, durationSec: number) => Promise<void>;
  compact?: boolean;
}

const PROTOCOLS: Record<
  BreathProtocolId,
  {
    name: string;
    pattern: string;
    desc: string;
    steps: { phase: "inhale" | "hold" | "exhale"; label: string; sec: number }[];
    rounds: number;
  }
> = {
  calm: {
    name: "Calm Reset",
    pattern: "4 · 2 · 6",
    desc: "Fastest craving softener — lengthens exhale to settle your pulse.",
    steps: [
      { phase: "inhale", label: "Inhale softly", sec: 4 },
      { phase: "hold", label: "Hold gently", sec: 2 },
      { phase: "exhale", label: "Exhale long", sec: 6 },
    ],
    rounds: 4,
  },
  "4-7-8": {
    name: "Deep 4-7-8",
    pattern: "4 · 7 · 8",
    desc: "Parasympathetic reset ideal for evening urges and tension.",
    steps: [
      { phase: "inhale", label: "Breathe in", sec: 4 },
      { phase: "hold", label: "Rest full", sec: 7 },
      { phase: "exhale", label: "Let it go", sec: 8 },
    ],
    rounds: 3,
  },
  box: {
    name: "Box Focus",
    pattern: "4 · 4 · 4 · 4",
    desc: "Steady rhythmic cadence to interrupt habit loops at work.",
    steps: [
      { phase: "inhale", label: "Inhale", sec: 4 },
      { phase: "hold", label: "Hold full", sec: 4 },
      { phase: "exhale", label: "Exhale", sec: 4 },
      { phase: "hold", label: "Hold empty", sec: 4 },
    ],
    rounds: 3,
  },
};

export function BreathingStudio({
  health,
  soundEnabled,
  onComplete,
  compact = false,
}: BreathingStudioProps) {
  const [protocolId, setProtocolId] = useState<BreathProtocolId>("calm");
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [round, setRound] = useState(1);
  const [stepIdx, setStepIdx] = useState(0);
  const [secLeft, setSecLeft] = useState(PROTOCOLS.calm.steps[0].sec);
  const [saving, setSaving] = useState(false);
  const elapsedRef = useRef(0);

  const protocol = PROTOCOLS[protocolId];
  const currentStep = protocol.steps[stepIdx] ?? protocol.steps[0];
  const totalSec =
    protocol.steps.reduce((acc, s) => acc + s.sec, 0) * protocol.rounds;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      elapsedRef.current += 1;
      setSecLeft((cur) => {
        if (cur > 1) return cur - 1;
        // Advance step
        const nextStep = stepIdx + 1;
        if (nextStep < protocol.steps.length) {
          setStepIdx(nextStep);
          const next = protocol.steps[nextStep];
          if (next.phase === "inhale") playSoftChime("inhale", soundEnabled, next.sec);
          else if (next.phase === "hold") playSoftChime("hold", soundEnabled, next.sec);
          else if (next.phase === "exhale") playSoftChime("exhale", soundEnabled, next.sec);
          return next.sec;
        }
        // Advance round
        if (round < protocol.rounds) {
          setRound((r) => r + 1);
          setStepIdx(0);
          playSoftChime("inhale", soundEnabled, protocol.steps[0].sec);
          return protocol.steps[0].sec;
        }
        // Finished!
        setRunning(false);
        setDone(true);
        playSoftChime("quest", soundEnabled);
        return 0;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, stepIdx, round, protocol, soundEnabled]);

  useEffect(() => {
    if (done && !saving) {
      setSaving(true);
      void onComplete(protocolId, Math.max(12, elapsedRef.current || totalSec)).finally(
        () => setSaving(false)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  function selectProtocol(id: BreathProtocolId, silent = false) {
    if (!silent) playSoftChime("tap", soundEnabled);
    setProtocolId(id);
    setRunning(false);
    setDone(false);
    setRound(1);
    setStepIdx(0);
    setSecLeft(PROTOCOLS[id].steps[0].sec);
    elapsedRef.current = 0;
  }

  function toggleRun() {
    if (done) {
      selectProtocol(protocolId, true);
      setRunning(true);
      playSoftChime("inhale", soundEnabled, PROTOCOLS[protocolId].steps[0].sec);
      return;
    }
    if (!running) {
      playSoftChime(
        currentStep.phase === "exhale" ? "exhale" : currentStep.phase === "hold" ? "hold" : "inhale",
        soundEnabled,
        secLeft > 0 ? secLeft : currentStep.sec
      );
    } else {
      playSoftChime("tap", soundEnabled);
    }
    setRunning((v) => !v);
  }

  function reset() {
    playSoftChime("undo", soundEnabled);
    selectProtocol(protocolId, true);
  }

  const progress = Math.min(1, elapsedRef.current / Math.max(1, totalSec));

  return (
    <div className={`glass-card rounded-[30px] ${compact ? "p-4" : "p-5 sm:p-6"}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#E8F7F0] text-[#2F9E72]">
            <Wind className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold leading-tight text-[#2C2327]">
              Breathe with Oxy
            </h3>
            <p className="text-[11px] font-medium text-[#7F6F75]">
              {protocol.desc}
            </p>
          </div>
        </div>
      </div>

      {/* Protocol pills */}
      <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F4ECEA]/80 p-1">
        {(Object.keys(PROTOCOLS) as BreathProtocolId[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => selectProtocol(id)}
            className={`rounded-xl px-2 py-2 text-center transition ${
              protocolId === id
                ? "bg-white text-[#2C2327] shadow-xs"
                : "text-[#807076] hover:text-[#3B3135]"
            }`}
          >
            <span className="block text-[11px] font-bold leading-none">
              {PROTOCOLS[id].name}
            </span>
            <span className="mt-1 block text-[9px] font-semibold text-[#9C8B91] tabular-nums">
              {PROTOCOLS[id].pattern}
            </span>
          </button>
        ))}
      </div>

      {/* Synced Mascot & Phase Prompt */}
      <div className="relative flex flex-col items-center py-1">
        <LungMascot
          health={health}
          breathPhase={running ? currentStep.phase : null}
          breathDurationSec={currentStep.sec}
          burst={done ? "sparkle" : null}
          size="compact"
        />

        <div className="mt-1 text-center">
          {done ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F7F0] px-4 py-1.5 text-xs font-bold text-[#25805C]">
              <Check className="h-3.5 w-3.5" />
              Breath reset complete
            </div>
          ) : (
            <>
              <p className="font-display text-lg font-semibold text-[#2C2327]">
                {running ? currentStep.label : "Ready when you are"}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[#85757B] tabular-nums">
                {running
                  ? `${secLeft}s · Round ${round} of ${protocol.rounds}`
                  : `${protocol.rounds} rounds · ~${totalSec}s total`}
              </p>
            </>
          )}
        </div>

        {/* Thin progress track */}
        <div className="mt-3 h-1.5 w-full max-w-[240px] overflow-hidden rounded-full bg-[#EFE5E8]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#58C294] to-[#7ED6AE] transition-all duration-700 ease-linear"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        {/* Controls */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleRun}
            className="inline-flex items-center gap-2 rounded-full bg-[#2C2327] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#43353B] active:translate-y-0"
          >
            {done ? (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Breathe again
              </>
            ) : running ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-white" />
                Start session
              </>
            )}
          </button>

          {(running || elapsedRef.current > 0 || done) && (
            <button
              type="button"
              onClick={reset}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#EAE0E3] bg-white/85 text-[#7A6A70] transition hover:bg-white"
              aria-label="Reset breathing session"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
