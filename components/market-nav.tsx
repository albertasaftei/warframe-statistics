import Link from "next/link";

const views = [
  { href: "/", label: "Top Traded" },
  { href: "/price-history", label: "Price History" },
] as const;

export function MarketNav({ current }: { current: (typeof views)[number]["href"] }) {
  return (
    <nav aria-label="Market views" className="border-b bg-card">
      <ul className="mx-auto flex max-w-7xl flex-wrap gap-x-4 px-4 sm:px-6 lg:px-8">
        {views.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={current === href ? "page" : undefined}
              className="inline-flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent px-2 text-sm font-medium text-foreground/75 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--wf-amber)] aria-[current=page]:border-[var(--wf-amber)] aria-[current=page]:text-[var(--wf-amber)]"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
