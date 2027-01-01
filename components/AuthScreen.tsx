"use client";

import { useState } from "react";
import { Loader2, Lock, Mail } from "lucide-react";
import {
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "@/lib/firebase/service";
import { MiniLungAvatar } from "./LungMascot";

interface AuthScreenProps {
  onSuccess?: (msg: string) => void;
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogle() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      onSuccess?.("Signed in with Google!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace("Firebase: ", "").replace(/\(auth\/.*\)\.?/, "").trim()
          : "Could not sign in with Google."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "signup" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        await signUpWithEmail("", email, password);
        onSuccess?.("Account created! Let's finish your profile.");
      } else {
        await signInWithEmail(email, password);
        onSuccess?.("Welcome back!");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace("Firebase: ", "").replace(/\(auth\/.*\)\.?/, "").trim()
          : "Authentication failed."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      className="relative flex min-h-screen items-center justify-center overflow-hidden p-4 sm:p-6"
      style={{
        background:
          "radial-gradient(circle at 18% 18%, rgba(255, 192, 210, 0.34) 0%, transparent 45%), radial-gradient(circle at 82% 80%, rgba(168, 232, 200, 0.32) 0%, transparent 48%), linear-gradient(160deg, #FFF8F6 0%, #F4FBF6 100%)",
      }}
    >
      <div className="grain-overlay" />

      <div className="glass-card animate-modal-in relative z-10 w-full max-w-[420px] rounded-[36px] p-7 sm:p-8">
        {/* Cute Oxy Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 lulu-float-slow">
            <MiniLungAvatar stageId="rosy" size={64} />
          </div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#2C2327]">
              oxy.
            </h1>
            <span className="rounded-full bg-[#C94A6D] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
              2027
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-[#7C6B72]">
            {mode === "login"
              ? "Welcome back — your lungs missed you."
              : "Create your account to start breathing lighter."}
          </p>
        </div>

        {/* Classic Login / Sign Up Switcher */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-[#F3EAE8] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-full py-2 transition ${
              mode === "login"
                ? "bg-white text-[#2C2327] shadow-xs"
                : "text-[#807076] hover:text-[#3B3135]"
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-full py-2 transition ${
              mode === "signup"
                ? "bg-white text-[#2C2327] shadow-xs"
                : "text-[#807076] hover:text-[#3B3135]"
            }`}
          >
            Sign up
          </button>
        </div>

        {/* Google Button */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#E5DADF] bg-white py-3 text-xs font-bold text-[#2C2327] shadow-xs transition hover:-translate-y-0.5 hover:bg-[#FCF8F9] disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#EFE5E8]" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#A49399]">
            or email
          </span>
          <div className="h-px flex-1 bg-[#EFE5E8]" />
        </div>

        {/* Classic Email / Password Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A7969C]" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              required
              autoComplete="email"
              className="w-full rounded-2xl border border-[#EAE0E3] bg-white py-3 pl-10 pr-4 text-sm font-medium outline-none focus:border-[#E88CA6]"
            />
          </div>

          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A7969C]" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              minLength={6}
              required
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className="w-full rounded-2xl border border-[#EAE0E3] bg-white py-3 pl-10 pr-4 text-sm font-medium outline-none focus:border-[#E88CA6]"
            />
          </div>

          {mode === "signup" && (
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A7969C]" />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password"
                minLength={6}
                required
                autoComplete="new-password"
                className="w-full rounded-2xl border border-[#EAE0E3] bg-white py-3 pl-10 pr-4 text-sm font-medium outline-none focus:border-[#E88CA6]"
              />
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-[#FDF0F3] px-3 py-2 text-xs font-bold text-[#B94664]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2C2327] py-3.5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#43353B] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] font-medium text-[#8B7A80]">
          {mode === "login" ? (
            <>
              New here?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                className="font-bold text-[#2C2327] underline decoration-dotted"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className="font-bold text-[#2C2327] underline decoration-dotted"
              >
                Log in
              </button>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
