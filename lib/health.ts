import {
  BadgeItem,
  BioSnapshot,
  ComputedHealth,
  CurrencyCode,
  DailyEntry,
  DailyQuest,
  LungStage,
  Milestone,
  MoodId,
  ProjectionPoint,
  QuitEvent,
  QuitStatusData,
  RecoveryPillar,
  RetentionSummary,
  TriggerStat,
} from "./types";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
};

export const LUNG_STAGES: LungStage[] = [
  {
    id: "sos",
    label: "Smoky & Irritated",
    shortLabel: "Irritated",
    tagline: "Carbon monoxide & airway irritation are high — slow breaths ease tension fast.",
    min: 0,
    max: 29,
    lungMain: "#AEA6AB",
    lungLight: "#CBC4C8",
    lungDark: "#857C82",
    lungOutline: "#5D5258",
    cheek: "#D4B5BE",
    bgFrom: "#F3EFF1",
    bgTo: "#EAE7EC",
    glowA: "rgba(155, 144, 155, 0.24)",
    glowB: "rgba(182, 175, 188, 0.20)",
    barFrom: "#A89CA4",
    barTo: "#847880",
    accent: "#70626B",
    accentSoft: "#EFEAEE",
  },
  {
    id: "dusty",
    label: "Early Repair",
    shortLabel: "Repairing",
    tagline: "Carbon monoxide is clearing and your airway lining is beginning to calm.",
    min: 30,
    max: 52,
    lungMain: "#E0AFB8",
    lungLight: "#F2CFD6",
    lungDark: "#C18792",
    lungOutline: "#6C4A54",
    cheek: "#F0A6B6",
    bgFrom: "#FAF4F3",
    bgTo: "#F2ECE9",
    glowA: "rgba(232, 176, 188, 0.28)",
    glowB: "rgba(220, 204, 194, 0.22)",
    barFrom: "#D89DAA",
    barTo: "#BE7F8E",
    accent: "#9E5D6D",
    accentSoft: "#F8ECEF",
  },
  {
    id: "clearing",
    label: "Cilia Waking",
    shortLabel: "Clearing",
    tagline: "Bronchial tubes relax and microscopic cilia wake up to sweep airways clean.",
    min: 53,
    max: 70,
    lungMain: "#F2A7B6",
    lungLight: "#FCD3DB",
    lungDark: "#DB7F92",
    lungOutline: "#683E49",
    cheek: "#FF98AF",
    bgFrom: "#FFF8F5",
    bgTo: "#F6F5F1",
    glowA: "rgba(255, 188, 176, 0.30)",
    glowB: "rgba(186, 232, 212, 0.26)",
    barFrom: "#F08DA4",
    barTo: "#F4B082",
    accent: "#C65A76",
    accentSoft: "#FCEEF2",
  },
  {
    id: "rosy",
    label: "Rosy Recovery",
    shortLabel: "Rosy",
    tagline: "Circulation is noticeably smoother and oxygen delivery climbs effortlessly.",
    min: 71,
    max: 86,
    lungMain: "#FF98AE",
    lungLight: "#FFC9D5",
    lungDark: "#E6718E",
    lungOutline: "#623844",
    cheek: "#FF7D9A",
    bgFrom: "#FFF7FA",
    bgTo: "#F1FAF5",
    glowA: "rgba(255, 172, 198, 0.32)",
    glowB: "rgba(146, 224, 188, 0.28)",
    barFrom: "#F682A0",
    barTo: "#5CC49A",
    accent: "#C94A6D",
    accentSoft: "#FDECF1",
  },
  {
    id: "bloom",
    label: "Restored Flow",
    shortLabel: "Thriving",
    tagline: "Cilia sweeping clear & lung function aging back at a healthy non-smoker pace.",
    min: 87,
    max: 100,
    lungMain: "#FF89A7",
    lungLight: "#FFD2DE",
    lungDark: "#E86083",
    lungOutline: "#5B313F",
    cheek: "#FF6B90",
    bgFrom: "#FFF5F9",
    bgTo: "#FFFAF0",
    glowA: "rgba(255, 162, 194, 0.36)",
    glowB: "rgba(255, 220, 140, 0.28)",
    barFrom: "#F47297",
    barTo: "#F5B841",
    accent: "#C43E67",
    accentSoft: "#FFEBF2",
  },
];

// Grounded in CDC, WHO & American Cancer Society (ACS) smoking cessation timelines
const MILESTONE_DEFS: Omit<Milestone, "unlocked" | "progress">[] = [
  {
    id: "m-20m",
    label: "Calm Beat",
    shortTime: "20m",
    hours: 20 / 60,
    detail: "Heart rate and blood pressure begin to ease back toward normal.",
    source: "ACS / WHO",
    accessory: "none",
  },
  {
    id: "m-12h",
    label: "CO Normal",
    shortTime: "12h",
    hours: 12,
    detail: "Blood carbon monoxide drops to normal; oxygen delivery rises sharply.",
    source: "CDC / WHO",
    accessory: "sprout",
  },
  {
    id: "m-48h",
    label: "Bright Senses",
    shortTime: "48h",
    hours: 48,
    detail: "Damaged nerve endings begin repairing; taste & smell sharpen.",
    source: "WHO",
    accessory: "none",
  },
  {
    id: "m-72h",
    label: "Open Airways",
    shortTime: "72h",
    hours: 72,
    detail: "Nicotine leaves your system; bronchial tubes relax for fuller breaths.",
    source: "WHO",
    accessory: "bandaid_off",
  },
  {
    id: "m-7d",
    label: "First Full Week",
    shortTime: "7d",
    hours: 24 * 7,
    detail: "Peak physical withdrawal eases; sleep depth and morning breath improve.",
    source: "CDC",
    accessory: "none",
  },
  {
    id: "m-14d",
    label: "Better Flow",
    shortTime: "14d",
    hours: 24 * 14,
    detail: "Circulation improves and lung function begins climbing (2–12 wks).",
    source: "CDC / ACS",
    accessory: "scarf",
  },
  {
    id: "m-30d",
    label: "Cilia Waking",
    shortTime: "30d",
    hours: 24 * 30,
    detail: "Coughing & shortness of breath ease as tiny airway cilia regrow.",
    source: "CDC / ACS",
    accessory: "daisy",
  },
  {
    id: "m-90d",
    label: "Clearer Breath",
    shortTime: "90d",
    hours: 24 * 90,
    detail: "Airway inflammation falls; walking, stairs & cardio feel noticeably lighter.",
    source: "CDC",
    accessory: "butterfly",
  },
  {
    id: "m-270d",
    label: "Cilia Restored",
    shortTime: "9m",
    hours: 24 * 270,
    detail: "Cilia largely resume normal mucus clearing, lowering infection risk.",
    source: "ACS",
    accessory: "halo",
  },
  {
    id: "m-365d",
    label: "Heart Halfway",
    shortTime: "1y",
    hours: 24 * 365,
    detail: "Excess risk of coronary heart disease drops to half a smoker's.",
    source: "ACS / WHO",
    accessory: "crown",
  },
  {
    id: "m-5y",
    label: "Vessels Healing",
    shortTime: "5y",
    hours: 24 * 365 * 5,
    detail: "Mouth, throat & bladder cancer risk halved; stroke risk keeps falling.",
    source: "ACS",
    accessory: "none",
  },
  {
    id: "m-10y",
    label: "Lung Risk Halved",
    shortTime: "10y",
    hours: 24 * 365 * 10,
    detail: "Risk of dying from lung cancer is about half that of a smoker.",
    source: "ACS / CDC",
    accessory: "none",
  },
];

/**
 * Standard clinical exposure metric:
 * pack-years = (cigarettes per day / 20) * years smoked
 */
export function computePackYears(
  yearsSmoked: number,
  baselineCigsPerDay: number
): number {
  const safeYears = Math.max(0, yearsSmoked);
  const safeCigs = Math.max(0, baselineCigsPerDay);
  return Math.round((safeCigs / 20) * safeYears * 10) / 10;
}

/**
 * Starting lung recovery index grounded in pack-years:
 * - 8/day for 3 yrs = 1.2 pack-yrs -> ~51%
 * - 10/day for 3 yrs = 1.5 pack-yrs -> ~47%
 * - 20/day for 3 yrs = 3.0 pack-yrs -> ~26%
 */
export function getStartingScore(
  yearsSmoked: number,
  baselineCigsPerDay: number = 8
): number {
  const packYears = computePackYears(yearsSmoked, baselineCigsPerDay);
  const raw = 78 - packYears * 14 - Math.min(Math.max(0, yearsSmoked), 10) * 3.5;
  return Math.max(20, Math.min(78, Math.round(raw)));
}

export function getStageForScore(score: number): LungStage {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  for (const stage of LUNG_STAGES) {
    if (clamped >= stage.min && clamped <= stage.max) return stage;
  }
  return LUNG_STAGES[LUNG_STAGES.length - 1];
}

export function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function computeBioSnapshot(
  streakHours: number,
  lastSmokeHoursAgo: number | null
): BioSnapshot {
  const coRefHours = lastSmokeHoursAgo !== null ? lastSmokeHoursAgo : streakHours;
  const coFractionCleared = 1 - Math.exp(-coRefHours / 4.5);
  const coPercentCleared = Math.max(0, Math.min(100, Math.round(coFractionCleared * 100)));
  const coLabel =
    coRefHours >= 12
      ? "normal"
      : coRefHours < 1
        ? "elevated"
        : `${Math.max(1, Math.ceil(12 - coRefHours))}h left`;

  const nicClearedFrac = 1 - Math.pow(0.5, coRefHours / 2);
  const nicRemainingBy72 = Math.min(100, Math.round((coRefHours / 72) * 100));
  const nicotineClearedPercent =
    coRefHours >= 72
      ? 100
      : Math.max(Math.round(nicClearedFrac * 70), nicRemainingBy72);
  const nicotineLabel =
    coRefHours >= 72 ? "cleared" : coRefHours >= 24 ? "trace only" : "half-life ~2h";

  let ciliaStage: BioSnapshot["ciliaStage"] = "stunned";
  let ciliaLabel = "paused";
  if (streakHours >= 24 * 270) {
    ciliaStage = "restored";
    ciliaLabel = "restored";
  } else if (streakHours >= 24 * 30) {
    ciliaStage = "regrowing";
    ciliaLabel = "regrowing";
  } else if (streakHours >= 24) {
    ciliaStage = "waking";
    ciliaLabel = "waking up";
  }

  return {
    coPercentCleared,
    coLabel,
    nicotineClearedPercent,
    nicotineLabel,
    ciliaStage,
    ciliaLabel,
  };
}

function computeRetention(args: {
  data: QuitStatusData;
  nowMs: number;
  smokeEvents: QuitEvent[];
  cheerEvents: QuitEvent[];
  breatheEvents: QuitEvent[];
  checkinEvents: QuitEvent[];
  avoidedCigs: number;
  longestStreakMs: number;
  streakMs: number;
}): RetentionSummary {
  const {
    data,
    nowMs,
    smokeEvents,
    cheerEvents,
    breatheEvents,
    checkinEvents,
    avoidedCigs,
    longestStreakMs,
    streakMs,
  } = args;

  const todayKey = toLocalDateKey(new Date(nowMs));

  const breathesToday = breatheEvents.filter((e) => toLocalDateKey(e.timestamp) === todayKey).length;
  const cheersToday = cheerEvents.filter((e) => toLocalDateKey(e.timestamp) === todayKey).length;
  const todayCheckinEv = checkinEvents
    .filter((e) => toLocalDateKey(e.timestamp) === todayKey)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
  const checkedInToday = Boolean(todayCheckinEv);
  const todayMood = (todayCheckinEv?.mood ?? null) as MoodId | null;

  // Walk EVERY calendar day from quitStartDate through today to compute:
  // +1 per smoke-free day, -1 per relapse day (2 consecutive relapse days => -2, etc.)
  const smokeDaySet = new Set(smokeEvents.map((e) => toLocalDateKey(e.timestamp)));
  const startDay = new Date(data.profile.quitStartDate);
  startDay.setHours(12, 0, 0, 0);
  const todayNoon = new Date(nowMs);
  todayNoon.setHours(12, 0, 0, 0);

  let cleanDaysCount = 0;
  let relapseDaysCount = 0;
  let netCleanScore = 0;
  let runStreak = 0;
  let bestDayStreak = 0;

  if (Number.isFinite(startDay.getTime()) && startDay.getTime() <= todayNoon.getTime()) {
    const walk = new Date(startDay);
    for (let i = 0; i < 4000 && toLocalDateKey(walk) <= todayKey; i++) {
      const k = toLocalDateKey(walk);
      if (smokeDaySet.has(k)) {
        relapseDaysCount += 1;
        netCleanScore = Math.max(0, netCleanScore - 1);
        runStreak = 0;
      } else {
        cleanDaysCount += 1;
        netCleanScore += 1;
        runStreak += 1;
        if (runStreak > bestDayStreak) bestDayStreak = runStreak;
      }
      walk.setDate(walk.getDate() + 1);
    }
  }

  const currentStreakDays = Math.floor(streakMs / DAY_MS);
  const bestStreakDays = Math.max(bestDayStreak, Math.floor(longestStreakMs / DAY_MS));

  // Check-in / breathing ritual streak
  const activeDaySet = new Set(
    data.events
      .filter((e) => e.type === "checkin" || e.type === "breathe")
      .map((e) => toLocalDateKey(e.timestamp))
  );
  let checkInStreak = 0;
  const cursor = new Date(nowMs);
  cursor.setHours(12, 0, 0, 0);
  if (!activeDaySet.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  for (let i = 0; i < 400; i++) {
    const k = toLocalDateKey(cursor);
    if (activeDaySet.has(k)) {
      checkInStreak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  // Trigger pattern analysis from smoke notes
  const tagMap = new Map<string, number>();
  for (const ev of smokeEvents) {
    const raw = (ev.note || "").trim().toLowerCase();
    if (!raw) continue;
    const key = raw.split(/[,\s]+/)[0]?.slice(0, 18);
    if (!key) continue;
    tagMap.set(key, (tagMap.get(key) ?? 0) + (ev.count ?? 1));
  }
  const totalTagged = Array.from(tagMap.values()).reduce((a, b) => a + b, 0);
  const triggerStats: TriggerStat[] = Array.from(tagMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([tag, count]) => ({
      tag,
      count,
      percent: totalTagged > 0 ? Math.round((count / totalTagged) * 100) : 0,
    }));
  const topTrigger = triggerStats[0]?.tag ?? null;

  // Grounded Daily Ritual (only genuine, non-spam-able habits — no fake resists or XP)
  const dailyQuests: DailyQuest[] = [
    {
      id: "q-checkin",
      title: "Daily Check-in",
      detail: "Log your mood & craving intensity today",
      done: checkedInToday,
      progress: checkedInToday ? 1 : 0,
      target: 1,
      actionTab: "journal",
      actionKind: "checkin",
    },
    {
      id: "q-breathe",
      title: "60s Breath Reset",
      detail: "Guide Oxy through one calm breathing cycle",
      done: breathesToday >= 1,
      progress: Math.min(1, breathesToday),
      target: 1,
      actionTab: "recovery",
      actionKind: "breathe",
    },
  ];
  const questsDoneCount = dailyQuests.filter((q) => q.done).length;

  const cigsPerPack = Math.max(1, data.profile.cigsPerPack || 20);
  const packsAvoided = Math.round((avoidedCigs / cigsPerPack) * 10) / 10;
  const lifeMinutesRegained = Math.max(0, avoidedCigs * 11);

  const longestStreakHours = longestStreakMs / HOUR_MS;

  const badges: BadgeItem[] = [
    {
      id: "b-breathe",
      title: "Calm Breather",
      detail: "Complete 1 guided breath session",
      icon: "wind",
      unlocked: breatheEvents.length >= 1,
      progress: Math.min(1, breatheEvents.length / 1),
      accent: "#5A9FD4",
    },
    {
      id: "b-honest",
      title: "Honest Tracker",
      detail: "Log 3+ real moments (no guilt)",
      icon: "heart",
      unlocked: smokeEvents.length + checkinEvents.length + breatheEvents.length >= 3,
      progress: Math.min(1, (smokeEvents.length + checkinEvents.length + breatheEvents.length) / 3),
      accent: "#E06D8D",
    },
    {
      id: "b-streak-24h",
      title: "Full Sunrise",
      detail: "Reach 24 hours smoke-free",
      icon: "sun",
      unlocked: longestStreakHours >= 24,
      progress: Math.min(1, longestStreakHours / 24),
      accent: "#E5A13E",
    },
    {
      id: "b-streak-3d",
      title: "Nicotine Clear",
      detail: "3 full days smoke-free",
      icon: "shield",
      unlocked: longestStreakHours >= 24 * 3,
      progress: Math.min(1, longestStreakHours / (24 * 3)),
      accent: "#7D6ED6",
    },
    {
      id: "b-streak-7d",
      title: "First Week",
      detail: "7 full days smoke-free",
      icon: "sparkles",
      unlocked: longestStreakHours >= 24 * 7,
      progress: Math.min(1, longestStreakHours / (24 * 7)),
      accent: "#36A175",
    },
    {
      id: "b-circle",
      title: "Not Alone",
      detail: "Receive or share a friend cheer",
      icon: "users",
      unlocked: cheerEvents.length >= 1,
      progress: Math.min(1, cheerEvents.length / 1),
      accent: "#F07FA0",
    },
    {
      id: "b-ritual-7",
      title: "Steady Ritual",
      detail: "7-day check-in / breath streak",
      icon: "flame",
      unlocked: checkInStreak >= 7,
      progress: Math.min(1, checkInStreak / 7),
      accent: "#E07A5F",
    },
    {
      id: "b-streak-30d",
      title: "Rosy Month",
      detail: "30 full days smoke-free",
      icon: "award",
      unlocked: longestStreakHours >= 24 * 30,
      progress: Math.min(1, longestStreakHours / (24 * 30)),
      accent: "#D95D82",
    },
  ];

  return {
    netCleanScore,
    currentStreakDays,
    bestStreakDays,
    relapseDaysCount,
    checkInStreak,
    breathesTotal: breatheEvents.length,
    breathesToday,
    checkinsTotal: checkinEvents.length,
    checkedInToday,
    todayMood,
    cheersToday,
    dailyQuests,
    questsDoneCount,
    badges,
    triggerStats,
    topTrigger,
    packsAvoided,
    lifeMinutesRegained,
    cleanDaysCount,
  };
}

export function computeHealth(
  data: QuitStatusData,
  nowMs: number = Date.now()
): ComputedHealth {
  const startMs = new Date(data.profile.quitStartDate).getTime();
  const safeStartMs = Number.isFinite(startMs) ? startMs : nowMs;
  const elapsedMs = Math.max(0, nowMs - safeStartMs);
  const elapsedDays = elapsedMs / DAY_MS;

  const smokeEvents = data.events
    .filter((e) => e.type === "smoke")
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const resistEvents = data.events.filter((e) => e.type === "resist");
  const breatheEvents = data.events.filter((e) => e.type === "breathe");
  const checkinEvents = data.events.filter((e) => e.type === "checkin");
  const cheerEvents = data.events
    .filter((e) => e.type === "cheer")
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const packYears = computePackYears(
    data.profile.yearsSmoked,
    data.profile.baselineCigsPerDay
  );
  const startScore = getStartingScore(
    data.profile.yearsSmoked,
    data.profile.baselineCigsPerDay
  );

  // Multi-timescale physiological healing toward ~97% ceiling over 1 year
  const maxYearCeiling = Math.min(97, Math.max(startScore + 18, 97 - packYears * 1.4));
  const headroom = Math.max(0, maxYearCeiling - startScore);

  const coRecovery = 0.2 * headroom * (1 - Math.exp(-elapsedDays / 0.6));
  const airwayRecovery = 0.35 * headroom * (1 - Math.exp(-elapsedDays / 24));
  const ciliaRecovery = 0.45 * headroom * (1 - Math.exp(-elapsedDays / 110));
  const healingGain = elapsedDays <= 0 ? 0 : coRecovery + airwayRecovery + ciliaRecovery;

  let smokePenalty = 0;
  let cigsTotal2027 = 0;
  let cigsToday = 0;
  let cigsThisWeek = 0;
  const todayKey = toLocalDateKey(new Date(nowMs));
  const weekAgoMs = nowMs - 7 * DAY_MS;

  for (const ev of smokeEvents) {
    const count = Math.max(1, ev.count ?? 1);
    const evMs = new Date(ev.timestamp).getTime();
    if (evMs >= safeStartMs - DAY_MS) {
      cigsTotal2027 += count;
    }
    if (toLocalDateKey(new Date(evMs)) === todayKey) {
      cigsToday += count;
    }
    if (evMs >= weekAgoMs && evMs <= nowMs) {
      cigsThisWeek += count;
    }

    const ageHours = Math.max(0, (nowMs - evMs) / HOUR_MS);
    const ageDays = ageHours / 24;

    const acuteCoHit = 3.2 * Math.exp(-ageHours / 6.5);
    const ciliaIrritation = 2.6 * Math.exp(-ageDays / 3.5);
    const inflammatoryLoad = 1.4 * Math.exp(-ageDays / 21);

    smokePenalty += count * (acuteCoHit + ciliaIrritation + inflammatoryLoad);
  }

  // Honest medical rule: willpower wins earn XP, NOT fake physical lung recovery.
  const resistBoost = 0;

  const rawScore = startScore + healingGain - smokePenalty;
  const score = Math.max(5, Math.min(97, Math.round(rawScore)));
  const stage = getStageForScore(score);

  // Estimate impact of 1 cigarette right now for honest preview
  const slipImpactEstimate = Math.max(
    1,
    Math.round(rawScore - Math.max(5, rawScore - (3.2 + 2.6 + 1.4)))
  );

  // Streak calculation
  const lastSmokeEv = smokeEvents.length > 0 ? smokeEvents[smokeEvents.length - 1] : null;
  const lastSmokeAt = lastSmokeEv ? lastSmokeEv.timestamp : null;
  const lastSmokeMs = lastSmokeEv ? new Date(lastSmokeEv.timestamp).getTime() : null;

  const streakAnchorMs =
    lastSmokeMs !== null && lastSmokeMs >= safeStartMs ? lastSmokeMs : safeStartMs;
  const streakMs = Math.max(0, nowMs - streakAnchorMs);
  const streakHours = streakMs / HOUR_MS;
  const streakDays = streakHours / 24;
  const lastSmokeHoursAgo =
    lastSmokeMs !== null ? Math.max(0, (nowMs - lastSmokeMs) / HOUR_MS) : null;

  let longestStreakMs = streakMs;
  if (smokeEvents.length > 0) {
    let cursor = safeStartMs;
    for (const ev of smokeEvents) {
      const t = new Date(ev.timestamp).getTime();
      if (t < safeStartMs) continue;
      if (t - cursor > longestStreakMs) longestStreakMs = t - cursor;
      cursor = t;
    }
    if (nowMs - cursor > longestStreakMs) longestStreakMs = nowMs - cursor;
  }

  // Avoided cigarettes & total net money saved since quitStartDate
  // If user overshoots their baseline, moneySaved goes negative cleanly!
  const expectedCigs = Math.max(0, elapsedDays * data.profile.baselineCigsPerDay);
  const netAvoidedCigs = Math.round(expectedCigs - cigsTotal2027);
  const avoidedCigs = Math.max(0, netAvoidedCigs);
  const pricePerCig =
    data.profile.cigsPerPack > 0 ? data.profile.pricePerPack / data.profile.cigsPerPack : 0;
  const moneySaved = Math.round(netAvoidedCigs * pricePerCig);

  const milestones: Milestone[] = MILESTONE_DEFS.map((m) => ({
    ...m,
    unlocked: streakHours >= m.hours,
    progress: Math.max(0, Math.min(1, streakHours / m.hours)),
  }));
  const nextMilestone = milestones.find((m) => !m.unlocked) ?? null;
  const unlockedAccessories = milestones
    .filter((m) => m.unlocked && m.accessory !== "none")
    .map((m) => m.accessory);

  const bio = computeBioSnapshot(streakHours, lastSmokeHoursAgo);

  // 4 Transparent Recovery Pillars so the Recovery Index feels meaningful & crystal clear
  const airwayPct = Math.max(
    5,
    Math.min(100, Math.round((1 - Math.exp(-streakDays / 18)) * 90 + (cigsToday === 0 ? 10 : 0)))
  );
  const ciliaPct = Math.max(
    5,
    Math.min(100, Math.round((1 - Math.exp(-streakDays / 95)) * 100))
  );

  const pillars: RecoveryPillar[] = [
    {
      id: "co",
      label: "Blood Oxygen & CO",
      shortLabel: "Oxygen",
      score: bio.coPercentCleared,
      weight: 20,
      status: bio.coPercentCleared >= 95 ? "Normal" : bio.coLabel,
      timeframe: "~12h",
      detail: "Carbon monoxide clears fast after your last cigarette, freeing hemoglobin to carry oxygen.",
      color: "#39A97E",
    },
    {
      id: "nicotine",
      label: "Nicotine Clearance",
      shortLabel: "Nicotine",
      score: bio.nicotineClearedPercent,
      weight: 15,
      status: bio.nicotineLabel,
      timeframe: "~72h",
      detail: "Physical nicotine halves every ~2 hours and essentially leaves your system within 3 days.",
      color: "#5C9CE6",
    },
    {
      id: "airways",
      label: "Airway Relaxation",
      shortLabel: "Airways",
      score: airwayPct,
      weight: 30,
      status: streakDays >= 14 ? "Opening well" : streakDays >= 3 ? "Relaxing" : "Calming",
      timeframe: "2–12 wks",
      detail: "Bronchial tubes relax and acute mucosal irritation fades, making each inhale feel easier.",
      color: "#E882A0",
    },
    {
      id: "cilia",
      label: "Cilia & Lung Resilience",
      shortLabel: "Cilia",
      score: ciliaPct,
      weight: 35,
      status: bio.ciliaLabel,
      timeframe: "1–9 mos",
      detail: "Microscopic airway sweepers regrow to clear mucus and lower infection risk over months.",
      color: "#9A7CE0",
    },
  ];

  // Forward recovery curve projection (if smoke-free from right now!)
  const projectScore = (addDays: number): number => {
    const futureDays = elapsedDays + addDays;
    const fHeal =
      0.2 * headroom * (1 - Math.exp(-futureDays / 0.6)) +
      0.35 * headroom * (1 - Math.exp(-futureDays / 24)) +
      0.45 * headroom * (1 - Math.exp(-futureDays / 110));
    let fPen = 0;
    for (const ev of smokeEvents) {
      const count = Math.max(1, ev.count ?? 1);
      const evMs = new Date(ev.timestamp).getTime();
      const ageHours = Math.max(0, (nowMs + addDays * DAY_MS - evMs) / HOUR_MS);
      const ageDays = ageHours / 24;
      fPen +=
        count *
        (3.2 * Math.exp(-ageHours / 6.5) +
          2.6 * Math.exp(-ageDays / 3.5) +
          1.4 * Math.exp(-ageDays / 21));
    }
    return Math.max(5, Math.min(97, Math.round(startScore + fHeal - fPen)));
  };

  const projections: ProjectionPoint[] = [
    { day: 0, label: "Now", score, current: true },
    { day: 1, label: "24h", score: projectScore(1) },
    { day: 3, label: "3d", score: projectScore(3) },
    { day: 7, label: "1w", score: projectScore(7) },
    { day: 30, label: "1m", score: projectScore(30) },
    { day: 90, label: "3m", score: projectScore(90) },
    { day: 180, label: "6m", score: projectScore(180) },
    { day: 365, label: "1y", score: projectScore(365) },
  ];

  // Acute mood
  const lastCheer = cheerEvents[0] ?? null;
  let lastResistMs = 0;
  for (const ev of resistEvents) {
    const t = new Date(ev.timestamp).getTime();
    if (t > lastResistMs) lastResistMs = t;
  }
  let lastBreatheMs = 0;
  for (const ev of breatheEvents) {
    const t = new Date(ev.timestamp).getTime();
    if (t > lastBreatheMs) lastBreatheMs = t;
  }

  const msSinceSmoke = lastSmokeMs !== null ? nowMs - lastSmokeMs : Infinity;
  const msSinceResist = lastResistMs > 0 ? nowMs - lastResistMs : Infinity;
  const msSinceBreathe = lastBreatheMs > 0 ? nowMs - lastBreatheMs : Infinity;
  const msSinceCheer = lastCheer
    ? nowMs - new Date(lastCheer.timestamp).getTime()
    : Infinity;

  let acuteMood: ComputedHealth["acuteMood"] = "calm";
  if (msSinceSmoke < 2 * HOUR_MS) {
    acuteMood = "coughing";
  } else if (msSinceResist < 1 * HOUR_MS || msSinceBreathe < 30 * 60_000) {
    acuteMood = "proud";
  } else if (msSinceCheer < 6 * HOUR_MS) {
    acuteMood = "cheered";
  }

  const moodMessage = pickMoodMessage({
    acuteMood,
    stage,
    cigsToday,
    streakHours,
    packYears,
    lastCheer,
    bio,
  });

  const retention = computeRetention({
    data,
    nowMs,
    smokeEvents,
    cheerEvents,
    breatheEvents,
    checkinEvents,
    avoidedCigs,
    longestStreakMs,
    streakMs,
  });

  return {
    score,
    startScore,
    packYears,
    healingGain: Math.round(healingGain * 10) / 10,
    smokePenalty: Math.round(smokePenalty * 10) / 10,
    resistBoost,
    maxYearCeiling: Math.round(maxYearCeiling),
    stage,
    bio,
    pillars,
    projections,
    acuteMood,
    moodMessage,
    streakMs,
    longestStreakMs,
    totalCleanMs: elapsedMs,
    cigsToday,
    cigsThisWeek,
    cigsTotal2027,
    resistsTotal: resistEvents.length,
    cheersTotal: cheerEvents.length,
    avoidedCigs,
    moneySaved,
    lastSmokeAt,
    lastResistAt: lastResistMs > 0 ? new Date(lastResistMs).toISOString() : null,
    lastCheer,
    milestones,
    nextMilestone,
    unlockedAccessories,
    daysActive: Math.max(1, Math.floor(elapsedDays) + 1),
    slipImpactEstimate,
    retention,
  };
}

function pickMoodMessage(args: {
  acuteMood: ComputedHealth["acuteMood"];
  stage: LungStage;
  cigsToday: number;
  streakHours: number;
  packYears: number;
  lastCheer: QuitEvent | null;
  bio: BioSnapshot;
}): string {
  const { acuteMood, stage, cigsToday, streakHours, packYears, lastCheer, bio } = args;

  if (acuteMood === "coughing") {
    if (cigsToday >= 3) return "CO is high & cilia paused — water and a slow breath help";
    return "Cilia stunned for a bit — blood CO clears in ~12h smoke-free";
  }
  if (acuteMood === "proud") {
    return "So proud of you. That urge passed and you kept going!";
  }
  if (acuteMood === "cheered" && lastCheer) {
    const who = lastCheer.from ? lastCheer.from : "A friend";
    return `${who} sent you a cheer — you're not doing this alone`;
  }
  if (cigsToday >= 4) return "Heavy day logged honestly — tomorrow resets CO fast";
  if (streakHours < 1) {
    return `${packYears} pack-yrs behind us — heart rate eases in 20m`;
  }
  if (streakHours >= 12 && streakHours < 48) {
    return "Blood CO is back to normal — fresh oxygen flowing smoothly";
  }
  if (streakHours >= 48 && streakHours < 72) {
    return "Taste & smell nerves are waking back up today";
  }
  if (streakHours >= 72 && streakHours < 24 * 7) {
    return "Nicotine cleared! Bronchial tubes are relaxing wider";
  }
  if (streakHours >= 24 * 14 && streakHours < 24 * 35) {
    return "Cilia are sweeping again — gentle cleansing coughs are normal";
  }
  if (bio.coPercentCleared < 95) {
    return `CO clearing (${bio.coPercentCleared}%) — oxygen returning smoothly`;
  }
  if (stage.id === "sos") return "Holding steady with you — try a 60s breath reset";
  if (stage.id === "dusty") return "Early repair underway — every calm breath counts";
  if (stage.id === "clearing") return "Tiny cilia are waking up & clearing your airways";
  if (stage.id === "rosy") return "Smoother circulation & lighter stairs ahead";
  return "Cilia restored — breathing free at a healthy pace";
}

function summarizeEventsByDay(events: QuitEvent[]) {
  const counts = new Map<
    string,
    { smoked: number; resisted: number; cheers: number; breathes: number; checkins: number; mood: MoodId | null }
  >();

  for (const ev of events) {
    const key = toLocalDateKey(ev.timestamp);
    const cur = counts.get(key) ?? {
      smoked: 0,
      resisted: 0,
      cheers: 0,
      breathes: 0,
      checkins: 0,
      mood: null,
    };
    if (ev.type === "smoke") cur.smoked += Math.max(1, ev.count ?? 1);
    if (ev.type === "resist") cur.resisted += 1;
    if (ev.type === "cheer") cur.cheers += 1;
    if (ev.type === "breathe") cur.breathes += 1;
    if (ev.type === "checkin") {
      cur.checkins += 1;
      if (ev.mood) cur.mood = ev.mood;
    }
    counts.set(key, cur);
  }
  return counts;
}

export function buildDailyHistory(
  data: QuitStatusData,
  days: number = 35,
  nowMs: number = Date.now()
): DailyEntry[] {
  const counts = summarizeEventsByDay(data.events);
  const startKey = toLocalDateKey(data.profile.quitStartDate);
  const today = new Date(nowMs);
  today.setHours(12, 0, 0, 0);
  const todayKey = toLocalDateKey(today);

  const entries: DailyEntry[] = [];
  const startDate = new Date(data.profile.quitStartDate);
  startDate.setHours(12, 0, 0, 0);

  const daysSinceStart = Math.floor((today.getTime() - startDate.getTime()) / DAY_MS);
  const firstDay = new Date(today);
  if (daysSinceStart < days - 7 && daysSinceStart >= 0) {
    firstDay.setTime(startDate.getTime());
  } else {
    firstDay.setDate(today.getDate() - (days - 1));
  }

  for (let i = 0; i < days; i++) {
    const d = new Date(firstDay);
    d.setDate(firstDay.getDate() + i);
    const key = toLocalDateKey(d);
    const rec = counts.get(key) ?? {
      smoked: 0,
      resisted: 0,
      cheers: 0,
      breathes: 0,
      checkins: 0,
      mood: null,
    };

    let status: DailyEntry["status"];
    if (key < startKey) status = "before";
    else if (key > todayKey) status = "future";
    else if (rec.smoked >= 3) status = "heavy";
    else if (rec.smoked > 0) status = "slip";
    else if (key === todayKey) status = "today-clean";
    else status = "clean";

    entries.push({
      date: key,
      smoked: rec.smoked,
      resisted: rec.resisted,
      cheers: rec.cheers,
      breathes: rec.breathes,
      checkins: rec.checkins,
      mood: rec.mood,
      status,
    });
  }

  return entries;
}

export function buildMonthGrid(
  events: QuitEvent[],
  quitStartDate: string,
  year: number,
  monthIndex: number, // 0-11
  nowMs: number = Date.now()
): {
  leadingBlanks: number;
  days: DailyEntry[];
  monthStats: {
    cleanDays: number;
    trackedDays: number;
    cleanRate: number;
    smokedTotal: number;
    resistedTotal: number;
    breathesTotal: number;
    cheersTotal: number;
  };
} {
  const counts = summarizeEventsByDay(events);
  const startKey = toLocalDateKey(quitStartDate);
  const todayKey = toLocalDateKey(new Date(nowMs));
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate();
  const leadingBlanks = firstOfMonth.getDay(); // 0=Sun

  const days: DailyEntry[] = [];
  let cleanDays = 0;
  let trackedDays = 0;
  let smokedTotal = 0;
  let resistedTotal = 0;
  let breathesTotal = 0;
  let cheersTotal = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIndex, day, 12, 0, 0);
    const key = toLocalDateKey(d);
    const rec = counts.get(key) ?? {
      smoked: 0,
      resisted: 0,
      cheers: 0,
      breathes: 0,
      checkins: 0,
      mood: null,
    };

    let status: DailyEntry["status"];
    if (key < startKey) status = "before";
    else if (key > todayKey) status = "future";
    else if (rec.smoked >= 3) status = "heavy";
    else if (rec.smoked > 0) status = "slip";
    else if (key === todayKey) status = "today-clean";
    else status = "clean";

    if (status !== "before" && status !== "future") {
      trackedDays++;
      if (status === "clean" || status === "today-clean") cleanDays++;
    }
    smokedTotal += rec.smoked;
    resistedTotal += rec.resisted;
    breathesTotal += rec.breathes;
    cheersTotal += rec.cheers;

    days.push({
      date: key,
      smoked: rec.smoked,
      resisted: rec.resisted,
      cheers: rec.cheers,
      breathes: rec.breathes,
      checkins: rec.checkins,
      mood: rec.mood,
      status,
    });
  }

  return {
    leadingBlanks,
    days,
    monthStats: {
      cleanDays,
      trackedDays,
      cleanRate: trackedDays > 0 ? Math.round((cleanDays / trackedDays) * 100) : 100,
      smokedTotal,
      resistedTotal,
      breathesTotal,
      cheersTotal,
    },
  };
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const sym = CURRENCY_SYMBOL[currency] ?? "₹";
  const sign = amount < 0 ? "−" : "";
  return `${sign}${sym}${Math.abs(amount).toLocaleString("en-IN")}`;
}
