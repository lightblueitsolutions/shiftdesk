import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { activityText, formatWhen, type ActivityFilterValues, type AiActivityRow } from "@/lib/ai/view";

/**
 * AI Activity (LBIT v6.1 §22.7): date and time, AI app, the action in plain words, the record
 * it touched with a link, and done or refused. `people` adds the person and role columns and
 * filters (the organisation-wide list); without it, it is the user's own list.
 */
export function AiActivityTable({
  rows,
  timeZone,
  filters,
  apps,
  people,
  roles,
  personLabel = "User",
  exportHref,
  action,
  keep,
}: {
  rows: AiActivityRow[];
  timeZone: string;
  filters: ActivityFilterValues;
  apps: string[];
  people?: { id: string; name: string }[];
  roles?: { id: string; name: string }[];
  personLabel?: string;
  exportHref?: string;
  /** Where the filter form submits, with its #anchor. */
  action: string;
  /** Hidden fields to carry along (none today; reserved for paging). */
  keep?: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-4">
      <form
        action={action}
        role="search"
        aria-label="Filter AI Activity"
        className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        {Object.entries(keep ?? {}).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {people ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="ai-f-user">{personLabel}</Label>
            <Select id="ai-f-user" name="user" defaultValue={filters.user ?? ""}>
              <option value="">Anyone</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        {roles ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="ai-f-role">Role</Label>
            <Select id="ai-f-role" name="role" defaultValue={filters.role ?? ""}>
              <option value="">Any role</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <div className="flex flex-col gap-2">
          <Label htmlFor="ai-f-app">AI app</Label>
          <Select id="ai-f-app" name="ai_app" defaultValue={filters.ai_app ?? ""}>
            <option value="">Any AI app</option>
            {apps.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ai-f-from">From</Label>
          <Input id="ai-f-from" type="date" name="from" defaultValue={filters.from} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ai-f-to">To</Label>
          <Input id="ai-f-to" type="date" name="to" defaultValue={filters.to} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ai-f-kind">Viewed or changed</Label>
          <Select id="ai-f-kind" name="kind" defaultValue={filters.kind ?? ""}>
            <option value="">Both</option>
            <option value="viewed">Viewed</option>
            <option value="changed">Changed</option>
          </Select>
        </div>
        <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-3 lg:col-span-6">
          <Button type="submit" variant="outline">
            Filter
          </Button>
          {exportHref ? (
            <Button asChild variant="ghost">
              <a href={exportHref}>Export</a>
            </Button>
          ) : null}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No AI Activity matches these filters.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date and time</TableHead>
              {people ? (
                <>
                  <TableHead>{personLabel}</TableHead>
                  <TableHead>Role</TableHead>
                </>
              ) : null}
              <TableHead>AI app</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Record</TableHead>
              <TableHead>Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className="align-top">
                <TableCell className="whitespace-nowrap font-mono text-xs">{formatWhen(r.at, timeZone)}</TableCell>
                {people ? (
                  <>
                    <TableCell>{r.user_name ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{r.role_name ?? "—"}</TableCell>
                  </>
                ) : null}
                <TableCell>{r.ai_app ?? "—"}</TableCell>
                <TableCell className="min-w-56">
                  {activityText(r)}
                  {r.by_name && r.kind === "disconnected" ? (
                    <span className="block text-xs text-muted-foreground">by {r.by_name}</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  {r.link ? (
                    <Link href={r.link} className="font-medium text-primary underline-offset-4 hover:underline">
                      Open
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  {r.result === "refused" ? <Badge tone="warning">Refused</Badge> : <Badge tone="positive">Done</Badge>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
