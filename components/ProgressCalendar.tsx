"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Trash2,
  Wind,
} from "lucide-react";
import { buildMonthGrid, toLocalDateKey } from "@/lib/health";
import { playSoftChime } from "@/lib/sound";
import { DailyEntry, MoodId, QuitEvent } from "@/lib/types";

interface ProgressCalendarProps {
  events: QuitEvent[];
  quitStartDate: string;
  isOwner: boolean;
  soundEnabled?: boolean;
  onDeleteEvent?: (id: string) => void;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const MOOD_EMOJI: Record<MoodId, string> = {
  steady: "😌",
  hopeful: "🌱",
  stressed: "😮‍💨",
  proud: "✨",
  tired: "🌙",
};

const CELL_STYLE: Record<DailyEntry["status"], string> = {
  clean:
    "bg-gradient-to-br from-[#DDF5E8] to-[#C6EED8] text-[#1D6B4A] border-[#A7DFC1]",
  "today-clean":
    "bg-gradient-to-br from-[#37A97C] to-[#57C599] text-white border-[#2E956C] shadow-[0_6px_16px_-6px_rgba(47,158,114,0.55)]",
  slip: "bg-gradient-to-br from-[#FFE9D4] to-[#FFD8B3] text-[#8E5322] border-[#F3C092]",
  heavy:
    "bg-gradient-to-br from-[#EFE1E5] to-[#E2C8D0] text-[#6E3E4D] border-[#CFAAB6]",
  future: "bg-white/45 text-[#B4A3A9] border-[#EFE5E8] border-dashed",
  before: "bg-[#F3EEEF]/60 text-[#BCB0B4] border-transparent",
};

function formatPrettyDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function ProgressCalendar({
  events,
  quitStartDate,
  isOwner,
  soundEnabled = true,
  onDeleteEvent,
}: ProgressCalendarProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = toLocalDateKey(today);

  const [viewMode, setViewMode] = useState<"month" | "year">("month");
  const [year, setYear] = useState(today.getFullYear());
  const [monthIdx, setMonthIdx] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState<string>(todayKey);

  const { leadingBlanks, days, monthStats } = useMemo(
    () => buildMonthGrid(events, quitStartDate, year, monthIdx, today.getTime()),
    [events, quitStartDate, year, monthIdx, today]
  );

  const monthLabel = useMemo(
    () =>
      new Date(year, monthIdx, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    [year, monthIdx]
  );

  // Events for the selected day
  const selectedEvents = useMemo(
    () =>
      events
        .filter((e) => toLocalDateKey(e.timestamp) === selectedKey)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    [events, selectedKey]
  );

  const selectedDayEntry = useMemo(() => {
    const found = days.find((d) => d.date === selectedKey);
    if (found) return found;
    return {
      date: selectedKey,
      smoked: selectedEvents.filter((e) => e.type === "smoke").reduce((s, e) => s + (e.count ?? 1), 0),
      resisted: selectedEvents.filter((e) => e.type === "resist").length,
      cheers: selectedEvents.filter((e) => e.type === "cheer").length,
      breathes: selectedEvents.filter((e) => e.type === "breathe").length,
      checkins: selectedEvents.filter((e) => e.type === "checkin").length,
      mood: selectedEvents.find((e) => e.mood)?.mood ?? null,
      status: selectedKey > todayKey ? "future" : selectedKey < toLocalDateKey(quitStartDate) ? "before" : "clean",
    } as DailyEntry;
  }, [days, selectedKey, selectedEvents, todayKey, quitStartDate]);

  // Year mosaic helper (12 compact month summaries)
  const yearMonths = useMemo(() => {
    return Array.from({ length: 12 }, (_, m) => {
      const grid = buildMonthGrid(events, quitStartDate, year, m, today.getTime());
      return {
        m,
        name: new Date(year, m, 1).toLocaleDateString("en-US", { month: "short" }),
        days: grid.days,
        cleanRate: grid.monthStats.cleanRate,
        tracked: grid.monthStats.trackedDays,
      };
    });
  }, [events, quitStartDate, year, today]);

  function prevMonth() {
    playSoftChime("tap", soundEnabled);
    if (monthIdx === 0) {
      setMonthIdx(11);
      setYear((y) => y - 1);
    } else {
      setMonthIdx((m) => m - 1);
    }
  }

  function nextMonth() {
    playSoftChime("tap", soundEnabled);
    if (monthIdx === 11) {
      setMonthIdx(0);
      setYear((y) => y + 1);
    } else {
      setMonthIdx((m) => m + 1);
    }
  }

  function goToday() {
    playSoftChime("pop", soundEnabled);
    setYear(today.getFullYear());
    setMonthIdx(today.getMonth());
    setSelectedKey(todayKey);
  }

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Main Calendar Card */}
      <div className="glass-card rounded-[32px] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#EBF7F1] text-[#2E986D]">
              <CalendarDays className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold leading-tight text-[#2C2327]">
                {viewMode === "month" ? monthLabel : `${year} Journey`}
              </h2>
              <p className="text-[11px] font-medium text-[#827278]">
                Every green square is a promise kept
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex rounded-full bg-[#F3ECEA] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  playSoftChime("nav", soundEnabled);
                  setViewMode("month");
                }}
                className={`rounded-full px-3 py-1 transition ${
                  viewMode === "month"
                    ? "bg-white text-[#2C2327] shadow-xs"
                    : "text-[#807076]"
                }`}
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoftChime("nav", soundEnabled);
                  setViewMode("year");
                }}
                className={`rounded-full px-3 py-1 transition ${
                  viewMode === "year"
                    ? "bg-white text-[#2C2327] shadow-xs"
                    : "text-[#807076]"
                }`}
              >
                Year
              </button>
            </div>
          </div>
        </div>

        {/* Monthly Stats Strip */}
        {viewMode === "month" && (
          <div className="mb-4 grid grid-cols-4 gap-2">
            <div className="rounded-2xl bg-[#F0FAF4] px-2.5 py-2 text-center">
              <p className="font-display text-base font-bold text-[#24825A] tabular-nums">
                {monthStats.trackedDays > 0 ? `${monthStats.cleanRate}%` : "—"}
              </p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#5B9A7E]">
                Clean rate
              </p>
            </div>
            <div className="rounded-2xl bg-[#F7F1F3] px-2.5 py-2 text-center">
              <p className="font-display text-base font-bold text-[#2C2327] tabular-nums">
                {monthStats.cleanDays}
              </p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#8C7B81]">
                Clean days
              </p>
            </div>
            <div className="rounded-2xl bg-[#F0F7FD] px-2.5 py-2 text-center">
              <p className="font-display text-base font-bold text-[#3A78B5] tabular-nums">
                {monthStats.breathesTotal}
              </p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#6D93B8]">
                Breaths
              </p>
            </div>
            <div className="rounded-2xl bg-[#FDF2F5] px-2.5 py-2 text-center">
              <p className="font-display text-base font-bold text-[#B85470] tabular-nums">
                {monthStats.smokedTotal}
              </p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#B68090]">
                Smoked
              </p>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => (viewMode === "month" ? prevMonth() : setYear((y) => y - 1))}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#ECE2E4] bg-white/80 text-[#68575D] transition hover:bg-white"
            aria-label="Previous"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={goToday}
            className="rounded-full bg-[#F5EEEC] px-3 py-1 text-[11px] font-bold text-[#5D4C52] transition hover:bg-[#EBE1DE]"
          >
            Jump to Today
          </button>

          <button
            type="button"
            onClick={() => (viewMode === "month" ? nextMonth() : setYear((y) => y + 1))}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#ECE2E4] bg-white/80 text-[#68575D] transition hover:bg-white"
            aria-label="Next"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {viewMode === "month" ? (
          <>
            <div className="mb-2 grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAYS.map((w, i) => (
                <span
                  key={`${w}-${i}`}
                  className="text-[10px] font-extrabold tracking-wider text-[#A08F95]"
                >
                  {w}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {Array.from({ length: leadingBlanks }).map((_, i) => (
                <div key={`blank-${i}`} className="aspect-square" />
              ))}

              {days.map((entry) => {
                const dayNum = Number(entry.date.split("-")[2]);
                const isSelected = entry.date === selectedKey;
                const isToday = entry.date === todayKey;

                return (
                  <button
                    key={entry.date}
                    type="button"
                    onClick={() => {
                      playSoftChime("tap", soundEnabled);
                      setSelectedKey(entry.date);
                    }}
                    className={`group relative flex aspect-square flex-col items-center justify-center rounded-2xl border transition-all hover:-translate-y-0.5 active:scale-95 ${
                      CELL_STYLE[entry.status]
                    } ${
                      isSelected
                        ? "ring-2 ring-[#2C2327] ring-offset-2 ring-offset-[#FAF6F4]"
                        : isToday
                          ? "ring-2 ring-[#37A97C]/40"
                          : ""
                    }`}
                  >
                    <span className="text-xs font-extrabold leading-none tabular-nums sm:text-[13px]">
                      {dayNum}
                    </span>

                    {/* Micro indicator row */}
                    <div className="mt-1 flex items-center justify-center gap-0.5">
                      {entry.smoked > 0 && (
                        <span className="rounded-full bg-[#6E3E4D]/15 px-1 text-[8px] font-extrabold leading-tight">
                          {entry.smoked}
                        </span>
                      )}
                      {entry.breathes > 0 && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            entry.status === "today-clean" ? "bg-[#C7F7E2]" : "bg-[#5C9CE6]"
                          }`}
                          title="Breathing session"
                        />
                      )}
                      {entry.cheers > 0 && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            entry.status === "today-clean" ? "bg-[#FFE0EA]" : "bg-[#F0789D]"
                          }`}
                          title="Friend cheer"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Clean Legend */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0E5E8] pt-3 text-[10px] font-bold text-[#8B7A80]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-md bg-[#C6EED8]" />
                  Clean
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-md bg-[#FFD8B3]" />
                  1–2 slip
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-md bg-[#E2C8D0]" />
                  3+ heavy
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#5C9CE6]" />
                  Breath
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F0789D]" />
                  Cheer
                </span>
              </div>
              <span className="text-[#A49399]">Tap any day</span>
            </div>
          </>
        ) : (
          /* 12-Month Mosaic Year View */
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {yearMonths.map((ym) => (
              <button
                key={ym.name}
                type="button"
                onClick={() => {
                  playSoftChime("nav", soundEnabled);
                  setMonthIdx(ym.m);
                  setViewMode("month");
                }}
                className="rounded-2xl border border-[#EFE5E8] bg-white/75 p-3 text-left transition hover:-translate-y-0.5 hover:bg-white hover:shadow-sm"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-[#2C2327]">
                    {ym.name}
                  </span>
                  <span className="text-[10px] font-bold text-[#379B71] tabular-nums">
                    {ym.tracked > 0 ? `${ym.cleanRate}%` : ""}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {ym.days.map((d) => {
                    const color =
                      d.status === "today-clean"
                        ? "bg-[#2FA476]"
                        : d.status === "clean"
                          ? "bg-[#9CE0BC]"
                          : d.status === "slip"
                            ? "bg-[#F8C696]"
                            : d.status === "heavy"
                              ? "bg-[#D5A7B5]"
                              : d.status === "future"
                                ? "bg-[#F4EFF0]"
                                : "bg-[#EAE4E6]";
                    return (
                      <span
                        key={d.date}
                        className={`aspect-square rounded-[3px] ${color}`}
                      />
                    );
                  })}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Day Detail Inspector */}
      <div className="glass-card rounded-[28px] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A898F]">
              Day snapshot
            </p>
            <h3 className="font-display text-base font-semibold text-[#2C2327]">
              {formatPrettyDate(selectedKey)}
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            {selectedDayEntry.mood && (
              <span className="rounded-full bg-[#F6EFF1] px-2.5 py-1 text-xs font-bold text-[#4D3D43]">
                {MOOD_EMOJI[selectedDayEntry.mood]} {selectedDayEntry.mood}
              </span>
            )}
            <span
              className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                selectedDayEntry.status === "clean" ||
                selectedDayEntry.status === "today-clean"
                  ? "bg-[#E6F7EE] text-[#227C56]"
                  : selectedDayEntry.status === "slip"
                    ? "bg-[#FFF1E3] text-[#9A5922]"
                    : selectedDayEntry.status === "heavy"
                      ? "bg-[#F4E3E8] text-[#7B4052]"
                      : "bg-[#F2ECEE] text-[#84747A]"
              }`}
            >
              {selectedDayEntry.status === "clean" || selectedDayEntry.status === "today-clean"
                ? "Smoke-free"
                : selectedDayEntry.status === "slip"
                  ? "Light slip"
                  : selectedDayEntry.status === "heavy"
                    ? "Heavy day"
                    : selectedDayEntry.status === "future"
                      ? "Ahead"
                      : "Before start"}
            </span>
          </div>
        </div>

        {/* Tiny mini counts */}
        <div className="mb-3 flex flex-wrap gap-2 text-[11px] font-bold text-[#6E5D63]">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F1F2] px-2.5 py-1">
            <Flame className="h-3 w-3 text-[#C26982]" />
            {selectedDayEntry.smoked} smoked
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF6FC] px-2.5 py-1 text-[#3D7BB5]">
            <Wind className="h-3 w-3" />
            {selectedDayEntry.breathes} breaths
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF0F5] px-2.5 py-1 text-[#C65B7D]">
            <Heart className="h-3 w-3" />
            {selectedDayEntry.cheers} cheers
          </span>
        </div>

        {selectedEvents.length === 0 ? (
          <p className="rounded-2xl bg-[#FBF7F8] py-5 text-center text-xs font-medium text-[#95848A]">
            {selectedDayEntry.status === "future"
              ? "This day is still ahead — your future lungs are cheering for it."
              : selectedDayEntry.status === "clean" || selectedDayEntry.status === "today-clean"
                ? "Quiet and smoke-free. Zero urges logged."
                : "No logs recorded on this day."}
          </p>
        ) : (
          <div className="space-y-1.5">
            {selectedEvents.map((ev) => {
              const t = new Date(ev.timestamp).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              });
              const label =
                ev.type === "smoke"
                  ? `Smoked ${ev.count ?? 1}`
                  : ev.type === "resist"
                    ? "Resisted a craving"
                    : ev.type === "breathe"
                      ? `Breathing reset (${ev.protocol ?? "calm"})`
                      : ev.type === "checkin"
                        ? `Check-in · ${ev.mood ?? "steady"}`
                        : `${ev.from ?? "A friend"} sent a cheer`;
              const emoji =
                ev.type === "smoke"
                  ? "💨"
                  : ev.type === "resist"
                    ? "✨"
                    : ev.type === "breathe"
                      ? "🌬️"
                      : ev.type === "checkin"
                        ? MOOD_EMOJI[ev.mood ?? "steady"]
                        : ev.emoji ?? "💗";

              return (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white/85 px-3.5 py-2.5 border border-[#F2E9EC]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#2C2327]">
                      <span className="mr-1.5">{emoji}</span>
                      {label}
                      {ev.note && (
                        <span className="ml-1.5 font-medium text-[#817076]">
                          · {ev.note}
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] font-medium text-[#A08F95]">{t}</p>
                  </div>
                  {isOwner && onDeleteEvent && (
                    <button
                      type="button"
                      onClick={() => onDeleteEvent(ev.id)}
                      className="rounded-full p-1.5 text-[#BCAAB0] transition hover:bg-[#FDECEF] hover:text-[#C85673]"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
