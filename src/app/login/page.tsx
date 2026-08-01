"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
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

function safeNext(raw: string | null): string {
  // Only allow same-origin path redirects.
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "/";
}

function LoginForm() {
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (res.ok) {
        // Full navigation so middleware and per-user stores pick up the session.
        window.location.href = next;
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Sign-in failed. Please try again.");
      setBusy(false);
    } catch {
      setError("Network error — is the server running?");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to keep your streaks, progress, and practice history."
      footer={
        <>
          New to GuitarFlow? <AuthLink href="/register">Create an account</AuthLink>
        </>
      }
    >
      <FormError message={error} />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email">
          <TextInput
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Password">
          <PasswordInput
            name="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <SubmitButton busy={busy}>Sign in</SubmitButton>
      </form>
      <OrDivider />
      <GuestButton />
      <p className="mt-3 text-center text-xs text-ink-faint">
        Guest sessions keep progress in this browser only.
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
