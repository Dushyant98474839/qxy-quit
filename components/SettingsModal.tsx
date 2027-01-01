"use client";

import { useEffect, useState } from "react";
import { User } from "firebase/auth";
import {
  Cloud,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  checkUsernameAvailable,
  COUNTRY_OPTIONS,
  guessDefaultCountry,
  loadPrivateProfile,
  MEDICAL_CONDITIONS,
  normalizeUsername,
} from "@/lib/firebase/service";
import {
  CurrencyCode,
  FriendSummary,
  MedicalConditionId,
  PublicStatusResponse,
} from "@/lib/types";

interface SettingsModalProps {
  status: PublicStatusResponse;
  fbUser: User | null;
  fbSummary: FriendSummary | null;
  isFirebaseUser: boolean;
  onClose: () => void;
  onSaveProfile: (payload: Record<string, unknown>) => Promise<void>;
  onReset: () => Promise<void>;
  onOpenAuth: () => void;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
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

export function SettingsModal({
  status,
  fbUser,
  fbSummary,
  isFirebaseUser,
  onClose,
  onSaveProfile,
  onReset,
  onOpenAuth,
  onSignOut,
  onDeleteAccount,
}: SettingsModalProps) {
  const [name, setName] = useState(status.profile.name);
  const [username, setUsername] = useState(fbSummary?.username ?? "");
  const [age, setAge] = useState("");
  const [country, setCountry] = useState(fbSummary?.country || guessDefaultCountry());
  const [medicalCondition, setMedicalCondition] = useState<MedicalConditionId>("none");

  const [yearsSmoked, setYearsSmoked] = useState(String(status.profile.yearsSmoked));
  const [quitStartLocal, setQuitStartLocal] = useState(() =>
    toDateInput(status.profile.quitStartDate)
  );
  const [baselineCigsPerDay, setBaselineCigsPerDay] = useState(
    String(status.profile.baselineCigsPerDay)
  );
  const initialPricePerCig =
    status.profile.cigsPerPack > 0
      ? Math.round((status.profile.pricePerPack / status.profile.cigsPerPack) * 100) / 100
      : status.profile.pricePerPack;
  const [pricePerCig, setPricePerCig] = useState(String(initialPricePerCig));
  const [currency, setCurrency] = useState<CurrencyCode>(status.profile.currency);
  const [friendNote, setFriendNote] = useState(status.profile.friendNote);

  const [newOwnerPin, setNewOwnerPin] = useState("");
  const [newFriendsPasscode, setNewFriendsPasscode] = useState("");
  const [clearFriendsPass, setClearFriendsPass] = useState(false);

  const [usernameState, setUsernameState] = useState<"idle" | "checking" | "ok" | "taken">("idle");
  const [usernameMsg, setUsernameMsg] = useState<string | null>(null);
  const [loadingPrivate, setLoadingPrivate] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState("");

  const isUsernameLocked = Boolean(
    isFirebaseUser && fbSummary?.profileComplete && fbSummary?.username
  );

  // Sync baseline fields whenever status updates
  useEffect(() => {
    setName(status.profile.name);
    setYearsSmoked(String(status.profile.yearsSmoked));
    setQuitStartLocal(toDateInput(status.profile.quitStartDate));
    setBaselineCigsPerDay(String(status.profile.baselineCigsPerDay));
    const nextPerCig =
      status.profile.cigsPerPack > 0
        ? Math.round((status.profile.pricePerPack / status.profile.cigsPerPack) * 100) / 100
        : status.profile.pricePerPack;
    setPricePerCig(String(nextPerCig));
    setCurrency(status.profile.currency);
    setFriendNote(status.profile.friendNote);
  }, [status.profile]);

  // Sync public Circle fields & load private age/medicalCondition directly from Firestore
  useEffect(() => {
    if (!fbUser) return;
    setUsername(fbSummary?.username ?? "");
    setCountry(fbSummary?.country || guessDefaultCountry());
    setLoadingPrivate(true);
    void loadPrivateProfile(fbUser.uid)
      .then((priv) => {
        if (priv.age !== null) setAge(String(priv.age));
        setMedicalCondition(priv.medicalCondition);
      })
      .catch(() => {})
      .finally(() => setLoadingPrivate(false));
  }, [fbUser, fbSummary?.username, fbSummary?.country]);

  // Live debounced username uniqueness check (only when username is not yet locked)
  useEffect(() => {
    if (!fbUser || isUsernameLocked) {
      setUsernameState("idle");
      setUsernameMsg(null);
      return;
    }
    const norm = normalizeUsername(username);
    if (!norm) {
      setUsernameState("idle");
      setUsernameMsg(null);
      return;
    }
    if (norm === fbSummary?.username) {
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
        const res = await checkUsernameAvailable(norm, fbUser.uid);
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
  }, [username, fbUser, fbSummary?.username, isUsernameLocked]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const safePerCig = Math.max(0, Number(pricePerCig) || 0);
      const parsedStart = new Date(`${quitStartLocal}T00:00:00`);
      const payload: Record<string, unknown> = {
        name,
        yearsSmoked: Number(yearsSmoked) || 0,
        baselineCigsPerDay: Number(baselineCigsPerDay) || 1,
        pricePerPack: safePerCig,
        cigsPerPack: 1,
        currency,
        friendNote,
      };
      if (Number.isFinite(parsedStart.getTime())) {
        payload.quitStartDate = new Date(
          Math.min(parsedStart.getTime(), Date.now())
        ).toISOString();
      }
      if (isFirebaseUser) {
        const norm = normalizeUsername(username);
        if (norm.length < 3) throw new Error("Pick a username with at least 3 characters.");
        if (usernameState === "taken") throw new Error(usernameMsg || "Username already taken.");
        const parsedAge = Number(age);
        if (!Number.isFinite(parsedAge) || parsedAge < 13 || parsedAge > 100) {
          throw new Error("Please enter a valid age (13–100).");
        }
        if (!country.trim()) throw new Error("Please select your country.");

        payload.username = norm;
        payload.age = parsedAge;
        payload.country = country;
        payload.medicalCondition = medicalCondition;
      } else {
        if (newOwnerPin.trim()) payload.newOwnerPin = newOwnerPin.trim();
        if (clearFriendsPass) payload.newFriendsPasscode = null;
        else if (newFriendsPasscode.trim()) payload.newFriendsPasscode = newFriendsPasscode.trim();
      }
      await onSaveProfile(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    setError(null);
    try {
      await onReset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteText.trim().toUpperCase() !== "DELETE") return;
    setSaving(true);
    setError(null);
    try {
      await onDeleteAccount();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B1F]/35 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="animate-modal-in max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[32px] border border-white/90 bg-[#FFFDFC] p-6 shadow-[0_24px_70px_-20px_rgba(40,24,32,0.32)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#2C2327]">
              Settings &amp; Profile
            </h2>
            <p className="text-xs font-medium text-[#827278]">
              Everything in one place — saved straight to your DB
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EEEC] text-[#7A6A70] transition hover:bg-[#EBE0DD]"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Account status bar (compact — no extra "Edit profile" hop!) */}
        <div className="mb-4 rounded-2xl border border-[#EAE0E4] bg-[#FAF6F7] p-3">
          {fbUser ? (
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {fbUser.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={fbUser.photoURL}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-white"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFE4EC] font-display text-sm font-bold text-[#C64B72]">
                    {(name || fbUser.displayName || "L")[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-[#2C2327]">
                    {fbUser.email}
                  </p>
                  <p className="inline-flex items-center gap-1 text-[10px] font-bold text-[#24805A]">
                    <ShieldCheck className="h-3 w-3" />
                    Synced to Firebase
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onSignOut();
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                disabled={saving}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#EED9DF] bg-white px-3 py-1.5 text-[10px] font-bold text-[#A54865] transition hover:bg-[#FFF2F6]"
              >
                <LogOut className="h-3 w-3" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF6FD] text-[#3E82C4]">
                  <Cloud className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-[#2C2327]">
                    Cloud Sync &amp; Circle
                  </p>
                  <p className="truncate text-[10px] font-medium text-[#7F6F75]">
                    Sign in to sync across devices &amp; add friends
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="shrink-0 rounded-full bg-[#2C2327] px-3.5 py-2 text-[11px] font-bold text-white transition hover:bg-[#43353B]"
              >
                Sign in
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3.5">
          {/* Core Identity Fields */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                Your name
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-sm font-semibold outline-none focus:border-[#E88CA6]"
                maxLength={32}
              />
            </label>

            {isFirebaseUser ? (
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                  Age {loadingPrivate ? "…" : ""}
                </span>
                <input
                  type="number"
                  min={13}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="24"
                  required
                  className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-sm font-semibold outline-none focus:border-[#E88CA6]"
                />
              </label>
            ) : (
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
                  className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-sm font-semibold outline-none focus:border-[#E88CA6]"
                />
              </label>
            )}
          </div>

          {/* Direct Firebase Profile Fields right inside Settings */}
          {isFirebaseUser && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#6F5E64]">
                    <span>Username</span>
                    {isUsernameLocked && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-[#9C8B91]">
                        <Lock className="h-2.5 w-2.5" />
                        Locked
                      </span>
                    )}
                  </span>
                  {isUsernameLocked ? (
                    <div className="flex w-full items-center gap-1 rounded-2xl border border-[#EFE5E8] bg-[#F6F0F2] px-3 py-2 text-xs font-bold text-[#6E5D63]">
                      <span className="text-[#A49399]">@</span>
                      <span className="truncate">{fbSummary?.username}</span>
                    </div>
                  ) : (
                    <>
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
                    </>
                  )}
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                    Country
                  </span>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    required
                    className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3 py-2 text-xs font-semibold text-[#2C2327] outline-none focus:border-[#E88CA6]"
                  >
                    <option value="">Select country</option>
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.name}>
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
                  Medical condition (kept private)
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

          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-[#6F5E64]">
              Quit started
            </span>
            <input
              type="date"
              value={quitStartLocal}
              max={toDateInput(new Date().toISOString())}
              onChange={(e) => setQuitStartLocal(e.target.value)}
              className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-xs font-semibold text-[#2C2327] outline-none focus:border-[#E88CA6]"
            />
          </label>

          {/* Smoking History & Cost Baseline */}
          <div className={`grid gap-2.5 ${isFirebaseUser ? "grid-cols-3" : "grid-cols-2"}`}>
            {isFirebaseUser && (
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
            )}
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold text-[#6F5E64]">
                Cigs / day
              </span>
              <input
                type="number"
                min={1}
                max={60}
                value={baselineCigsPerDay}
                onChange={(e) => setBaselineCigsPerDay(e.target.value)}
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

          <p className="rounded-xl bg-[#F8F1F3] px-3 py-2 text-[11px] font-medium text-[#726067]">
            Exposure estimate:{" "}
            <strong className="text-[#2C2327]">
              {(((Number(baselineCigsPerDay) || 0) / 20) * (Number(yearsSmoked) || 0)).toFixed(1)} pack-years
            </strong>{" "}
            ({yearsSmoked || 0} yrs × {baselineCigsPerDay || 0}/day)
          </p>

          <div className="flex flex-wrap gap-1.5">
            {CURRENCIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setCurrency(c.code)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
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
              Bio note for friends &amp; Circle
            </span>
            <input
              value={friendNote}
              onChange={(e) => setFriendNote(e.target.value)}
              className="w-full rounded-2xl border border-[#EAE0E3] bg-white px-3.5 py-2 text-sm font-medium outline-none focus:border-[#E88CA6]"
              maxLength={100}
              placeholder="Rooting for my softer 2027 lungs!"
            />
          </label>

          {/* Local PIN Controls */}
          {!isFirebaseUser && (
            <div className="space-y-2.5 rounded-2xl bg-[#F8F2F1] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#6E5B61]">
                <Lock className="h-3.5 w-3.5" />
                Local Access &amp; PIN
              </div>
              <input
                type="password"
                value={newOwnerPin}
                onChange={(e) => setNewOwnerPin(e.target.value)}
                placeholder={
                  status.authState.hasOwnerPin
                    ? "New owner PIN (leave blank to keep)"
                    : "Optional owner PIN"
                }
                className="w-full rounded-xl border border-[#E9DCE0] bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#E88CA6]"
              />
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={newFriendsPasscode}
                  onChange={(e) => {
                    setNewFriendsPasscode(e.target.value);
                    setClearFriendsPass(false);
                  }}
                  placeholder={
                    status.authState.hasFriendsPasscode
                      ? "New friends passcode (optional)"
                      : "Optional friends passcode"
                  }
                  className="w-full rounded-xl border border-[#E9DCE0] bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#E88CA6]"
                />
                {status.authState.hasFriendsPasscode && (
                  <button
                    type="button"
                    onClick={() => setClearFriendsPass((v) => !v)}
                    className={`shrink-0 rounded-xl px-2.5 py-2 text-[11px] font-bold transition ${
                      clearFriendsPass
                        ? "bg-[#E2859A] text-white"
                        : "bg-white text-[#7A6A70]"
                    }`}
                  >
                    {clearFriendsPass ? "Removing" : "Clear"}
                  </button>
                )}
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-[#FDF0F3] px-3 py-2 text-xs font-bold text-[#B3425C]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#A58F96] transition hover:text-[#C55B75]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset logs
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded-full bg-[#DC6080] px-3 py-1 text-xs font-bold text-white"
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-xs font-bold text-[#8C7E83]"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={saving || usernameState === "taken"}
              className="rounded-full bg-[#2C2327] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#43353B] disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>

        {/* Quiet Danger Zone: Delete Account */}
        {isFirebaseUser && (
          <div className="mt-5 border-t border-[#F0E5E8] pt-4">
            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(true);
                  setDeleteText("");
                  setError(null);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#F0D5DD] py-2 text-[11px] font-bold text-[#B34766] transition hover:bg-[#FFF2F6]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete account
              </button>
            ) : (
              <div className="space-y-2.5 rounded-2xl border border-[#F0CDD8] bg-[#FFF5F8] p-3.5">
                <p className="text-[11px] font-bold text-[#8E2F4B]">
                  Permanently delete your account?
                </p>
                <p className="text-[10px] font-medium leading-relaxed text-[#7E4C5C]">
                  This removes your profile, logs, stories, cheers, and friend links from Firebase.
                  Type <strong>DELETE</strong> to confirm.
                </p>
                <input
                  value={deleteText}
                  onChange={(e) => setDeleteText(e.target.value)}
                  placeholder="Type DELETE"
                  className="w-full rounded-xl border border-[#EBCAD5] bg-white px-3 py-2 text-xs font-bold tracking-wider outline-none focus:border-[#C94469]"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(false);
                      setDeleteText("");
                    }}
                    className="rounded-full px-3 py-1.5 text-[11px] font-bold text-[#7A6970]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving || deleteText.trim().toUpperCase() !== "DELETE"}
                    onClick={() => void handleDeleteAccount()}
                    className="rounded-full bg-[#C43E63] px-4 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#AA3253] disabled:opacity-45"
                  >
                    {saving ? "Deleting..." : "Confirm delete"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
