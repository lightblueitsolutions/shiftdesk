import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { SettingsShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listActivity, TABLE_LABEL, type ActivityRow } from "@/lib/activity/data";
import { viaAiLabel } from "@/lib/ai/view";
import { can, getCurrentUser } from "@/lib/auth/session";
import { isIsoDate } from "@/lib/dates";

export const instant = false;

export const metadata: Metadata = { title: "Activity Log" };

const ACTION: Record<ActivityRow["action"], { label: string; tone: "positive" | "neutral" | "danger" }> = {
  insert: { label: "Added", tone: "positive" },
  update: { label: "Changed", tone: "neutral" },
  delete: { label: "Removed", tone: "danger" },
};

/** "is_weekly_off" → "Is weekly off". */
function fieldLabel(field: string): string {
  const s = field.replace(/_id$/, "").replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function shown(value: string | null, when: Intl.DateTimeFormat): string {
  if (value === null || value === "") return "empty";
  if (value === "true") return "Yes";
  if (value === "false") return "No";
  // A link to another record: its id means nothing to a reader.
  if (UUID.test(value)) return "a linked record";
  if (STAMP.test(value) && !Number.isNaN(Date.parse(value))) return when.format(new Date(value));
  return value.length > 80 ? `${value.slice(0, 77)}…` : value;
}

function str(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

export default async function ActivityPage({ searchParams }: PageProps<"/app/activity">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "activity_log.view")) return <AccessDenied />;

  const params = await searchParams;
  const table = str(params.table) in TABLE_LABEL ? str(params.table) : null;
  const from = isIsoDate(str(params.from)) ? str(params.from) : null;
  const to = isIsoDate(str(params.to)) ? str(params.to) : null;
  const page = Math.max(1, Math.min(1000, Number.parseInt(str(params.page), 10) || 1));
  const tz = user.entity.timezone;

  const { rows, more } = await listActivity({ table, from, to, page, timeZone: tz });

  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const link = (p: number) => {
    const q = new URLSearchParams();
    if (table) q.set("table", table);
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `/app/activity?${s}` : "/app/activity";
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="Activity Log"
        description="Every change to your organisation's records: who made it, when, and the value before and after. Entries cannot be edited or deleted."
      />

      <SettingsShell user={user} activeHref="/app/activity">
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-medium">Record type</span>
            <Select name="table" defaultValue={table ?? ""} className="w-56">
              <option value="">All records</option>
              {Object.entries(TABLE_LABEL)
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium">From</span>
            <Input type="date" name="from" defaultValue={from ?? ""} className="w-40" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium">To</span>
            <Input type="date" name="to" defaultValue={to ?? ""} className="w-40" />
          </label>
          <Button type="submit">Filter</Button>
          {table || from || to ? (
            <Button asChild variant="ghost">
              <Link href="/app/activity">Clear</Link>
            </Button>
          ) : null}
        </form>

        {rows.length ? (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead>What changed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{when.format(new Date(r.occurredAt))}</TableCell>
                    <TableCell>
                      {r.actorName ?? <span className="text-muted-foreground">System</span>}
                      {r.viaAi ? <div className="text-xs text-muted-foreground">{viaAiLabel(r.viaAi)}</div> : null}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{TABLE_LABEL[r.table] ?? r.table}</div>
                      {r.context ? <div className="text-xs text-muted-foreground">{r.context}</div> : null}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={ACTION[r.action].tone}>{ACTION[r.action].label}</Badge>
                        {r.field ? (
                          <span>
                            <span className="font-medium">{fieldLabel(r.field)}</span>
                            {": "}
                            <span className="text-muted-foreground line-through decoration-muted-foreground/50">
                              {shown(r.oldValue, when)}
                            </span>
                            {" → "}
                            <span>{shown(r.newValue, when)}</span>
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <EmptyState
            title={page > 1 ? "No more entries" : "Nothing recorded yet"}
            description={
              table || from || to
                ? "No changes match these filters."
                : "Changes appear here as soon as anyone adds, edits or removes a record."
            }
          />
        )}

        {page > 1 || more ? (
          <nav className="flex items-center justify-between text-sm" aria-label="Pages">
            {page > 1 ? (
              <Button asChild variant="outline">
                <Link href={link(page - 1)}>Newer</Link>
              </Button>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground">Page {page}</span>
            {more ? (
              <Button asChild variant="outline">
                <Link href={link(page + 1)}>Older</Link>
              </Button>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </SettingsShell>
    </div>
  );
}
