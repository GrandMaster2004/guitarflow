import Link from "next/link";
import { Guitar } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="mb-6 grid h-16 w-16 place-items-center rounded-2xl bg-primary/15">
        <Guitar className="h-8 w-8 text-primary-soft" />
      </span>
      <h1 className="font-display text-5xl font-bold">
        4<span className="text-gradient">0</span>4
      </h1>
      <p className="mt-3 max-w-sm text-ink-soft">
        That fret doesn&apos;t exist. The page you&apos;re looking for is off the neck.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center rounded-xl bg-gradient-to-br from-primary to-primary-deep px-5 text-sm font-semibold text-white shadow-lg shadow-primary/25 hover:brightness-110"
      >
        Back to the dashboard
      </Link>
    </div>
  );
}
