"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Repeat,
  Mic2,
  Timer,
  Ear,
  Grid3x3,
  Waves,
  Music,
  Guitar,
  Youtube,
  AudioLines,
  Sparkles,
  BarChart3,
  Trophy,
  Settings,
  Menu,
  X,
  Flame,
  LogOut,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePracticeStore, currentStreak } from "@/store/practice";
import { useAuth } from "@/components/auth/AuthProvider";

const NAV = [
  {
    label: "Overview",
    items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Practice",
    items: [
      { href: "/practice", label: "Progression Trainer", icon: Repeat },
      { href: "/tuner", label: "Tuner", icon: Mic2 },
      { href: "/metronome", label: "Metronome", icon: Timer },
      { href: "/ear-training", label: "Ear Training", icon: Ear },
    ],
  },
  {
    label: "Learn",
    items: [
      { href: "/chords", label: "Chord Library", icon: Grid3x3 },
      { href: "/scales", label: "Scales", icon: Waves },
      { href: "/songs", label: "Songs", icon: Music },
      { href: "/fretboard", label: "Fretboard", icon: Guitar },
    ],
  },
  {
    label: "AI Studio",
    items: [
      { href: "/ai/youtube-sync", label: "YouTube Sync", icon: Youtube },
      { href: "/ai/chord-detection", label: "Chord Detection", icon: AudioLines },
      { href: "/ai/coach", label: "Practice Coach", icon: Sparkles },
    ],
  },
  {
    label: "You",
    items: [
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/achievements", label: "Achievements", icon: Trophy },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6">
      {NAV.map((group) => (
        <div key={group.label}>
          <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-widest text-ink-faint">
            {group.label}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                      active
                        ? "text-ink"
                        : "text-ink-soft hover:bg-white/5 hover:text-ink"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-active"
                        className="absolute inset-0 rounded-xl bg-primary/15 ring-1 ring-primary/30"
                        transition={{ type: "spring", stiffness: 400, damping: 32 }}
                      />
                    )}
                    <item.icon
                      className={cn(
                        "relative h-4.5 w-4.5 shrink-0",
                        active ? "text-primary-soft" : "text-ink-faint group-hover:text-ink-soft"
                      )}
                    />
                    <span className="relative">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-6 py-5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/30">
        <Guitar className="h-5 w-5 text-white" />
      </span>
      <span className="font-display text-lg font-bold tracking-tight">
        Guitar<span className="text-gradient">Flow</span>
      </span>
    </Link>
  );
}

function UserCard() {
  const { user, isGuest, loading, logout } = useAuth();

  if (loading) {
    return (
      <div className="mx-3 mb-4 h-14 animate-pulse rounded-xl bg-white/5" aria-hidden />
    );
  }

  if (user) {
    return (
      <div className="mx-3 mb-4 flex items-center gap-3 rounded-xl border border-border bg-white/[0.04] px-3 py-2.5">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-secondary font-display text-sm font-bold text-white"
          aria-hidden
        >
          {user.name.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{user.name}</span>
          <span className="block truncate text-[11px] text-ink-faint">{user.email}</span>
        </span>
        <button
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
          className="rounded-lg p-2 text-ink-faint transition-colors hover:bg-white/10 hover:text-ink"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="mx-3 mb-4 rounded-xl border border-border bg-white/[0.04] px-3 py-2.5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10" aria-hidden>
          <UserRound className="h-4.5 w-4.5 text-ink-soft" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">
            {isGuest ? "Guest session" : "Not signed in"}
          </span>
          <span className="block text-[11px] text-ink-faint">Progress stays in this browser</span>
        </span>
      </div>
      <Link
        href="/register"
        className="mt-2.5 block rounded-lg bg-primary/15 px-3 py-1.5 text-center text-xs font-semibold text-primary-soft ring-1 ring-primary/25 transition-colors hover:bg-primary/25"
      >
        Create a free account
      </Link>
    </div>
  );
}

function StreakBadge() {
  const sessions = usePracticeStore((s) => s.sessions);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const streak = mounted ? currentStreak(sessions) : 0;
  if (streak === 0) return null;
  return (
    <div className="mx-6 mb-4 flex items-center gap-2 rounded-xl border border-accent/20 bg-accent/10 px-3 py-2 text-sm">
      <Flame className="h-4 w-4 text-accent" />
      <span className="font-semibold text-accent">{streak}-day streak</span>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  // Auth pages render their own centered layout without the app chrome.
  if (pathname === "/login" || pathname === "/register") {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-bg-soft/80 backdrop-blur-xl lg:flex">
        <Logo />
        <StreakBadge />
        <NavLinks />
        <UserCard />
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-border bg-bg-soft/90 backdrop-blur-xl lg:hidden">
        <Logo />
        <button
          onClick={() => setMobileOpen((o) => !o)}
          aria-label="Toggle navigation"
          className="mr-4 rounded-lg p-2 text-ink-soft hover:bg-white/10"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-bg-soft pt-2 lg:hidden"
            >
              <Logo />
              <StreakBadge />
              <NavLinks onNavigate={() => setMobileOpen(false)} />
              <UserCard />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main content */}
      <main className="min-w-0 flex-1 px-4 pb-16 pt-20 sm:px-6 lg:ml-64 lg:px-10 lg:pt-8">
        {children}
      </main>
    </div>
  );
}
