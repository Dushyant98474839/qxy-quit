export type EventType = "smoke" | "resist" | "cheer" | "breathe" | "checkin";

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export type MoodId = "steady" | "hopeful" | "stressed" | "proud" | "tired";

export type BreathProtocolId = "calm" | "4-7-8" | "box";

export interface QuitEvent {
  id: string;
  type: EventType;
  timestamp: string;
  count?: number;
  note?: string;
  from?: string;
  fromUid?: string;
  emoji?: string;
  mood?: MoodId;
  cravingLevel?: number; // 1-5
  protocol?: BreathProtocolId;
  durationSec?: number;
}

export interface UserProfile {
  name: string;
  resolutionYear: number;
  quitStartDate: string;
  yearsSmoked: number;
  baselineCigsPerDay: number;
  pricePerPack: number;
  cigsPerPack: number;
  currency: CurrencyCode;
  friendNote: string;
  dailyGoal?: string;
}

export interface AuthConfig {
  ownerPinHash: string | null;
  friendsPasscodeHash: string | null;
  sessionSecret: string;
}

export type MissionCategory = "health" | "family" | "money" | "fitness" | "freedom";

export interface UserMission {
  id: string;
  title: string;
  category: MissionCategory;
  imageUrl?: string;
  done: boolean;
  createdAt: string;
  completedAt?: string;
  sharedStoryId?: string;
  sharedVisibility?: StoryVisibility;
}

export interface QuitStatusData {
  version: number;
  profile: UserProfile;
  auth: AuthConfig;
  events: QuitEvent[];
  missions?: UserMission[];
  updatedAt: string;
}

export type LungStageId = "sos" | "dusty" | "clearing" | "rosy" | "bloom";

export interface LungStage {
  id: LungStageId;
  label: string;
  shortLabel: string;
  tagline: string;
  min: number;
  max: number;
  lungMain: string;
  lungLight: string;
  lungDark: string;
  lungOutline: string;
  cheek: string;
  bgFrom: string;
  bgTo: string;
  glowA: string;
  glowB: string;
  barFrom: string;
  barTo: string;
  accent: string;
  accentSoft: string;
}

export interface Milestone {
  id: string;
  label: string;
  shortTime: string;
  hours: number;
  detail: string;
  source: string;
  accessory:
    | "none"
    | "sprout"
    | "bandaid_off"
    | "daisy"
    | "scarf"
    | "glow"
    | "butterfly"
    | "halo"
    | "crown";
  unlocked: boolean;
  progress: number;
}

export interface BioSnapshot {
  coPercentCleared: number;
  coLabel: string;
  nicotineClearedPercent: number;
  nicotineLabel: string;
  ciliaStage: "stunned" | "waking" | "regrowing" | "restored";
  ciliaLabel: string;
}

export interface RecoveryPillar {
  id: "co" | "nicotine" | "airways" | "cilia";
  label: string;
  shortLabel: string;
  score: number; // 0-100
  weight: number; // percentage weight in narrative
  status: string;
  timeframe: string;
  detail: string;
  color: string;
}

export interface ProjectionPoint {
  day: number;
  label: string;
  score: number;
  current?: boolean;
}

export interface DailyQuest {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  progress: number;
  target: number;
  actionTab?: "home" | "recovery" | "calendar" | "circle" | "journal";
  actionKind?: "checkin" | "breathe" | "cheer";
}

export interface BadgeItem {
  id: string;
  title: string;
  detail: string;
  icon: string;
  unlocked: boolean;
  progress: number;
  accent: string;
}

export interface TriggerStat {
  tag: string;
  count: number;
  percent: number;
}

export interface RetentionSummary {
  netCleanScore: number; // +1 per smoke-free day, -1 per relapse day (min 0)
  currentStreakDays: number;
  bestStreakDays: number;
  relapseDaysCount: number;
  checkInStreak: number;
  breathesTotal: number;
  breathesToday: number;
  checkinsTotal: number;
  checkedInToday: boolean;
  todayMood: MoodId | null;
  cheersToday: number;
  dailyQuests: DailyQuest[];
  questsDoneCount: number;
  badges: BadgeItem[];
  triggerStats: TriggerStat[];
  topTrigger: string | null;
  packsAvoided: number;
  lifeMinutesRegained: number;
  cleanDaysCount: number;
}

export interface ComputedHealth {
  score: number;
  startScore: number;
  packYears: number;
  healingGain: number;
  smokePenalty: number;
  resistBoost: number;
  maxYearCeiling: number;
  stage: LungStage;
  bio: BioSnapshot;
  pillars: RecoveryPillar[];
  projections: ProjectionPoint[];
  acuteMood: "coughing" | "proud" | "cheered" | "calm";
  moodMessage: string;
  streakMs: number;
  longestStreakMs: number;
  totalCleanMs: number;
  cigsToday: number;
  cigsThisWeek: number;
  cigsTotal2027: number;
  resistsTotal: number;
  cheersTotal: number;
  avoidedCigs: number;
  moneySaved: number;
  lastSmokeAt: string | null;
  lastResistAt: string | null;
  lastCheer: QuitEvent | null;
  milestones: Milestone[];
  nextMilestone: Milestone | null;
  unlockedAccessories: string[];
  daysActive: number;
  slipImpactEstimate: number;
  retention: RetentionSummary;
}

export interface DailyEntry {
  date: string; // YYYY-MM-DD
  smoked: number;
  resisted: number;
  cheers: number;
  breathes: number;
  checkins: number;
  mood: MoodId | null;
  status: "future" | "clean" | "slip" | "heavy" | "today-clean" | "before";
}

export interface PublicStatusResponse {
  profile: UserProfile;
  health: ComputedHealth;
  recentEvents: QuitEvent[];
  allEvents: QuitEvent[];
  missions: UserMission[];
  dailyHistory: DailyEntry[];
  updatedAt: string;
  storageMode: "blob" | "file" | "memory" | "firebase";
  authState: {
    hasOwnerPin: boolean;
    hasFriendsPasscode: boolean;
    isOwner: boolean;
    isFriendAuthorized: boolean;
  };
  needsSetupWarning: boolean;
}

export type MedicalConditionId =
  | "none"
  | "asthma"
  | "copd"
  | "hypertension"
  | "heart"
  | "anxiety"
  | "diabetes"
  | "allergies"
  | "prefer_not";

export type ConditionGroup = "general" | "respiratory" | "cardio" | "stress";

export interface OnboardingProfileInput {
  displayName: string;
  username: string;
  age: number;
  country: string;
  medicalCondition: MedicalConditionId;
  yearsSmoked?: number;
  baselineCigsPerDay?: number;
  friendNote?: string;
}

export interface FriendSummary {
  uid: string;
  displayName: string;
  username: string;
  photoURL?: string | null;
  country?: string;
  score: number;
  stageId: LungStageId;
  stageLabel: string;
  streakAnchorMs: number;
  cigsToday: number;
  resistsTotal?: number;
  avoidedCigs?: number;
  cleanDaysCount?: number;
  bestStreakDays?: number;
  bestStreakMs?: number;
  netCleanScore?: number;
  level?: number;
  levelTitle?: string;
  moodMessage: string;
  friendNote?: string;
  ageGroup?: string;
  conditionGroup?: ConditionGroup;
  profileComplete?: boolean;
  updatedAt: string;
  matchReason?: string;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromUsername: string;
  fromPhotoURL?: string | null;
  fromStageId: LungStageId;
  fromScore: number;
  toUid: string;
  toName: string;
  toUsername: string;
  status: "pending" | "accepted" | "declined";
  createdAt: string;
  updatedAt: string;
}

export type StoryVisibility = "public" | "circle";

export type StoryTag = "win" | "milestone" | "honest" | "tip" | "gratitude";

export interface StoryComment {
  id: string;
  storyId: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorStageId: LungStageId;
  authorScore: number;
  authorCountry?: string;
  text: string;
  createdAt: string;
}

export interface CommunityStory {
  id: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorPhotoURL?: string | null;
  authorStageId: LungStageId;
  authorScore: number;
  authorStreakDays: number;
  authorCountry?: string;
  visibility: StoryVisibility;
  visibleTo: string[]; // friend UIDs allowed to view when visibility === "circle"
  text: string;
  imageUrl?: string;
  tag?: StoryTag;
  isMissionBadge?: boolean;
  missionCategory?: MissionCategory;
  likes: string[];
  commentCount?: number;
  createdAt: string;
}

export type AppNavTab = "home" | "recovery" | "calendar" | "circle" | "journal";
