"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { Database, Eye, LogOut, Target, Trash2, User, Volume2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Button, Card, PageHeader, Segmented, Slider, Toggle } from "@/components/ui";
import { useSettingsStore } from "@/store/settings";
import { usePracticeStore } from "@/store/practice";
import { ensureAudio, playChordMidi, setMasterVolume } from "@/lib/audio/engine";
import { useMounted } from "@/components/dashboard/useMounted";
import { userScopedStorage } from "@/lib/user-storage";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------

function Section({
  icon: Icon,
  title,
  description,
  danger = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn(danger && "border-danger/25")}>
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            "grid h-8 w-8 place-items-center rounded-lg",
            danger ? "bg-danger/15 text-danger" : "bg-primary/15 text-primary-soft"
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold">{title}</h2>
          {description && <p className="text-xs text-ink-faint">{description}</p>}
        </div>
      </div>
      <div className="mt-2 divide-y divide-border">{children}</div>
    </Card>
  );
}

function Row({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-4 last:pb-1">
      <div className="min-w-0 max-w-sm">
        <div className="text-sm font-semibold text-ink">{label}</div>
        {description && <div className="mt-0.5 text-xs leading-relaxed text-ink-faint">{description}</div>}
      </div>
      <div className="flex items-center gap-3">{children}</div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div aria-hidden className="animate-pulse space-y-4">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="h-40 rounded-card bg-white/5" />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

function DangerZone() {
  const [confirming, setConfirming] = useState(false);

  function resetAll() {
    usePracticeStore.persist.clearStorage();
    // Feature-local progress stores (lifetime ear-training stats) go too —
    // through the same user-scoped adapter so the right account's data clears.
    try {
      userScopedStorage.removeItem("guitarflow-ear-training");
    } catch {
      // localStorage unavailable — nothing more to clear.
    }
    window.location.reload();
  }

  return (
    <Row
      label="Reset all progress"
      description="Permanently deletes every practice session, chord mastery record, bookmark, and note on this device. This cannot be undone."
    >
      <AnimatePresence mode="wait" initial={false}>
        {confirming ? (
          <motion.div
            key="confirm"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.15 }}
            className="flex flex-wrap items-center gap-2"
          >
            <span className="text-xs font-semibold text-danger">Are you sure?</span>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} aria-label="Cancel reset">
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={resetAll} aria-label="Confirm and delete all progress">
              <Trash2 className="h-3.5 w-3.5" />
              Yes, delete everything
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key="arm"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.15 }}
          >
            <Button variant="danger" size="sm" onClick={() => setConfirming(true)} aria-label="Reset all progress">
              <Trash2 className="h-3.5 w-3.5" />
              Reset all progress
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Row>
  );
}

// ---------------------------------------------------------------------------

function AccountRow() {
  const { user, isGuest, loading, logout } = useAuth();
  if (loading) {
    return (
      <Row label="Account" description="Checking your session…">
        <span className="h-8 w-32 animate-pulse rounded-lg bg-white/5" aria-hidden />
      </Row>
    );
  }
  if (user) {
    return (
      <Row label="Account" description={`Signed in as ${user.email}`}>
        <Button variant="secondary" size="sm" onClick={() => void logout()} aria-label="Sign out">
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </Button>
      </Row>
    );
  }
  return (
    <Row
      label="Account"
      description={
        isGuest
          ? "Guest session — progress lives in this browser only."
          : "Not signed in."
      }
    >
      <Link href="/register">
        <Button variant="primary" size="sm">
          Create a free account
        </Button>
      </Link>
    </Row>
  );
}

// ---------------------------------------------------------------------------

export default function SettingsPage() {
  const mounted = useMounted();

  const a4 = useSettingsStore((s) => s.a4);
  const volume = useSettingsStore((s) => s.volume);
  const voiceCount = useSettingsStore((s) => s.voiceCount);
  const autoPlayChords = useSettingsStore((s) => s.autoPlayChords);
  const leftHanded = useSettingsStore((s) => s.leftHanded);
  const showNoteNames = useSettingsStore((s) => s.showNoteNames);
  const userName = useSettingsStore((s) => s.userName);
  const setA4 = useSettingsStore((s) => s.setA4);
  const setVolume = useSettingsStore((s) => s.setVolume);
  const setVoiceCount = useSettingsStore((s) => s.setVoiceCount);
  const setAutoPlayChords = useSettingsStore((s) => s.setAutoPlayChords);
  const setLeftHanded = useSettingsStore((s) => s.setLeftHanded);
  const setShowNoteNames = useSettingsStore((s) => s.setShowNoteNames);
  const setUserName = useSettingsStore((s) => s.setUserName);

  const dailyGoalMin = usePracticeStore((s) => s.dailyGoalMin);
  const setDailyGoal = usePracticeStore((s) => s.setDailyGoal);

  function handleVolumeChange(v: number) {
    setVolume(v);
    setMasterVolume(v); // live-adjusts if the audio engine is already running
  }

  async function previewVolume() {
    await ensureAudio();
    setMasterVolume(volume);
    await playChordMidi([40, 47, 52, 56, 59, 64], { strumMs: 24, durationSec: 1.2 }); // open E major
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Tune GuitarFlow to the way you play — audio, display, and practice preferences."
      />

      {!mounted ? (
        <SettingsSkeleton />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="max-w-3xl space-y-4"
        >
          <Section icon={User} title="Profile" description="Your account and how GuitarFlow greets you.">
            <AccountRow />
            <Row label="Display name" description="Overrides your account name on the dashboard greeting.">
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Your name"
                maxLength={24}
                aria-label="Display name"
                className="h-10 w-52 rounded-xl border border-border bg-white/5 px-3 text-sm text-ink placeholder:text-ink-faint transition-colors focus:border-primary/50"
              />
            </Row>
          </Section>

          <Section icon={Volume2} title="Audio" description="Playback and reference pitch.">
            <Row label="Master volume" description="Volume for chords, clicks, and every generated sound.">
              <Slider
                value={volume}
                min={0}
                max={1}
                step={0.05}
                onChange={handleVolumeChange}
                label="Master volume"
                className="w-36 sm:w-44"
              />
              <span className="w-10 text-right text-xs tabular-nums text-ink-soft">
                {Math.round(volume * 100)}%
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void previewVolume()}
                aria-label="Play a test chord at the current volume"
              >
                Test
              </Button>
            </Row>
            <Row label="Reference pitch" description="A4 frequency used by the tuner and audio engine.">
              <Segmented
                options={[
                  { value: 440, label: "440 Hz" },
                  { value: 442, label: "442 Hz" },
                ]}
                value={a4}
                onChange={setA4}
              />
            </Row>
            <Row label="Auto-play chords" description="Hear each chord as it changes in the progression trainer.">
              <Toggle checked={autoPlayChords} onChange={setAutoPlayChords} label="Auto-play chords" />
            </Row>
            <Row label="Voice countdown" description="Spoken count-in and chord names during practice.">
              <Toggle checked={voiceCount} onChange={setVoiceCount} label="Voice countdown" />
            </Row>
          </Section>

          <Section icon={Eye} title="Display" description="Diagrams and fretboard preferences.">
            <Row label="Left-handed mode" description="Mirror chord diagrams for left-handed players.">
              <Toggle checked={leftHanded} onChange={setLeftHanded} label="Left-handed mode" />
            </Row>
            <Row label="Show note names" description="Label notes on fretboards by default.">
              <Toggle checked={showNoteNames} onChange={setShowNoteNames} label="Show note names" />
            </Row>
          </Section>

          <Section icon={Target} title="Practice" description="Your daily commitment.">
            <Row label="Daily goal" description="Minutes of practice per day to keep your streak meaningful.">
              <Slider
                value={dailyGoalMin}
                min={5}
                max={60}
                step={5}
                onChange={setDailyGoal}
                label="Daily practice goal in minutes"
                className="w-36 sm:w-44"
              />
              <span className="w-14 text-right text-xs font-semibold tabular-nums text-ink-soft">
                {dailyGoalMin} min
              </span>
            </Row>
          </Section>

          <Section
            icon={Database}
            title="Data"
            description="Your progress lives in this browser's local storage."
            danger
          >
            <DangerZone />
          </Section>
        </motion.div>
      )}
    </div>
  );
}
