import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatTime, WEEKDAYS } from "@/lib/dates";
import { listPresets, type PresetDay } from "@/lib/schedule/presets";

export const instant = false;

export const metadata: Metadata = { title: "Default shifts" };

const offNames = (dows: number[]) => dows.map((i) => WEEKDAYS[i].slice(0, 3)).join(", ") || "none";

function summary(days: PresetDay[], week2Off: number[] | null): string {
  const working = days.map((d, i) => ({ ...d, i })).filter((d) => !d.off);
  const times = [...new Set(working.map((d) => `${formatTime(d.start)} – ${formatTime(d.end)}`))];
  const offs = days.map((d, i) => (d.off ? WEEKDAYS[i].slice(0, 3) : null)).filter(Boolean);
  if (week2Off) {
    const w1 = days.map((d, i) => (d.off ? i : -1)).filter((i) => i >= 0);
    return `${times.join(", ")} · rotating: week 1 off ${offNames(w1)}, week 2 off ${offNames(week2Off)}`;
  }
  return `${times.join(", ")}${offs.length ? ` · off ${offs.join(", ")}` : ""}`;
}

export default async function PresetsPage({ searchParams }: PageProps<"/app/schedule/presets">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.view")) return <AccessDenied />;
  const { notice } = await searchParams;
  const presets = await listPresets();
  const canManage = can(user, "schedule.manage");

  const add = canManage ? (
    <Button asChild>
      <Link href="/app/schedule/presets/new">
        <Plus />
        New default shift
      </Link>
    </Button>
  ) : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="Default shifts"
        description="Named weekly patterns, such as a morning shift, that you assign to doctors. They show as the rows of the schedule board, and filling the roster turns them into draft shifts."
        backTo="/app/schedule"
        backLabel="Schedule"
        actions={add}
      />
      {typeof notice === "string" ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}
      {presets.length === 0 ? (
        <EmptyState title="No default shifts yet" description="Create one, such as Morning 7:30 am – 2:30 pm, and assign doctors to it." action={add} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Default shift</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Timing</TableHead>
              <TableHead>Doctors</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {presets.map((p) => (
              <TableRow key={p.id} data-inactive={!p.isActive}>
                <TableCell>
                  {canManage ? (
                    <Link href={`/app/schedule/presets/${p.id}`} className="font-medium underline-offset-4 hover:underline">
                      {p.name}
                    </Link>
                  ) : (
                    <span className="font-medium">{p.name}</span>
                  )}
                </TableCell>
                <TableCell>{p.branchName}</TableCell>
                <TableCell className="text-xs">{summary(p.days, p.week2Off)}</TableCell>
                <TableCell>{p.doctorIds.length}</TableCell>
                <TableCell>{p.isActive ? <Badge tone="positive">Active</Badge> : <Badge>Inactive</Badge>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
