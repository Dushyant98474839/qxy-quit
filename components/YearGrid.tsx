"use client";

import { DailyEntry } from "@/lib/types";

interface YearGridProps {
  entries: DailyEntry[];
}

const STATUS_STYLE: Record<DailyEntry["status"], string> = {
  clean: "bg-[#8CDDB3] border-[#6CC798]",
  "today-clean": "bg-[#7AD0A8] border-[#4DA87E] ring-2 ring-[#7AD0A8]/40",
  slip: "bg-[#FFD2A6] border-[#F2B57B]",
  heavy: "bg-[#D9A7B0] border-[#BD828D]",
  future: "bg-white/60 border-[#E8DCE0] border-dashed",
  before: "bg-[#ECE7E8] border-[#DDD5D7]",
};

function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function YearGrid({ entries }: YearGridProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-2">
        {entries.map((entry) => {
          const label =
            entry.status === "future"
              ? `${formatShortDate(entry.date)} · ahead`
              : entry.smoked > 0
                ? `${formatShortDate(entry.date)} · ${entry.smoked} smoked${entry.resisted > 0 ? `, ${entry.resisted} resisted` : ""}`
                : `${formatShortDate(entry.date)} · smoke-free${entry.resisted > 0 ? ` · ${entry.resisted} resisted` : ""}`;
          return (
            <div
              key={entry.date}
              title={label}
              className={`group relative flex aspect-square items-center justify-center rounded-xl border transition-transform hover:scale-110 ${STATUS_STYLE[entry.status]}`}
            >
              {entry.smoked > 0 ? (
                <span className="text-[10px] font-bold text-[#6E434E]">
                  {entry.smoked}
                </span>
              ) : entry.status === "today-clean" ? (
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-semibold text-[#8C7E83]">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#8CDDB3]" />
            clean
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#FFD2A6]" />
            slip
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#D9A7B0]" />
            heavy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm border border-dashed border-[#D8C9CE] bg-white/60" />
            ahead
          </span>
        </div>
        <span>35-day view</span>
      </div>
    </div>
  );
}
