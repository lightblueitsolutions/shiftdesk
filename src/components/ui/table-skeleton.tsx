/**
 * A generic loading placeholder for a module's `loading.tsx`: a page title
 * bar plus a handful of pulsing table rows, so navigation never shows a
 * frozen screen while the server fetches the page's data.
 */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <div className="h-7 w-48 animate-pulse rounded-md bg-muted" />
        <div className="h-4 w-80 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="overflow-hidden rounded-lg border">
        <div className="h-10 animate-pulse bg-muted/60" />
        <div className="divide-y">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="h-12 animate-pulse bg-muted/30" style={{ animationDelay: `${i * 75}ms` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
