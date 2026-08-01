"use client";

import { useMemo, useState } from "react";
import {
  AuthLink,
  AuthShell,
  Field,
  FormError,
  GuestButton,
  OrDivider,
  PasswordInput,
  SubmitButton,
  TextInput,
} from "@/components/auth/AuthShell";

function strength(pw: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (pw.length === 0) return { score: 0, label: "" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[\d\W]/.test(pw)) score++;
  const capped = Math.min(score, 3) as 0 | 1 | 2 | 3;
  return { score: capped, label: ["Too short", "Okay", "Good", "Strong"][capped] };
}

const STRENGTH_BAR: Record<number, string> = {
  0: "w-1/4 bg-danger",
  1: "w-2/4 bg-accent",
  2: "w-3/4 bg-secondary",
  3: "w-full bg-success",
};
const STRENGTH_TEXT: Record<number, string> = {
  0: "text-danger",
  1: "text-accent",
  2: "text-secondary",
  3: "text-success",
};

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const pw = useMemo(() => strength(password), [password]);

  function validate(): boolean {
    const fe: Record<string, string> = {};
    if (name.trim().length < 2) fe.name = "Please enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) fe.email = "Enter a valid email address.";
    if (password.length < 8) fe.password = "At least 8 characters.";
    if (confirm !== password) fe.confirm = "Passwords don't match.";
    setFieldErrors(fe);
    return Object.keys(fe).length === 0;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validate()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
      });
      if (res.ok) {
        window.location.href = "/";
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Registration failed. Please try again.");
      setBusy(false);
    } catch {
      setError("Network error — is the server running?");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free forever. Your practice history syncs to your account on this device."
      footer={
        <>
          Already have an account? <AuthLink href="/login">Sign in</AuthLink>
        </>
      }
    >
      <FormError message={error} />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Name" error={fieldErrors.name}>
          <TextInput
            name="name"
            autoComplete="name"
            placeholder="What should we call you?"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Email" error={fieldErrors.email}>
          <TextInput
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password" error={fieldErrors.password}>
          <PasswordInput
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {password.length > 0 && (
            <span className="mt-2 block">
              <span className="block h-1 overflow-hidden rounded-full bg-white/10">
                <span className={`block h-full rounded-full transition-all ${STRENGTH_BAR[pw.score]}`} />
              </span>
              <span className={`mt-1 block text-xs font-semibold ${STRENGTH_TEXT[pw.score]}`}>
                {pw.label}
              </span>
            </span>
          )}
        </Field>
        <Field label="Confirm password" error={fieldErrors.confirm}>
          <PasswordInput
            name="confirm"
            autoComplete="new-password"
            placeholder="Repeat your password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </Field>
        <SubmitButton busy={busy}>Create account</SubmitButton>
      </form>
      <OrDivider />
      <GuestButton />
    </AuthShell>
  );
}
