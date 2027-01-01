# oxy. — 2027 smoke-free companion

A calm, tactile quit-smoking companion featuring **Oxy**, an interactive living lung mascot, medically grounded recovery science, guided breathing resets, a daily ritual loop, an interactive progress calendar, and a **Firebase-powered Friend Circle & Stories**.

## What's Inside

- **Living Lulu Mascot**: Cursor/touch gaze tracking, soft inner bronchial glow, gentle idle waving, animated butterfly wings, rising oxygen sparkles, late-night crescent moon charm, coughing smoke rings after a slip, boopable heart/sparkle bursts, milestone wardrobe, and **live sync with guided breathing** (inhale expansion, hold glow, exhale relax).
- **Meaningful Recovery Index**: Transparent formula (`Baseline + Healing Gain − Smoke Load`), clinical **pack-years**, **4 physiological pillars** (Blood Oxygen & CO, Nicotine Clearance, Airway Relaxation, Cilia & Lung Resilience), a **forward SVG recovery projection curve**, real-world savings/packs avoided, honest slip-impact preview, and **CDC, WHO & ACS** milestones (20m → 10y).
- **Healthy Retention Loop**: Separate **Willpower XP & Levels** (never fakes physical lung health!), 3 bite-sized **Daily Ritual Quests**, **Daily Check-in** mood & craving pull tracker, **Willpower Badges**, **Trigger Pattern Insights**, and a **Guided Breathing Studio** (`Calm 4-2-6`, `Deep 4-7-8`, `Box 4-4-4-4`) with optional soft Web Audio chimes.
- **Interactive Progress Calendar**: Full **Month View** with day inspection, micro-dots for wins/breaths/cheers, monthly stats strip, plus a **12-Month Year Mosaic** heatmap.
- **Navigation Shell**: Clean, airy **Home** screen with a 5-tab menu (**Home**, **Recovery**, **Calendar**, **Circle**, **Journal**) — floating frosted bottom dock on mobile and sleek left rail on desktop.
- **Firebase Auth & Live Friend Circle**: Google + Email/Password sign-in, real-time Firestore cloud sync, unique 6-character buddy invite codes, live connected-friend Lulu cards, real-time Cheers & Cheer Wall, plus a zero-setup local JSON fallback (`data/status.json` or Vercel Blob) and `/friends` cheer link.

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Friends read-only cheer view is at [http://localhost:3000/friends](http://localhost:3000/friends).

## Enabling Firebase Auth & Live Friend Circle

1. Create a free project at [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication** → **Google** and **Email/Password**.
3. Create a **Firestore Database** and paste the rules from [`firestore.rules`](./firestore.rules) into **Firestore → Rules**.
4. Copy `.env.example` to `.env.local` and fill in your `NEXT_PUBLIC_FIREBASE_*` keys:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

5. Restart `npm run dev` (or add the same env vars in Vercel) and click **Sync / Connect Firebase** inside the app!

> Even without Firebase keys, every feature (Lulu, breathing studio, recovery curve, calendar, journal, daily quests, and `/friends` cheer link) works immediately using `data/status.json` locally or Vercel Blob in production.
