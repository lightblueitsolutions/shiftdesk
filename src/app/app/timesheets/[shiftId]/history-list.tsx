import Link from "next/link";

import { Badge } from "@/components/ui/page-header";
import type { ActivityRow } from "@/lib/activity/data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "actual_in_at" → "Actual in at". */
function fieldLabel(field: string): string {
  const s = field.replace(/_id$/, "").replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function shown(value: string | null, when: Intl.DateTimeFormat): string {
  if (value === null || value === "") return "empty";
  if (value === "true") return "Yes";
  if (value === "false") return "No";
  if (UUID.test(value)) return "a linked record";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && !Number.isNaN(Date.parse(value))) return when.format(new Date(value));
  return value.length > 80 ? `${value.slice(0, 77)}…` : value;
}

/**
 * Who entered this shift's attendance first, and every change since —
 * straight from the organisation's append-only activity trail
 * (audit_logs), filtered to this one record. Nothing here can be edited or
 * deleted, including by this page.
 */
export function HistoryList({
  history,
  timeZone,
  showFullLogLink,
}: {
  history: ActivityRow[];
  timeZone: string;
  showFullLogLink: boolean;
}) {
  if (history.length === 0) return null;

  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">History</h2>
        {showFullLogLink ? (
          <Link href="/app/activity?table=attendance_records" className="text-xs text-muted-foreground hover:underline">
            Full activity log
          </Link>
        ) : null}
      </div>
      <ul className="flex flex-col gap-2.5">
        {history.map((h) => (
          <li key={h.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="whitespace-nowrap text-xs text-muted-foreground">{when.format(new Date(h.occurredAt))}</span>
            <span className="font-medium">{h.actorName ?? "System"}</span>
            {h.action === "insert" ? (
              <Badge>First entered</Badge>
            ) : h.field ? (
              <span>
                <span className="font-medium">{fieldLabel(h.field)}</span>
                {": "}
                <span className="text-muted-foreground line-through decoration-muted-foreground/50">{shown(h.oldValue, when)}</span>
                {" → "}
                <span>{shown(h.newValue, when)}</span>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
