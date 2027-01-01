"use client";

import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from "firebase/auth";
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  DocumentSnapshot,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  startAfter,
  Unsubscribe,
  updateDoc,
  where,
} from "firebase/firestore";
import { getCountryCode, getCountryDataList, getEmojiFlag } from "countries-list";
import { computeHealth } from "../health";
import {
  CommunityStory,
  ConditionGroup,
  FriendRequest,
  FriendSummary,
  MedicalConditionId,
  MissionCategory,
  OnboardingProfileInput,
  QuitEvent,
  QuitStatusData,
  StoryComment,
  StoryTag,
  StoryVisibility,
} from "../types";
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from "./config";

export { isFirebaseConfigured };

export const MEDICAL_CONDITIONS: { id: MedicalConditionId; label: string }[] = [
  { id: "none", label: "None" },
  { id: "asthma", label: "Asthma" },
  { id: "copd", label: "COPD / Chronic bronchitis" },
  { id: "allergies", label: "Sinus / Respiratory allergies" },
  { id: "hypertension", label: "High blood pressure" },
  { id: "heart", label: "Heart / cardiovascular condition" },
  { id: "anxiety", label: "Anxiety or chronic stress" },
  { id: "diabetes", label: "Diabetes" },
  { id: "prefer_not", label: "Prefer not to say" },
];

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = getCountryDataList()
  .filter((c) => !c.userAssigned)
  .map((c) => ({
    code: c.iso2,
    name: c.name,
    flag: getEmojiFlag(c.iso2),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const COUNTRIES: string[] = COUNTRY_OPTIONS.map((c) => c.name);

export function getCountryFlag(countryName?: string): string {
  if (!countryName) return "";
  const code = getCountryCode(countryName);
  return code ? getEmojiFlag(code) : "";
}

export function guessDefaultCountry(): string {
  if (typeof Intl === "undefined") return "India";
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  if (tz.includes("Kolkata") || tz.includes("Calcutta")) return "India";
  if (tz.includes("London")) return "United Kingdom";
  if (tz.includes("New_York") || tz.includes("Chicago") || tz.includes("Denver") || tz.includes("Los_Angeles")) return "United States";
  if (tz.includes("Toronto") || tz.includes("Vancouver")) return "Canada";
  if (tz.includes("Sydney") || tz.includes("Melbourne")) return "Australia";
  if (tz.includes("Singapore")) return "Singapore";
  if (tz.includes("Dubai")) return "United Arab Emirates";
  if (tz.includes("Berlin")) return "Germany";
  if (tz.includes("Paris")) return "France";
  if (tz.includes("Tokyo")) return "Japan";
  return "";
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
}

export function deriveAgeGroup(age: number): string {
  if (!Number.isFinite(age) || age < 13) return "18+";
  if (age < 20) return "Teens";
  if (age < 30) return "20s";
  if (age < 40) return "30s";
  if (age < 50) return "40s";
  return "50+";
}

export function deriveConditionGroup(cond: MedicalConditionId): ConditionGroup {
  if (cond === "asthma" || cond === "copd" || cond === "allergies") return "respiratory";
  if (cond === "hypertension" || cond === "heart" || cond === "diabetes") return "cardio";
  if (cond === "anxiety") return "stress";
  return "general";
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  const auth = getFirebaseAuth();
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Account service is temporarily unavailable.");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Account service is temporarily unavailable.");
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Account service is temporarily unavailable.");
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = name.trim().slice(0, 32);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

export async function deleteUserAccount(user: User): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");

  const uid = user.uid;

  // 1) Clean up all owned Firestore data while auth token is still valid
  const [friendsSnap, cheersSnap, reqOutSnap, reqInSnap, storiesSnap] = await Promise.all([
    getDocs(collection(db, "users", uid, "friends")).catch(() => null),
    getDocs(collection(db, "users", uid, "cheers")).catch(() => null),
    getDocs(query(collection(db, "friendRequests"), where("fromUid", "==", uid))).catch(() => null),
    getDocs(query(collection(db, "friendRequests"), where("toUid", "==", uid))).catch(() => null),
    getDocs(query(collection(db, "stories"), where("authorUid", "==", uid))).catch(() => null),
  ]);

  const deletes: Promise<unknown>[] = [
    deleteDoc(doc(db, "users", uid, "state", "main")).catch(() => {}),
    deleteDoc(doc(db, "users", uid, "private", "profile")).catch(() => {}),
  ];

  if (friendsSnap) {
    for (const d of friendsSnap.docs) {
      deletes.push(deleteDoc(doc(db, "users", uid, "friends", d.id)).catch(() => {}));
      deletes.push(deleteDoc(doc(db, "users", d.id, "friends", uid)).catch(() => {}));
    }
  }
  if (cheersSnap) {
    for (const d of cheersSnap.docs) deletes.push(deleteDoc(d.ref).catch(() => {}));
  }
  if (reqOutSnap) {
    for (const d of reqOutSnap.docs) deletes.push(deleteDoc(d.ref).catch(() => {}));
  }
  if (reqInSnap) {
    for (const d of reqInSnap.docs) deletes.push(deleteDoc(d.ref).catch(() => {}));
  }
  if (storiesSnap) {
    for (const d of storiesSnap.docs) deletes.push(deleteDoc(d.ref).catch(() => {}));
  }

  await Promise.all(deletes);
  await deleteDoc(doc(db, "users", uid)).catch(() => {});

  // 2) Delete the Firebase Auth user
  try {
    await deleteUser(user);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/requires-recent-login") {
      throw new Error(
        "For security, please sign out, sign back in, and tap Delete account again."
      );
    }
    throw err;
  }
}

export async function checkUsernameAvailable(
  rawUsername: string,
  currentUid?: string
): Promise<{ valid: boolean; available: boolean; normalized: string; reason?: string }> {
  const normalized = normalizeUsername(rawUsername);
  if (normalized.length < 3) {
    return { valid: false, available: false, normalized, reason: "Use at least 3 letters/numbers." };
  }
  const db = getFirebaseDb();
  if (!db) return { valid: true, available: true, normalized };
  const snap = await getDoc(doc(db, "usernames", normalized));
  if (!snap.exists()) return { valid: true, available: true, normalized };
  const ownerUid = snap.data()?.uid as string | undefined;
  if (currentUid && ownerUid === currentUid) {
    return { valid: true, available: true, normalized };
  }
  return { valid: true, available: false, normalized, reason: `@${normalized} is already taken.` };
}

function buildUserSummary(
  user: User,
  data: QuitStatusData,
  existing?: Partial<FriendSummary>
): FriendSummary {
  const health = computeHealth(data);
  const lastSmokeMs = health.lastSmokeAt ? new Date(health.lastSmokeAt).getTime() : 0;
  const startMs = new Date(data.profile.quitStartDate).getTime();
  const streakAnchorMs = Math.max(
    Number.isFinite(lastSmokeMs) ? lastSmokeMs : 0,
    Number.isFinite(startMs) ? startMs : Date.now()
  );

  const fallbackHandle = normalizeUsername(
    existing?.username || data.profile.name || user.displayName || user.email?.split("@")[0] || "buddy"
  );

  return {
    uid: user.uid,
    displayName: data.profile.name || user.displayName || existing?.displayName || "Oxy Buddy",
    username: existing?.username || fallbackHandle || `user_${user.uid.slice(0, 5)}`,
    photoURL: user.photoURL ?? existing?.photoURL ?? null,
    score: health.score,
    stageId: health.stage.id,
    stageLabel: health.stage.shortLabel,
    streakAnchorMs,
    cigsToday: health.cigsToday,
    avoidedCigs: health.avoidedCigs,
    cleanDaysCount: health.retention.cleanDaysCount,
    bestStreakDays: health.retention.bestStreakDays,
    bestStreakMs: health.longestStreakMs,
    netCleanScore: health.retention.netCleanScore,
    moodMessage: health.moodMessage,
    friendNote: data.profile.friendNote,
    ...(existing?.country ? { country: existing.country } : {}),
    ...(existing?.ageGroup ? { ageGroup: existing.ageGroup } : {}),
    ...(existing?.conditionGroup ? { conditionGroup: existing.conditionGroup } : {}),
    profileComplete: Boolean(existing?.profileComplete),
    updatedAt: new Date().toISOString(),
  };
}

export function createSeedDataForUser(user: User, seedFromLocal?: QuitStatusData): QuitStatusData {
  if (seedFromLocal) {
    return {
      ...structuredClone(seedFromLocal),
      profile: {
        ...seedFromLocal.profile,
        name:
          seedFromLocal.profile.name && seedFromLocal.profile.name !== "Me"
            ? seedFromLocal.profile.name
            : user.displayName || "Me",
      },
      auth: {
        ownerPinHash: null,
        friendsPasscodeHash: null,
        sessionSecret: "firebase-managed",
      },
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    version: 1,
    profile: {
      name: user.displayName || "Me",
      resolutionYear: 2027,
      quitStartDate: new Date().toISOString(),
      yearsSmoked: 3,
      baselineCigsPerDay: 8,
      pricePerPack: 350,
      cigsPerPack: 20,
      currency: "INR",
      friendNote: "Rooting for softer, healthier 2027 lungs!",
    },
    auth: {
      ownerPinHash: null,
      friendsPasscodeHash: null,
      sessionSecret: "firebase-managed",
    },
    events: [],
    missions: [],
    updatedAt: new Date().toISOString(),
  };
}

export async function loadPrivateProfile(
  uid: string
): Promise<{ age: number | null; medicalCondition: MedicalConditionId }> {
  const db = getFirebaseDb();
  if (!db) return { age: null, medicalCondition: "none" };
  const snap = await getDoc(doc(db, "users", uid, "private", "profile"));
  if (!snap.exists()) return { age: null, medicalCondition: "none" };
  const raw = snap.data() as { age?: number; medicalCondition?: MedicalConditionId };
  return {
    age: typeof raw.age === "number" && Number.isFinite(raw.age) ? raw.age : null,
    medicalCondition: raw.medicalCondition ?? "none",
  };
}

export async function ensureUserWorkspace(
  user: User,
  seedFromLocal?: QuitStatusData
): Promise<{ data: QuitStatusData; summary: FriendSummary; needsOnboarding: boolean }> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");

  const profileRef = doc(db, "users", user.uid);
  const stateRef = doc(db, "users", user.uid, "state", "main");

  const [profileSnap, stateSnap] = await Promise.all([getDoc(profileRef), getDoc(stateRef)]);

  let data: QuitStatusData;
  if (stateSnap.exists()) {
    const raw = stateSnap.data() as Partial<QuitStatusData>;
    const fallback = createSeedDataForUser(user);
    data = {
      version: raw.version ?? 1,
      profile: { ...fallback.profile, ...(raw.profile ?? {}) },
      auth: { ...fallback.auth },
      events: Array.isArray(raw.events) ? raw.events : [],
      missions: Array.isArray(raw.missions) ? raw.missions : [],
      updatedAt: raw.updatedAt ?? new Date().toISOString(),
    };
  } else {
    data = createSeedDataForUser(user, seedFromLocal);
    await setDoc(stateRef, data, { merge: true });
  }

  const existingSummary = profileSnap.exists()
    ? (profileSnap.data() as Partial<FriendSummary>)
    : undefined;
  const needsOnboarding = !existingSummary?.profileComplete || !existingSummary?.username;

  const summary = buildUserSummary(user, data, existingSummary);
  await setDoc(profileRef, summary, { merge: true });

  return { data, summary, needsOnboarding };
}

export async function completeUserOnboarding(
  user: User,
  input: OnboardingProfileInput,
  currentData: QuitStatusData
): Promise<{ data: QuitStatusData; summary: FriendSummary }> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");

  // Enforce username immutability once a profile has claimed a handle
  const existingProfileSnap = await getDoc(doc(db, "users", user.uid));
  const existingProfile = existingProfileSnap.exists()
    ? (existingProfileSnap.data() as Partial<FriendSummary>)
    : undefined;
  const isUsernameLocked = Boolean(existingProfile?.profileComplete && existingProfile?.username);
  const finalUsername = isUsernameLocked
    ? existingProfile!.username!
    : normalizeUsername(input.username);

  if (!isUsernameLocked) {
    const check = await checkUsernameAvailable(finalUsername, user.uid);
    if (!check.valid || !check.available) {
      throw new Error(check.reason || "Please pick a different username.");
    }
  }

  const safeAge = Math.max(13, Math.min(100, Math.round(input.age)));
  const cleanName = input.displayName.trim().slice(0, 32) || user.displayName || finalUsername;
  await updateProfile(user, { displayName: cleanName }).catch(() => {});

  const updatedData: QuitStatusData = {
    ...currentData,
    profile: {
      ...currentData.profile,
      name: cleanName,
      yearsSmoked:
        typeof input.yearsSmoked === "number" && Number.isFinite(input.yearsSmoked)
          ? Math.max(0, Math.min(40, input.yearsSmoked))
          : currentData.profile.yearsSmoked,
      baselineCigsPerDay:
        typeof input.baselineCigsPerDay === "number" && Number.isFinite(input.baselineCigsPerDay)
          ? Math.max(1, Math.min(60, Math.round(input.baselineCigsPerDay)))
          : currentData.profile.baselineCigsPerDay,
      friendNote:
        typeof input.friendNote === "string" && input.friendNote.trim()
          ? input.friendNote.trim().slice(0, 100)
          : currentData.profile.friendNote,
    },
    updatedAt: new Date().toISOString(),
  };

  const ageGroup = deriveAgeGroup(safeAge);
  const conditionGroup = deriveConditionGroup(input.medicalCondition);
  const cleanCountry = input.country.trim().slice(0, 48);

  const summary = buildUserSummary(user, updatedData, {
    username: finalUsername,
    displayName: cleanName,
    country: cleanCountry || undefined,
    ageGroup,
    conditionGroup,
    profileComplete: true,
  });

  // Atomically claim the username on initial setup (prevents race-condition duplicates)
  const usernameRef = doc(db, "usernames", finalUsername);
  const userRef = doc(db, "users", user.uid);
  await runTransaction(db, async (tx) => {
    const existingUserSnap = await tx.get(userRef);
    const txExisting = existingUserSnap.exists()
      ? (existingUserSnap.data() as Partial<FriendSummary>)
      : undefined;
    const lockedInTx = Boolean(txExisting?.profileComplete && txExisting?.username);

    if (!lockedInTx) {
      const existingNameSnap = await tx.get(usernameRef);
      if (existingNameSnap.exists() && existingNameSnap.data()?.uid !== user.uid) {
        throw new Error(`@${finalUsername} is already taken. Try another handle.`);
      }
      if (!existingNameSnap.exists()) {
        tx.set(usernameRef, {
          uid: user.uid,
          updatedAt: summary.updatedAt,
        });
      }
    }

    const authoritativeUsername = lockedInTx ? txExisting!.username! : finalUsername;
    tx.set(
      doc(db, "users", user.uid, "private", "profile"),
      {
        age: safeAge,
        medicalCondition: input.medicalCondition,
        updatedAt: summary.updatedAt,
      },
      { merge: true }
    );
    tx.set(doc(db, "users", user.uid, "state", "main"), updatedData, { merge: true });
    tx.set(userRef, { ...summary, username: authoritativeUsername }, { merge: true });
    summary.username = authoritativeUsername;
  });

  return { data: updatedData, summary };
}

export async function saveCloudStatus(
  user: User,
  data: QuitStatusData,
  existingSummary?: Partial<FriendSummary>
): Promise<FriendSummary> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");

  const cleanData: QuitStatusData = {
    ...data,
    auth: {
      ownerPinHash: null,
      friendsPasscodeHash: null,
      sessionSecret: "firebase-managed",
    },
    updatedAt: new Date().toISOString(),
  };

  const summary = buildUserSummary(user, cleanData, existingSummary);
  await Promise.all([
    setDoc(doc(db, "users", user.uid, "state", "main"), cleanData, { merge: true }),
    setDoc(doc(db, "users", user.uid), summary, { merge: true }),
  ]);
  return summary;
}

export function subscribeCloudStatus(
  uid: string,
  cb: (data: QuitStatusData) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) return () => {};
  return onSnapshot(doc(db, "users", uid, "state", "main"), (snap) => {
    if (!snap.exists()) return;
    const raw = snap.data() as QuitStatusData;
    if (raw && raw.profile) {
      cb({
        ...raw,
        events: Array.isArray(raw.events) ? raw.events : [],
        missions: Array.isArray(raw.missions) ? raw.missions : [],
      });
    }
  });
}

// ---------- Discovery & Recommendations ----------

export interface RecommendedPage {
  users: FriendSummary[];
  lastCursor: DocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchRecommendedUsersPage(
  mySummary: FriendSummary,
  friendUids: Set<string>,
  searchText: string = "",
  pageSize: number = 30,
  cursor?: DocumentSnapshot | null
): Promise<RecommendedPage> {
  const db = getFirebaseDb();
  if (!db) return { users: [], lastCursor: null, hasMore: false };

  const constraints = cursor
    ? [orderBy("updatedAt", "desc"), startAfter(cursor), limit(pageSize)]
    : [orderBy("updatedAt", "desc"), limit(pageSize)];

  const q = query(collection(db, "users"), ...constraints);
  const snap = await getDocs(q);
  const needle = searchText.trim().toLowerCase().replace(/^@+/, "");

  const candidates: { user: FriendSummary; rank: number }[] = [];

  for (const d of snap.docs) {
    const raw = d.data() as FriendSummary;
    if (!raw?.uid || raw.uid === mySummary.uid) continue;
    if (friendUids.has(raw.uid)) continue;

    const hay = `${raw.displayName || ""} ${raw.username || ""} ${raw.country || ""}`.toLowerCase();
    if (needle && !hay.includes(needle)) continue;

    // Smart matching score (private raw medical data is never exposed!)
    let rank = 0;
    let reason = "Active in 2027 Circle";

    if (
      mySummary.conditionGroup &&
      mySummary.conditionGroup !== "general" &&
      raw.conditionGroup === mySummary.conditionGroup
    ) {
      rank += 40;
      reason = "Similar wellness focus";
    }
    if (Math.abs((raw.score ?? 50) - (mySummary.score ?? 50)) <= 14) {
      rank += 28;
      if (rank < 40) reason = "Near your recovery stage";
    }
    if (
      mySummary.country &&
      raw.country &&
      raw.country !== "Other" &&
      raw.country.toLowerCase() === mySummary.country.toLowerCase()
    ) {
      rank += 22;
      if (rank < 28) reason = `From ${raw.country}`;
    }
    if (mySummary.ageGroup && raw.ageGroup === mySummary.ageGroup) {
      rank += 20;
      if (rank === 20) reason = `Also in their ${raw.ageGroup}`;
    }
    if (raw.profileComplete) rank += 8;

    candidates.push({
      user: { ...raw, matchReason: reason },
      rank,
    });
  }

  const users = candidates
    .sort((a, b) => b.rank - a.rank || (b.user.updatedAt || "").localeCompare(a.user.updatedAt || ""))
    .map((c) => c.user);

  return {
    users,
    lastCursor: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length >= pageSize,
  };
}

export async function fetchRecommendedUsers(
  mySummary: FriendSummary,
  friendUids: Set<string>,
  searchText: string = ""
): Promise<FriendSummary[]> {
  const page = await fetchRecommendedUsersPage(mySummary, friendUids, searchText, 50, null);
  return page.users;
}

// ---------- Friend Requests (Send / Accept / Decline / Cancel) ----------

function makeRequestId(fromUid: string, toUid: string): string {
  return `${fromUid}_${toUid}`;
}

export async function sendFriendRequest(
  mySummary: FriendSummary,
  target: FriendSummary
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");
  if (mySummary.uid === target.uid) throw new Error("You can't add yourself!");

  const reqId = makeRequestId(mySummary.uid, target.uid);
  const now = new Date().toISOString();
  const payload: FriendRequest = {
    id: reqId,
    fromUid: mySummary.uid,
    fromName: mySummary.displayName,
    fromUsername: mySummary.username,
    fromPhotoURL: mySummary.photoURL ?? null,
    fromStageId: mySummary.stageId,
    fromScore: mySummary.score,
    toUid: target.uid,
    toName: target.displayName,
    toUsername: target.username,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, "friendRequests", reqId), payload);
}

export async function acceptFriendRequest(req: FriendRequest): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");
  const now = new Date().toISOString();

  await Promise.all([
    setDoc(
      doc(db, "friendRequests", req.id),
      { status: "accepted", updatedAt: now },
      { merge: true }
    ),
    setDoc(doc(db, "users", req.toUid, "friends", req.fromUid), {
      uid: req.fromUid,
      since: now,
    }),
    setDoc(doc(db, "users", req.fromUid, "friends", req.toUid), {
      uid: req.toUid,
      since: now,
    }),
  ]);
}

export async function declineOrCancelRequest(reqId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, "friendRequests", reqId));
}

export function subscribeIncomingRequests(
  uid: string,
  cb: (requests: FriendRequest[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    cb([]);
    return () => {};
  }
  const q = query(
    collection(db, "friendRequests"),
    where("toUid", "==", uid),
    where("status", "==", "pending")
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => d.data() as FriendRequest)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    cb(list);
  });
}

export function subscribeOutgoingRequests(
  uid: string,
  cb: (requests: FriendRequest[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    cb([]);
    return () => {};
  }
  const q = query(
    collection(db, "friendRequests"),
    where("fromUid", "==", uid),
    where("status", "==", "pending")
  );
  return onSnapshot(q, (snap) => {
    const list = snap.docs
      .map((d) => d.data() as FriendRequest)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    cb(list);
  });
}

export async function removeFriendConnection(myUid: string, friendUid: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await Promise.all([
    deleteDoc(doc(db, "users", myUid, "friends", friendUid)),
    deleteDoc(doc(db, "users", friendUid, "friends", myUid)),
  ]);
}

export function subscribeFriendsCircle(
  uid: string,
  cb: (friends: FriendSummary[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    cb([]);
    return () => {};
  }

  const friendProfileUnsubs = new Map<string, Unsubscribe>();
  const friendData = new Map<string, FriendSummary>();

  const emit = () => {
    const list = Array.from(friendData.values()).sort((a, b) =>
      (b.updatedAt || "").localeCompare(a.updatedAt || "")
    );
    cb(list);
  };

  const listUnsub = onSnapshot(collection(db, "users", uid, "friends"), (snap) => {
    const activeIds = new Set(snap.docs.map((d) => d.id));

    for (const [fUid, unsub] of friendProfileUnsubs.entries()) {
      if (!activeIds.has(fUid)) {
        unsub();
        friendProfileUnsubs.delete(fUid);
        friendData.delete(fUid);
      }
    }

    for (const fUid of activeIds) {
      if (friendProfileUnsubs.has(fUid)) continue;
      const unsub = onSnapshot(doc(db, "users", fUid), (pSnap) => {
        if (pSnap.exists()) {
          friendData.set(fUid, pSnap.data() as FriendSummary);
          emit();
        }
      });
      friendProfileUnsubs.set(fUid, unsub);
    }

    if (activeIds.size === 0) emit();
  });

  return () => {
    listUnsub();
    for (const unsub of friendProfileUnsubs.values()) unsub();
    friendProfileUnsubs.clear();
  };
}

export async function sendCloudCheer(args: {
  fromUser: User;
  fromName: string;
  toUid: string;
  emoji: string;
  note: string;
}): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");
  const id = `cheer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const payload: QuitEvent & { fromUid: string } = {
    id,
    type: "cheer",
    timestamp: new Date().toISOString(),
    from: args.fromName.slice(0, 24) || "A friend",
    fromUid: args.fromUser.uid,
    emoji: args.emoji || "💗",
    ...(args.note.trim() ? { note: args.note.trim().slice(0, 80) } : {}),
  };
  await setDoc(doc(db, "users", args.toUid, "cheers", id), payload);
}

export function subscribeIncomingCheers(
  uid: string,
  cb: (cheers: QuitEvent[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) return () => {};
  const q = query(
    collection(db, "users", uid, "cheers"),
    orderBy("timestamp", "desc"),
    limit(40)
  );
  return onSnapshot(q, (snap) => {
    const cheers = snap.docs.map((d) => d.data() as QuitEvent);
    cb(cheers);
  });
}

// ---------- Circle Stories (Public to Everyone OR Circle Friends Only) ----------

export async function createStory(args: {
  author: FriendSummary;
  text: string;
  imageUrl?: string;
  visibility: StoryVisibility;
  circleFriendUids: string[];
  tag?: StoryTag;
  isMissionBadge?: boolean;
  missionCategory?: MissionCategory;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");

  const cleanText = args.text.trim().slice(0, 420);
  const cleanImage =
    args.imageUrl && args.imageUrl.startsWith("data:image/") && args.imageUrl.length < 750_000
      ? args.imageUrl
      : undefined;
  if (!cleanText && !cleanImage) {
    throw new Error("Write a short note or add a picture before sharing.");
  }

  const id = `story-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  const payload: CommunityStory = {
    id,
    authorUid: args.author.uid,
    authorName: args.author.displayName,
    authorUsername: args.author.username,
    authorPhotoURL: args.author.photoURL ?? null,
    authorStageId: args.author.stageId,
    authorScore: args.author.score,
    authorStreakDays: args.author.bestStreakDays ?? args.author.cleanDaysCount ?? 0,
    ...(args.author.country ? { authorCountry: args.author.country } : {}),
    visibility: args.visibility,
    visibleTo: args.visibility === "circle" ? args.circleFriendUids : [],
    text: cleanText,
    ...(cleanImage ? { imageUrl: cleanImage } : {}),
    ...(args.tag ? { tag: args.tag } : {}),
    ...(args.isMissionBadge ? { isMissionBadge: true } : {}),
    ...(args.missionCategory ? { missionCategory: args.missionCategory } : {}),
    likes: [],
    commentCount: 0,
    createdAt: now,
  };

  await setDoc(doc(db, "stories", id), payload);
  return id;
}

export async function deleteStory(storyId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, "stories", storyId));
}

export async function toggleStoryLike(
  storyId: string,
  uid: string,
  alreadyLiked: boolean
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await updateDoc(doc(db, "stories", storyId), {
    likes: alreadyLiked ? arrayRemove(uid) : arrayUnion(uid),
  });
}

// ---------- Story Comments (Real-time + Paginated) ----------

export async function addStoryComment(args: {
  storyId: string;
  author: FriendSummary;
  text: string;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Account service is temporarily unavailable.");
  const cleanText = args.text.trim().slice(0, 280);
  if (!cleanText) throw new Error("Write a short comment first.");

  const id = `comment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const payload: StoryComment = {
    id,
    storyId: args.storyId,
    authorUid: args.author.uid,
    authorName: args.author.displayName,
    authorUsername: args.author.username,
    authorStageId: args.author.stageId,
    authorScore: args.author.score,
    ...(args.author.country ? { authorCountry: args.author.country } : {}),
    text: cleanText,
    createdAt: new Date().toISOString(),
  };

  await setDoc(doc(db, "stories", args.storyId, "comments", id), payload);
  await updateDoc(doc(db, "stories", args.storyId), {
    commentCount: increment(1),
  }).catch(() => {});
  return id;
}

export async function deleteStoryComment(storyId: string, commentId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, "stories", storyId, "comments", commentId));
  await updateDoc(doc(db, "stories", storyId), {
    commentCount: increment(-1),
  }).catch(() => {});
}

export function subscribeStoryComments(
  storyId: string,
  cb: (comments: StoryComment[]) => void,
  fetchLimit: number = 20
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    cb([]);
    return () => {};
  }
  const q = query(
    collection(db, "stories", storyId, "comments"),
    orderBy("createdAt", "desc"),
    limit(fetchLimit)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as StoryComment)
        .reverse();
      cb(list);
    },
    () => cb([])
  );
}

export function subscribePublicStories(
  cb: (stories: CommunityStory[]) => void,
  fetchLimit: number = 18
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    cb([]);
    return () => {};
  }
  const qPublic = query(
    collection(db, "stories"),
    where("visibility", "==", "public"),
    limit(fetchLimit)
  );
  return onSnapshot(
    qPublic,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as CommunityStory)
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      cb(list);
    },
    () => cb([])
  );
}

export function subscribeStories(
  uid: string,
  cb: (stories: CommunityStory[]) => void,
  fetchLimit: number = 18
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    cb([]);
    return () => {};
  }

  const publicMap = new Map<string, CommunityStory>();
  const circleMap = new Map<string, CommunityStory>();
  const mineMap = new Map<string, CommunityStory>();

  const emit = () => {
    const merged = new Map<string, CommunityStory>();
    for (const s of publicMap.values()) merged.set(s.id, s);
    for (const s of circleMap.values()) merged.set(s.id, s);
    for (const s of mineMap.values()) merged.set(s.id, s);
    const list = Array.from(merged.values()).sort((a, b) =>
      (b.createdAt || "").localeCompare(a.createdAt || "")
    );
    cb(list);
  };

  const qPublic = query(
    collection(db, "stories"),
    where("visibility", "==", "public"),
    limit(fetchLimit)
  );
  const qCircle = query(
    collection(db, "stories"),
    where("visibleTo", "array-contains", uid),
    limit(fetchLimit)
  );
  const qMine = query(
    collection(db, "stories"),
    where("authorUid", "==", uid),
    limit(fetchLimit)
  );

  const u1 = onSnapshot(
    qPublic,
    (snap) => {
      publicMap.clear();
      for (const d of snap.docs) publicMap.set(d.id, d.data() as CommunityStory);
      emit();
    },
    () => {}
  );
  const u2 = onSnapshot(
    qCircle,
    (snap) => {
      circleMap.clear();
      for (const d of snap.docs) circleMap.set(d.id, d.data() as CommunityStory);
      emit();
    },
    () => {}
  );
  const u3 = onSnapshot(
    qMine,
    (snap) => {
      mineMap.clear();
      for (const d of snap.docs) mineMap.set(d.id, d.data() as CommunityStory);
      emit();
    },
    () => {}
  );

  return () => {
    u1();
    u2();
    u3();
  };
}

export function subscribeUserStories(
  authorUid: string,
  viewerUid: string,
  cb: (stories: CommunityStory[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    cb([]);
    return () => {};
  }

  // Viewing your own profile: show both public & circle-only stories
  if (authorUid === viewerUid) {
    const qAll = query(
      collection(db, "stories"),
      where("authorUid", "==", authorUid),
      limit(50)
    );
    return onSnapshot(
      qAll,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CommunityStory)
          .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        cb(list);
      },
      () => cb([])
    );
  }

  // Viewing another user's profile: merge public stories + circle stories shared with viewer
  const pubMap = new Map<string, CommunityStory>();
  const circMap = new Map<string, CommunityStory>();

  const emit = () => {
    const merged = new Map<string, CommunityStory>();
    for (const s of pubMap.values()) merged.set(s.id, s);
    for (const s of circMap.values()) merged.set(s.id, s);
    const list = Array.from(merged.values()).sort((a, b) =>
      (b.createdAt || "").localeCompare(a.createdAt || "")
    );
    cb(list);
  };

  const qPub = query(
    collection(db, "stories"),
    where("authorUid", "==", authorUid),
    where("visibility", "==", "public"),
    limit(40)
  );
  const qCirc = query(
    collection(db, "stories"),
    where("authorUid", "==", authorUid),
    where("visibleTo", "array-contains", viewerUid),
    limit(40)
  );

  const u1 = onSnapshot(
    qPub,
    (snap) => {
      pubMap.clear();
      for (const d of snap.docs) pubMap.set(d.id, d.data() as CommunityStory);
      emit();
    },
    () => emit()
  );
  const u2 = onSnapshot(
    qCirc,
    (snap) => {
      circMap.clear();
      for (const d of snap.docs) circMap.set(d.id, d.data() as CommunityStory);
      emit();
    },
    () => emit()
  );

  return () => {
    u1();
    u2();
  };
}
