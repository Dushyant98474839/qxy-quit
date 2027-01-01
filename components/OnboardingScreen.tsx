"use client";

import { useEffect, useState } from "react";
import { User } from "firebase/auth";
import { Loader2, LogOut, ShieldCheck, Sparkles } from "lucide-react";
import {
  checkUsernameAvailable,
  completeUserOnboarding,
  COUNTRY_OPTIONS,
  guessDefaultCountry,
  MEDICAL_CONDITIONS,
  normalizeUsername,
  signOutUser,
} from "@/lib/firebase/service";
import {
  CurrencyCode,
  FriendSummary,
  MedicalConditionId,
  QuitStatusData,
} from "@/lib/types";
import { MiniLungAvatar } from "./LungMascot";

interface OnboardingScreenProps {
  user: User;
  currentData: QuitStatusData;
  onComplete: (data: QuitStatusData, summary: FriendSummary) => void;
}

const CURRENCIES: { code: CurrencyCode; label: string }[] = [
  { code: "INR", label: "₹ INR" },
  { code: "USD", label: "$ USD" },
  { code: "EUR", label: "€ EUR" },
  { code: "GBP", label: "£ GBP" },
];

function toDateInput(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return toDateInput(new Date().toISOString());
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function OnboardingScreen({
  user,
  currentData,
  onComplete,
}: OnboardingScreenProps) {
  const [displayName, setDisplayName] = useState(
    currentData.profile.name && currentData.profile.name !== "Me"
      ? currentData.profile.name
      : user.displayName || ""
  );
  const [username, setUsername] = useState(
    normalizeUsername(user.displayName || user.email?.split("@")[0] || "")
  );
  const [age, setAge] = useState("");
  const [country, setCountry] = useState(() => guessDefaultCountry());
  const [medicalCondition, setMedicalCondition] = useState<MedicalConditionId>("none");
  const [quitStartLocal, setQuitStartLocal] = useState(() =>
    toDateInput(currentData.profile.quitStartDate || new Date().toISOString())
  );
  const [yearsSmoked, setYearsSmoked] = useState(String(currentData.profile.yearsSmoked ?? 3));
  const [cigsPerDay, setCigsPerDay] = useState(String(currentData.profile.baselineCigsPerDay ?? 8));
  const initialPricePerCig =
    currentData.profile.cigsPerPack > 0
      ? Math.round((currentData.profile.pricePerPack / currentData.profile.cigsPerPack) * 100) / 100
      : 18;
  const [pricePerCig, setPricePerCig] = useState(String(initialPricePerCig));
  const [currency, setCurrency] = useState<CurrencyCode>(currentData.profile.currency ?? "INR");
  const [friendNote, setFriendNote] = useState("");

  const [usernameState, setUsernameState] = useState<"idle" | "checking" | "ok" | "taken">("idle");
  const [usernameMsg, setUsernameMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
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
        const res = await checkUsernameAvailable(norm, user.uid);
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
  }, [username, user.uid]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const norm = normalizeUsername(username);
    if (displayName.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }
    if (norm.length < 3) {
      setError("Pick a username with at least 3 characters.");
      return;
    }
    if (usernameState === "taken") {
      setError(usernameMsg || "Please choose another username.");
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

    const parsedStart = new Date(`${quitStartLocal}T00:00:00`);
    const safeQuitStartIso = Number.isFinite(parsedStart.getTime())
      ? new Date(Math.min(parsedStart.getTime(), Date.now())).toISOString()
      : new Date().toISOString();

    setBusy(true);
    try {
      const prepared: QuitStatusData = {
        ...currentData,
        profile: {
          ...currentData.profile,
          name: displayName.trim().slice(0, 32),
          quitStartDate: safeQuitStartIso,
          yearsSmoked: Math.max(0, Math.min(40, Number(yearsSmoked) || 0)),
          baselineCigsPerDay: Math.max(1, Math.min(60, Math.round(Number(cigsPerDay) || 1))),
          pricePerPack: Math.max(0, Number(pricePerCig) || 0),
          cigsPerPack: 1,
          currency,
          friendNote:
            friendNote.trim().slice(0, 100) ||
            currentData.profile.friendNote ||
            "Rooting for softer, healthier 2027 lungs!",
        },
      };

      const { data, summary } = await completeUserOnboarding(
        user,
        {
          displayName: prepared.profile.name,
          username: norm,
          age: parsedAge,
          country,
          medicalCondition,
          yearsSmoked: prepared.profile.yearsSmoked,
          baselineCigsPerDay: prepared.profile.baselineCigsPerDay,
          friendNote: prepared.profile.friendNote,
        },
        prepared
      );
      onComplete(data, summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 sm:p-6"
      style={{
        background:
          "radial-gradient(circle at 18% 15%, rgba(255, 192, 210, 0.32) 0%, transparent 45%), radial-gradient(circle at 82% 85%, rgba(168, 232, 200, 0.32) 0%, transparent 48%), linear-gradient(160deg, #FFF8F6 0%, #F4FBF6 100%)",
      }}
    >
      <div className="grain-overlay" />

      <div className="glass-card animate-modal-in relative z-10 w-full max-w-[480px] rounded-[36px] p-6 sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <MiniLungAvatar stageId="clearing" size={50} />
            <div>
              <h1 className="font-display text-2xl font-semibold leading-tight text-[#2C2327]">
                Complete your profile
              </h1>
              <p className="text-xs font-medium text-[#7C6B72]">
                Takes 20 seconds · saved safely to your account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F5EEEC] px-3 py-1.5 text-[10px] font-bold text-[#7A6A70] hover:bg-[#EBE0DD]"
          >
            <LogOut className="h-3 w-3" />
            Sign out
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                Your name *
              </span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Ananya"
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
              <span className="text-[10px] font-medium text-[#9A898F]">
                Permanent after saving
              </span>
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#9C8B91]">
                @
              </span>
              <input
                value={username}
                onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                placeholder="your_unique_handle"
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
                {usernameState === "checking" ? "Checking availability..." : usernameMsg}
              </p>
            )}
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                Medical condition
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
            </label>
          </div>

          <p className="-mt-1 flex items-center gap-1 text-[10px] font-medium text-[#8B7B81]">
            <ShieldCheck className="h-3 w-3 shrink-0 text-[#359F73]" />
            Exact age &amp; medical condition stay strictly private.
          </p>

          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
              When did you start quitting?
            </span>
            <input
              type="date"
              value={quitStartLocal}
              max={toDateInput(new Date().toISOString())}
              onChange={(e) => setQuitStartLocal(e.target.value)}
              className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2.5 text-sm font-medium text-[#2C2327] outline-none focus:border-[#E88CA6]"
            />
            <span className="mt-1 block text-[10px] font-medium text-[#8B7B81]">
              Used to calculate your streak, total saved, and lung recovery.
            </span>
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold text-[#6F5E64]">
                Years smoked
              </span>
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={yearsSmoked}
                onChange={(e) => setYearsSmoked(e.target.value)}
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#E88CA6]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold text-[#6F5E64]">
                Cigs / day
              </span>
              <input
                type="number"
                min={1}
                max={60}
                value={cigsPerDay}
                onChange={(e) => setCigsPerDay(e.target.value)}
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#E88CA6]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold text-[#6F5E64]">
                Price / cig
              </span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={pricePerCig}
                onChange={(e) => setPricePerCig(e.target.value)}
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-[#E88CA6]"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CURRENCIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setCurrency(c.code)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  currency === c.code
                    ? "bg-[#2C2327] text-white"
                    : "bg-[#F5EEEC] text-[#7A6A70] hover:bg-[#EADDE0]"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
              Short bio for your Circle card (optional)
            </span>
            <input
              value={friendNote}
              onChange={(e) => setFriendNote(e.target.value)}
              placeholder="Quitting in 2027 so breathing feels effortless!"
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
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2C2327] py-3.5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#43353B] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Save profile &amp; start
          </button>
        </form>
      </div>
    </main>
  );
}
