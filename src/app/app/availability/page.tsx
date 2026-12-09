import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, isIsoDate, todayIn } from "@/lib/dates";
import { whatsAppHref } from "@/lib/phone";
import { listActiveBranches } from "@/lib/schedule/data";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata: Metadata = { title: "On-Call Availability" };

type Slot = "morning" | "evening";

const WINDOW: Record<string, string> = { morning: "Morning only", evening: "Evening only", both: "Morning and evening" };

type OnCall = {
  id: string;
  name: string;
  mobile: string;
  availability: string | null;
  availableTill: string | null;
  branchIds: string[];
  busy: boolean;
  why: string | null;
};

/**
 * Spec §5's two-list backfill view: on-call doctors whose availability fits
 * the open slot, and the rest of the pool shown apart so HR can still call
 * them. Nothing is assigned from here; HR confirms by phone first.
 */
export default async function AvailabilityPage({ searchParams }: PageProps<"/app/availability">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.view")) return <AccessDenied />;

  const params = await searchParams;
  const today = todayIn(user.entity.timezone);
  const date = isIsoDate(params.date) && params.date >= today ? params.date : today;
  const slot: Slot = params.slot === "evening" ? "evening" : "morning";
  const branches = await listActiveBranches();
  const branchId = typeof params.branch === "string" && branches.some((b) => b.id === params.branch) ? params.branch : null;

  const supabase = await createClient();
  const [{ data: doctors }, { data: shifts }] = await Promise.all([
    supabase
      .from("doctors")
      .select("id, full_name, mobile, availability, available_till, doctor_branches(branch_id)")
      .eq("category_code", "on_call")
      .eq("is_active", true)
      .order("full_name"),
    supabase.from("shifts").select("doctor_id").eq("shift_date", date).eq("day_type", "working"),
  ]);
  const busy = new Set((shifts ?? []).map((s) => s.doctor_id));

  const pool: OnCall[] = (doctors ?? [])
    .map((d) => ({
      id: d.id,
      name: d.full_name,
      mobile: d.mobile,
      availability: d.availability,
      availableTill: d.available_till,
      branchIds: (d.doctor_branches ?? []).map((b) => b.branch_id),
      busy: busy.has(d.id),
      why: null as string | null,
    }))
    .filter((d) => !branchId || d.branchIds.length === 0 || d.branchIds.includes(branchId))
    .map((d) => {
      let why: string | null = null;
      if (d.busy) why = "Already rostered that day";
      else if (d.availableTill && d.availableTill < date) why = `Available only till ${formatDay(d.availableTill)}`;
      else if (!d.availability) why = "No availability set";
      else if (d.availability !== "both" && d.availability !== slot) why = WINDOW[d.availability];
      return { ...d, why };
    });
  const available = pool.filter((d) => !d.why);
  const unavailable = pool.filter((d) => d.why);

  const card = (d: OnCall) => (
    <div key={d.id} className="flex items-start justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
      <div className="min-w-0">
        <Link href={`/app/doctors/${d.id}`} className="font-medium hover:underline">
          {d.name}
        </Link>
        <div className="text-muted-foreground">
          {d.availability ? WINDOW[d.availability] : "Availability not set"}
          {d.availableTill ? ` · till ${formatDay(d.availableTill)}` : ""}
        </div>
        {d.why ? (
          <div className="mt-1">
            <Badge tone="warning">{d.why}</Badge>
          </div>
        ) : null}
      </div>
      <Button asChild variant="outline" size="sm">
        <a href={whatsAppHref(d.mobile)} target="_blank" rel="noreferrer">
          <MessageCircle />
          WhatsApp
        </a>
      </Button>
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="On-Call Availability"
        description="Who in the on-call pool can cover a slot. Contact the doctor first, then add the shift in the Schedule Editor; nothing is assigned automatically."
      />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Date</span>
          <Input type="date" name="date" min={today} defaultValue={date} className="w-40" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Slot</span>
          <Select name="slot" defaultValue={slot} className="w-36">
            <option value="morning">Morning</option>
            <option value="evening">Evening</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Branch</span>
          <Select name="branch" defaultValue={branchId ?? ""} className="w-48">
            <option value="">Any branch</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit">Find cover</Button>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">
            Available <span className="font-normal text-muted-foreground">({available.length})</span>
          </h2>
          {available.length ? available.map(card) : <EmptyState title="No one fits" description="No on-call doctor's availability matches this slot." />}
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">
            Not available <span className="font-normal text-muted-foreground">({unavailable.length})</span>
          </h2>
          {unavailable.length ? (
            unavailable.map(card)
          ) : (
            <EmptyState title="Nobody else" description="Everyone in the pool fits this slot." />
          )}
        </section>
      </div>
    </div>
  );
}
