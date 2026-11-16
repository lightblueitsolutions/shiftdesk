import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * Newer/older paging for a list fetched with `{ rows, more }` (one extra row
 * read past the page to know whether another page follows, no COUNT query).
 * `href` builds the link for a given page number from the page's own filters.
 */
export function Pager({ page, more, href }: { page: number; more: boolean; href: (page: number) => string }) {
  if (page <= 1 && !more) return null;
  return (
    <nav className="flex items-center justify-between text-sm" aria-label="Pages">
      {page > 1 ? (
        <Button asChild variant="outline">
          <Link href={href(page - 1)}>Newer</Link>
        </Button>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">Page {page}</span>
      {more ? (
        <Button asChild variant="outline">
          <Link href={href(page + 1)}>Older</Link>
        </Button>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** A page number from `searchParams`, clamped to a sane range. */
export function pageParam(v: string | string[] | undefined): number {
  const n = Number.parseInt(typeof v === "string" ? v : "", 10);
  return Number.isFinite(n) ? Math.max(1, Math.min(1000, n)) : 1;
}
