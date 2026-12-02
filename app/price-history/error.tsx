"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function HistoryError({ error, unstable_retry }: {
  error: Error;
  unstable_retry: () => void;
}) {
  useEffect(() => { console.error("Could not load price history:", error); }, [error]);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold">Price history is unavailable</h1>
      <p className="mt-3 text-muted-foreground">Try loading it again or return to the dashboard.</p>
      <div className="mt-5 flex gap-4">
        <button type="button" onClick={unstable_retry} className="rounded-md border px-3 py-1.5">
          Retry
        </button>
        <Link href="/" className="self-center underline">Back to dashboard</Link>
      </div>
    </main>
  );
}
