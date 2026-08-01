# 🎸 GuitarFlow

**AI-powered guitar learning platform** — interactive chords, progression training, tuner, metronome, songs, ear training, and smart practice coaching in a premium dark UI.

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you'll land on the sign-in page. Create an account (stored locally, see below) or continue as a guest.

## Authentication

Real, self-contained auth with zero external services:

- **Accounts** live in a local SQLite database (`.data/guitarflow.db`, via Node's built-in `node:sqlite` driver) with **scrypt-hashed passwords** (per-user salt, timing-safe comparison).
- **Sessions** are stateless JWTs (`jose`, HS256) in an httpOnly cookie, verified by edge middleware that protects every route and API (except `/login`, `/register`, `/api/auth/*`).
- **Guest mode** gives full app access with progress kept in the browser.
- **Per-user data**: practice history, settings, and ear-training stats are scoped per account (localStorage keys keyed by user id), so accounts on the same machine don't share streaks.
- **Rate limiting** on login/register (in-memory; per-instance).

Endpoints: `POST /api/auth/register · login · logout · guest`, `GET /api/auth/me`.

Set `AUTH_SECRET` in production (see `.env.example`); development uses a built-in fallback. To move to Postgres later, swap `src/lib/server/db.ts` — the repositories in `users.ts` are the only consumers.

## Features

| Area | What you get |
| --- | --- |
| **Dashboard** | Streaks, daily goal progress, weekly chart, continue-learning, achievements preview |
| **Chord Library** | Hundreds of chords (12 roots × 21 qualities), interactive SVG diagrams, audio, alternative voicings, common mistakes, related chords, neck map |
| **Progression Trainer** | The flagship: pick chords, auto/manual/random/reverse/shuffle modes, 2–8s tempo, voice countdown, next-chord preview, chord audio |
| **Tuner** | Microphone pitch detection (autocorrelation), needle gauge with cents, string-by-string or auto mode, 440/442 Hz reference |
| **Metronome** | 30–240 BPM, 2/4–6/8 signatures, subdivisions, accents, tap tempo, three sound themes, drift-free scheduling |
| **Song Library** | Public-domain classics with chords over lyrics, transpose, capo suggestions, auto-scroll, section practice |
| **Scales** | 12 scale types across the full neck, notes/intervals view, audio playback |
| **Fretboard Explorer** | Click any fret to hear and identify notes, interval training modes |
| **Ear Training** | Interval, chord-quality, and progression recognition games with difficulty levels |
| **Analytics** | Practice heatmap calendar, time-by-activity, chord mastery, weak spots |
| **Achievements** | 20 unlockable achievements across bronze/silver/gold tiers |
| **AI YouTube Sync** | Karaoke-style chord timeline under any YouTube video (demo analyzer included; production pipeline plugs into `/api/analyze`) |
| **AI Chord Detection** | Real in-browser DSP: FFT → chromagram → chord template matching on uploaded audio or mic recordings |
| **AI Practice Coach** | Rule-based coaching over your real practice data: weak spots, balance, weekly plan |

## Tech stack

- **Next.js 15** (App Router) · **React 19** · **TypeScript** (strict)
- **Tailwind CSS v4** design tokens + glassmorphism
- **Framer Motion** animations
- **Zustand** (persisted) for practice history & settings
- **Tone.js** / Web Audio API for all sound

## Architecture notes

- `src/lib/music/` — the music theory engine (pitch classes, chord formulas, voicing database with curated open chords + movable barre shapes, scales, keys, transposition, capo logic). Everything renders from this single source of truth.
- `src/lib/audio/engine.ts` — all playback goes through one Tone.js wrapper so volume/reference-pitch settings apply globally.
- `src/store/practice.ts` — every feature logs `PracticeSession`s here; dashboard, analytics, achievements, and the AI coach all derive from the same data.
- `src/app/api/analyze/route.ts` — the YouTube analysis endpoint currently returns a deterministic demo timeline; swap in a real audio pipeline (yt-dlp + chromagram/HMM or a hosted model) without touching the UI.
- All progress is stored locally (localStorage). No account required.

## Scripts

```bash
npm run dev        # dev server
npm run build      # production build
npm run start      # serve production build
npm run typecheck  # tsc --noEmit
```
