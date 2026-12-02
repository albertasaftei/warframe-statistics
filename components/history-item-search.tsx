"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { historyHref } from "@/lib/history";

type Match = { slug: string; name: string };
type Result = { term: string; matches: Match[]; failed: boolean };

export function HistoryItemSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Result>();
  const [attempt, setAttempt] = useState(0);
  const term = query.trim();
  const active = term.length >= 2 && term.length <= 100;
  const current = result?.term === term ? result : undefined;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const response = await fetch(`/api/price-history/items?${new URLSearchParams({ q: term })}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Item search returned HTTP ${response.status}`);
        const matches: Match[] = await response.json();
        if (!controller.signal.aborted) setResult({ term, matches, failed: false });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Could not search price history items:", error);
        setResult({ term, matches: [], failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [term, active, attempt]);

  return (
    <div className="relative max-w-lg flex-1">
      <label id="history-search-label" htmlFor="history-search" className="mb-2 block text-sm font-medium">
        Find an item
      </label>
      <Command label="Find an item" shouldFilter={false} className="overflow-visible rounded-none! bg-transparent p-0">
        <CommandInput
          id="history-search"
          value={query}
          wrapperClassName="p-0"
          inputGroupClassName="h-10! rounded-lg! border-input! bg-input/30 shadow-none! *:data-[slot=input-group-addon]:pl-3!"
          iconClassName="text-muted-foreground opacity-100"
          className="h-10! text-[15px] md:text-sm pl-2!"
          onValueChange={(value) => {
          setQuery(value);
          if (value.trim() !== term) setResult(undefined);
        }}
          placeholder="Search items..."
          maxLength={100}
        />
        <CommandList aria-label="Matching items" className={!active ? "hidden" : "absolute left-0 right-0 top-full z-50 mt-1 rounded-md border bg-popover shadow-md"}>
          {active && current?.matches.map((item) => (
            <CommandItem key={item.slug} value={item.slug} onSelect={() => {
              setQuery("");
              setResult(undefined);
              router.push(historyHref(item.slug));
            }}>
              {item.name}
            </CommandItem>
          ))}
        </CommandList>
      </Command>
      {active && (
        <div className="mt-2 text-sm text-muted-foreground" aria-live="polite">
          {!current ? "Searching items…" : current.failed ? (
            <>
              Item search is unavailable.{" "}
              <button type="button" className="text-foreground underline" onClick={() => {
                setResult(undefined);
                setAttempt((value) => value + 1);
              }}>Retry search</button>
            </>
          ) : current.matches.length === 0 ? "No items match that name." : null}
        </div>
      )}
    </div>
  );
}
