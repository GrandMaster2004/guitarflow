"use client";

/** Centered layout + shared form primitives for the login/register pages. */

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Eye, EyeOff, Guitar, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="app-ambient flex min-h-screen items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="w-full max-w-md"
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/30">
            <Guitar className="h-7 w-7 text-white" />
          </span>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            Guitar<span className="text-gradient">Flow</span>
          </h1>
          <h2 className="mt-5 font-display text-xl font-semibold">{title}</h2>
          <p className="mt-1.5 text-sm text-ink-soft">{subtitle}</p>
        </div>

        <div className="glass-raised rounded-card p-6 sm:p-8">{children}</div>

        <div className="mt-6 text-center text-sm text-ink-soft">{footer}</div>
      </motion.div>
    </div>
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      {children}
      {error && <span className="mt-1.5 block text-xs text-danger">{error}</span>}
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { className, ...rest } = props;
  return (
    <input
      {...rest}
      className={cn(
        "h-11 w-full rounded-xl border border-border bg-white/[0.04] px-3.5 text-sm text-ink placeholder:text-ink-faint",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        className
      )}
    />
  );
}

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const { className, ...rest } = props;
  return (
    <div className="relative">
      <input
        {...rest}
        type={show ? "text" : "password"}
        className={cn(
          "h-11 w-full rounded-xl border border-border bg-white/[0.04] px-3.5 pr-11 text-sm text-ink placeholder:text-ink-faint",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          className
        )}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink-soft"
        tabIndex={-1}
      >
        {show ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
      </button>
    </div>
  );
}

export function SubmitButton({
  children,
  busy,
}: {
  children: React.ReactNode;
  busy: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-primary to-primary-deep text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
    >
      {message}
    </div>
  );
}

export function GuestButton() {
  const [busy, setBusy] = useState(false);
  async function continueAsGuest() {
    setBusy(true);
    try {
      await fetch("/api/auth/guest", { method: "POST" });
      window.location.href = "/";
    } catch {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={() => void continueAsGuest()}
      disabled={busy}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-white/[0.03] text-sm font-semibold text-ink-soft transition-colors hover:bg-white/[0.07] hover:text-ink disabled:opacity-50"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      Continue as guest
    </button>
  );
}

export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3" aria-hidden>
      <span className="h-px flex-1 bg-white/10" />
      <span className="text-[11px] font-semibold uppercase tracking-widest text-ink-faint">or</span>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}

export function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-primary-soft hover:text-primary">
      {children}
    </Link>
  );
}
