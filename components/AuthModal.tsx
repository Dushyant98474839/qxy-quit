"use client";

import { useEffect, useState } from "react";
import { User } from "firebase/auth";
import {
  Check,
  Cloud,
  Copy,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  UserCircle2,
  X,
} from "lucide-react";
import {
  checkUsernameAvailable,
  completeUserOnboarding,
  COUNTRY_OPTIONS,
  guessDefaultCountry,
  isFirebaseConfigured,
  loadPrivateProfile,
  MEDICAL_CONDITIONS,
  normalizeUsername,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from "@/lib/firebase/service";
import {
  FriendSummary,
  MedicalConditionId,
  QuitStatusData,
} from "@/lib/types";

interface AuthModalProps {
  open: boolean;
  user: User | null;
  mySummary: FriendSummary | null;
  currentData: QuitStatusData | null;
  forceOnboarding?: boolean;
  onClose: () => void;
  onOnboardingDone: (data: QuitStatusData, summary: FriendSummary) => void;
  onAuthSuccess?: (message: string) => void;
}

const ENV_SNIPPET = `NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=...`;

export function AuthModal({
  open,
  user,
  mySummary,
  currentData,
  forceOnboarding = false,
  onClose,
  onOnboardingDone,
  onAuthSuccess,
}: AuthModalProps) {
  const [authTab, setAuthTab] = useState<"signin" | "signup">("signup");
  const [step, setStep] = useState<"auth" | "onboarding">("auth");

  // Credentials
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Profile onboarding fields (required during sign up & first-time Google!)
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [age, setAge] = useState("");
  const [country, setCountry] = useState(() => guessDefaultCountry());
  const [medicalCondition, setMedicalCondition] = useState<MedicalConditionId>("none");
  const [yearsSmoked, setYearsSmoked] = useState("3");
  const [cigsPerDay, setCigsPerDay] = useState("8");
  const [friendNote, setFriendNote] = useState("");

  const [usernameState, setUsernameState] = useState<"idle" | "checking" | "ok" | "taken">("idle");
  const [usernameMsg, setUsernameMsg] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedEnv, setCopiedEnv] = useState(false);

  // Automatically enter onboarding & ALWAYS hydrate saved values from Firestore DB
  useEffect(() => {
    if (!open) return;
    if (user && (forceOnboarding || (mySummary && !mySummary.profileComplete))) {
      setStep("onboarding");
      setDisplayName(
        currentData?.profile.name || mySummary?.displayName || user.displayName || ""
      );
      setCountry(mySummary?.country || guessDefaultCountry());
      setUsername(
        normalizeUsername(
          mySummary?.username || user.displayName || user.email?.split("@")[0] || ""
        )
      );
      if (currentData) {
        setYearsSmoked(String(currentData.profile.yearsSmoked ?? 3));
        setCigsPerDay(String(currentData.profile.baselineCigsPerDay ?? 8));
        setFriendNote(currentData.profile.friendNote ?? "");
      }
      // Pull private age & medical condition directly from Firestore
      void loadPrivateProfile(user.uid)
        .then((priv) => {
          if (priv.age !== null) setAge(String(priv.age));
          setMedicalCondition(priv.medicalCondition);
        })
        .catch(() => {});
    } else if (!user) {
      setStep("auth");
    } else {
      setStep("auth");
    }
  }, [open, user, forceOnboarding, mySummary, currentData]);

  // Also hydrate all saved fields whenever the user clicks "Edit username & profile"
  async function openEditProfile() {
    setStep("onboarding");
    setError(null);
    if (!user) return;
    setDisplayName(currentData?.profile.name || mySummary?.displayName || user.displayName || "");
    setUsername(normalizeUsername(mySummary?.username || ""));
    setCountry(mySummary?.country || guessDefaultCountry());
    if (currentData) {
      setYearsSmoked(String(currentData.profile.yearsSmoked ?? 3));
      setCigsPerDay(String(currentData.profile.baselineCigsPerDay ?? 8));
      setFriendNote(currentData.profile.friendNote ?? "");
    }
    try {
      const priv = await loadPrivateProfile(user.uid);
      if (priv.age !== null) setAge(String(priv.age));
      setMedicalCondition(priv.medicalCondition);
    } catch {
      // Keep current values if offline
    }
  }

  const isUsernameLocked = Boolean(mySummary?.profileComplete && mySummary?.username);

  // Debounced live username availability check (works both on Email Sign-Up AND Onboarding!)
  useEffect(() => {
    const checkingContext = (step === "onboarding" && !isUsernameLocked) || (!user && authTab === "signup");
    if (!open || !checkingContext) {
      if (isUsernameLocked) {
        setUsernameState("idle");
        setUsernameMsg(null);
      }
      return;
    }
    const norm = normalizeUsername(username);
    if (!norm) {
      setUsernameState("idle");
      setUsernameMsg(null);
      return;
    }
    if (norm.length < 3) {
      setUsernameState("taken");
      setUsernameMsg("At least 3 characters (letters, numbers, _)");
      return;
    }
    setUsernameState("checking");
    const t = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailable(norm, user?.uid);
        if (res.available) {
          setUsernameState("ok");
          setUsernameMsg(`@${res.normalized} is available!`);
        } else {
          setUsernameState("taken");
          setUsernameMsg(res.reason || "Already taken");
        }
      } catch {
        setUsernameState("idle");
        setUsernameMsg(null);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [username, step, user, authTab, open, isUsernameLocked]);

  if (!open) return null;

  async function handleGoogle() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      // QuitApp's auth listener runs ensureUserWorkspace and keeps modal open for onboarding if needed!
      onAuthSuccess?.("Signed in with Google!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace("Firebase: ", "")
          : "Google sign-in failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (authTab === "signup") {
        // Validate profile fields right before creating account
        const norm = normalizeUsername(username);
        if (displayName.trim().length < 2) {
          setError("Please enter your name.");
          return;
        }
        if (norm.length < 3) {
          setError("Pick a username with at least 3 characters.");
          return;
        }
        const avail = await checkUsernameAvailable(norm);
        if (!avail.valid || !avail.available) {
          setError(avail.reason || `@${norm} is already taken.`);
          return;
        }
        const parsedAge = Number(age);
        if (!Number.isFinite(parsedAge) || parsedAge < 13 || parsedAge > 100) {
          setError("Please enter a valid age (13–100).");
          return;
        }
        if (!country.trim()) {
          setError("Please select your country.");
          return;
        }
        const createdUser = await signUpWithEmail(displayName, email, password);
        const seed: QuitStatusData = currentData ?? {
          version: 1,
          profile: {
            name: displayName.trim(),
            resolutionYear: 2027,
            quitStartDate: new Date().toISOString(),
            yearsSmoked: Number(yearsSmoked) || 3,
            baselineCigsPerDay: Number(cigsPerDay) || 8,
            pricePerPack: 350,
            cigsPerPack: 20,
            currency: "INR",
            friendNote: friendNote.trim() || "Rooting for softer, healthier 2027 lungs!",
          },
          auth: {
            ownerPinHash: null,
            friendsPasscodeHash: null,
            sessionSecret: "firebase-managed",
          },
          events: [],
          updatedAt: new Date().toISOString(),
        };

        const { data, summary } = await completeUserOnboarding(
          createdUser,
          {
            displayName,
            username: norm,
            age: parsedAge,
            country,
            medicalCondition,
            yearsSmoked: Number(yearsSmoked) || 3,
            baselineCigsPerDay: Number(cigsPerDay) || 8,
            friendNote,
          },
          seed
        );
        onOnboardingDone(data, summary);
        onAuthSuccess?.(`Welcome @${summary.username}! Your profile is live.`);
        onClose();
      } else {
        await signInWithEmail(email, password);
        onAuthSuccess?.("Welcome back! Synced with Firebase.");
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace("Firebase: ", "")
          : "Authentication failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteOnboarding(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const parsedAge = Number(age);
      if (displayName.trim().length < 2) throw new Error("Please enter your name.");
      if (normalizeUsername(username).length < 3) {
        throw new Error("Pick a username with at least 3 characters.");
      }
      if (!Number.isFinite(parsedAge) || parsedAge < 13 || parsedAge > 100) {
        throw new Error("Please enter a valid age (13–100).");
      }
      if (!country.trim()) {
        throw new Error("Please select your country.");
      }

      const seed: QuitStatusData = currentData ?? {
        version: 1,
        profile: {
          name: displayName.trim(),
          resolutionYear: 2027,
          quitStartDate: new Date().toISOString(),
          yearsSmoked: Number(yearsSmoked) || 3,
          baselineCigsPerDay: Number(cigsPerDay) || 8,
          pricePerPack: 350,
          cigsPerPack: 20,
          currency: "INR",
          friendNote: friendNote.trim() || "Rooting for softer, healthier 2027 lungs!",
        },
        auth: {
          ownerPinHash: null,
          friendsPasscodeHash: null,
          sessionSecret: "firebase-managed",
        },
        events: [],
        updatedAt: new Date().toISOString(),
      };

      const { data, summary } = await completeUserOnboarding(
        user,
        {
          displayName,
          username,
          age: parsedAge,
          country,
          medicalCondition,
          yearsSmoked: Number(yearsSmoked) || 3,
          baselineCigsPerDay: Number(cigsPerDay) || 8,
          friendNote,
        },
        seed
      );
      onOnboardingDone(data, summary);
      onAuthSuccess?.(`Profile saved as @${summary.username}!`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOutUser();
      onAuthSuccess?.("Signed out.");
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function copySnippet() {
    await navigator.clipboard.writeText(ENV_SNIPPET);
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 1800);
  }

  const showOnboardingForm = user && step === "onboarding";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B1F]/40 p-4 backdrop-blur-md"
      onClick={() => {
        if (!forceOnboarding) onClose();
      }}
    >
      <div
        className="animate-modal-in max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[32px] border border-white/90 bg-[#FFFDFC] p-6 shadow-[0_26px_74px_-22px_rgba(40,24,32,0.36)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EEF6FD] text-[#3E82C4]">
              {showOnboardingForm ? (
                <UserCircle2 className="h-5 w-5" />
              ) : (
                <Cloud className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#2C2327]">
                {showOnboardingForm
                  ? "Create Your Profile"
                  : user
                    ? "Your Account"
                    : "Join the Circle"}
              </h2>
              <p className="text-[11px] font-medium text-[#827278]">
                {showOnboardingForm
                  ? "So buddies can discover you & match recovery pace"
                  : isFirebaseConfigured
                    ? "Powered by Firebase Auth & Firestore"
                    : "Connect Firebase to unlock accounts & buddy matching"}
              </p>
            </div>
          </div>
          {!forceOnboarding && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EEEC] text-[#7A6A70] transition hover:bg-[#EBE1DE]"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* 1) FIRST-TIME PROFILE ONBOARDING (for Google users or incomplete accounts) */}
        {showOnboardingForm ? (
          <form onSubmit={handleCompleteOnboarding} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                  Display name *
                </span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  required
                  maxLength={32}
                  className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#E88CA6]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                  Age *
                </span>
                <input
                  type="number"
                  min={13}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g. 24"
                  required
                  className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-[#E88CA6]"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#6F5E64]">
                <span>Username *</span>
                {isUsernameLocked && (
                  <span className="text-[9px] font-semibold text-[#9C8B91]">
                    Locked after signup
                  </span>
                )}
              </span>
              {isUsernameLocked ? (
                <div className="flex w-full items-center gap-1 rounded-2xl border border-[#EFE5E8] bg-[#F6F0F2] px-3.5 py-2.5 text-sm font-bold text-[#6E5D63]">
                  <span className="text-[#A49399]">@</span>
                  <span className="truncate">{mySummary?.username}</span>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#9C8B91]">
                      @
                    </span>
                    <input
                      value={username}
                      onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                      placeholder="ananya_breathes"
                      required
                      maxLength={20}
                      className="w-full rounded-2xl border border-[#EAE0E3] bg-white py-2.5 pl-8 pr-4 text-sm font-semibold outline-none focus:border-[#E88CA6]"
                    />
                  </div>
                  {usernameMsg && (
                    <p
                      className={`mt-1 text-[10px] font-bold ${
                        usernameState === "ok"
                          ? "text-[#248A5E]"
                          : usernameState === "taken"
                            ? "text-[#C14D6A]"
                            : "text-[#95848A]"
                      }`}
                    >
                      {usernameState === "checking" ? "Checking..." : usernameMsg}
                    </p>
                  )}
                </>
              )}
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                Country *
              </span>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2.5 text-sm font-medium text-[#2C2327] outline-none focus:border-[#E88CA6]"
              >
                <option value="">Select country</option>
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.name}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                Medical condition (kept private)
              </span>
              <select
                value={medicalCondition}
                onChange={(e) => setMedicalCondition(e.target.value as MedicalConditionId)}
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2.5 text-sm font-medium text-[#2C2327] outline-none focus:border-[#E88CA6]"
              >
                {MEDICAL_CONDITIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <span className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#8B7B81]">
                <ShieldCheck className="h-3 w-3 text-[#359F73]" />
                Never shown to others — only used to suggest similar quit buddies.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                  Years smoked
                </span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step={0.5}
                  value={yearsSmoked}
                  onChange={(e) => setYearsSmoked(e.target.value)}
                  className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-sm font-medium outline-none focus:border-[#E88CA6]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                  Cigs / day
                </span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={cigsPerDay}
                  onChange={(e) => setCigsPerDay(e.target.value)}
                  className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-sm font-medium outline-none focus:border-[#E88CA6]"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                Short bio for your Circle card
              </span>
              <input
                value={friendNote}
                onChange={(e) => setFriendNote(e.target.value)}
                placeholder="Quitting in 2027 so stairs feel lighter!"
                maxLength={100}
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-sm font-medium outline-none focus:border-[#E88CA6]"
              />
            </label>

            {error && (
              <p className="rounded-xl bg-[#FDF0F3] px-3 py-2 text-xs font-bold text-[#B94664]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || usernameState === "taken"}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2C2327] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#43353B] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Finish profile &amp; enter Circle
            </button>
          </form>
        ) : user ? (
          /* 2) ALREADY SIGNED IN & PROFILE COMPLETE */
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#ECE2E5] bg-[#FAF6F7] p-3.5">
              {user.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.photoURL}
                  alt=""
                  className="h-12 w-12 rounded-full object-cover ring-2 ring-white"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFE4EC] font-display text-lg font-bold text-[#C64B72]">
                  {(mySummary?.displayName || user.displayName || "L")[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-[#2C2327]">
                  {mySummary?.displayName || user.displayName || "Oxy Buddy"}
                </p>
                <p className="truncate text-xs font-bold text-[#7D6C72]">
                  @{mySummary?.username || "buddy"}
                  {mySummary?.country ? ` · ${mySummary.country}` : ""}
                  {mySummary?.ageGroup ? ` · ${mySummary.ageGroup}` : ""}
                </p>
                <p className="truncate text-[10px] font-medium text-[#9A898F]">
                  {user.email}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F7F0] px-2.5 py-1 text-[10px] font-bold text-[#24805A]">
                <ShieldCheck className="h-3 w-3" />
                Live
              </span>
            </div>

            <button
              type="button"
              onClick={() => void openEditProfile()}
              className="w-full rounded-full border border-[#E7DDE0] bg-white py-2.5 text-xs font-bold text-[#4C3E44] transition hover:bg-[#FAF5F6]"
            >
              Edit profile, username &amp; medical info
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#EED9DF] bg-white py-3 text-xs font-bold text-[#A54865] transition hover:bg-[#FFF2F6]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        ) : !isFirebaseConfigured ? (
          /* 3) FIREBASE NOT CONFIGURED */
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E7F0FA] bg-[#F5FAFF] p-4 text-xs leading-relaxed text-[#48637F]">
              <p className="font-bold text-[#27496D]">
                Firebase is ready — just add your keys to .env.local
              </p>
            </div>
            <div className="relative rounded-2xl bg-[#2C2327] p-3.5 font-mono text-[10px] leading-relaxed text-[#F3E9EC]">
              <pre className="overflow-x-auto">{ENV_SNIPPET}</pre>
              <button
                type="button"
                onClick={copySnippet}
                className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-sans text-[10px] font-bold text-white"
              >
                {copiedEnv ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedEnv ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        ) : (
          /* 4) SIGN IN / SIGN UP WITH FULL PROFILE FIELDS ON SIGN UP */
          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#E5DADF] bg-white py-2.5 text-xs font-bold text-[#2C2327] shadow-xs transition hover:-translate-y-0.5 hover:bg-[#FCF8F9] disabled:opacity-60"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-[#EFE5E8]" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#A49399]">
                or email
              </span>
              <div className="h-px flex-1 bg-[#EFE5E8]" />
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F4ECEA] p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthTab("signup");
                  setError(null);
                }}
                className={`rounded-full py-1.5 transition ${
                  authTab === "signup" ? "bg-white text-[#2C2327] shadow-xs" : "text-[#807076]"
                }`}
              >
                Create account
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab("signin");
                  setError(null);
                }}
                className={`rounded-full py-1.5 transition ${
                  authTab === "signin" ? "bg-white text-[#2C2327] shadow-xs" : "text-[#807076]"
                }`}
              >
                Sign in
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {authTab === "signup" && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
                        Name *
                      </span>
                      <input
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        required
                        maxLength={32}
                        className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-semibold outline-none focus:border-[#E88CA6]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
                        Age *
                      </span>
                      <input
                        type="number"
                        min={13}
                        max={100}
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        placeholder="24"
                        required
                        className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-semibold outline-none focus:border-[#E88CA6]"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
                      Username *
                    </span>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#9C8B91]">
                        @
                      </span>
                      <input
                        value={username}
                        onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                        placeholder="your_handle"
                        required
                        maxLength={20}
                        className="w-full rounded-2xl border border-[#EAE0E3] bg-white py-2 pl-7 pr-3 text-xs font-semibold outline-none focus:border-[#E88CA6]"
                      />
                    </div>
                    {usernameMsg && (
                      <p
                        className={`mt-1 text-[10px] font-bold ${
                          usernameState === "ok"
                            ? "text-[#248A5E]"
                            : usernameState === "taken"
                              ? "text-[#C14D6A]"
                              : "text-[#95848A]"
                        }`}
                      >
                        {usernameState === "checking" ? "Checking..." : usernameMsg}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
                      Country *
                    </span>
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      required
                      className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-semibold text-[#2C2327] outline-none focus:border-[#E88CA6]"
                    >
                      <option value="">Select country</option>
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.name}>
                          {c.flag} {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
                        Years smoked
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        step={0.5}
                        value={yearsSmoked}
                        onChange={(e) => setYearsSmoked(e.target.value)}
                        className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-semibold outline-none focus:border-[#E88CA6]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
                        Cigs / day
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={cigsPerDay}
                        onChange={(e) => setCigsPerDay(e.target.value)}
                        className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-semibold outline-none focus:border-[#E88CA6]"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#8C7B81]">
                      Medical condition (private)
                    </span>
                    <select
                      value={medicalCondition}
                      onChange={(e) => setMedicalCondition(e.target.value as MedicalConditionId)}
                      className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-semibold text-[#2C2327] outline-none focus:border-[#E88CA6]"
                    >
                      {MEDICAL_CONDITIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A7969C]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  required
                  className="w-full rounded-2xl border border-[#EAE0E3] bg-white py-2.5 pl-10 pr-4 text-sm font-medium outline-none focus:border-[#E88CA6]"
                />
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                minLength={6}
                required
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-4 py-2.5 text-sm font-medium outline-none focus:border-[#E88CA6]"
              />

              {error && (
                <p className="rounded-xl bg-[#FDF0F3] px-3 py-2 text-xs font-bold text-[#B94664]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || (authTab === "signup" && usernameState === "taken")}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2C2327] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#43353B] disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {authTab === "signup" ? "Create Profile & Join" : "Sign in"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
