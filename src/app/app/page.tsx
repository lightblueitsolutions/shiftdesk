import type { Metadata } from "next";
import { Check } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, todayIn } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { OrgIdField } from "./org-id-field";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

type Tile = { label: string; value: number; hint: string; href: string; alert?: boolean };

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  // A doctor's own login has no dashboard; their day starts at their schedule.
  if (user.doctorId && !can(user, "dashboard.view")) redirect("/app/my-schedule");

  const supabase = await createClient();
  const today = todayIn(user.entity.timezone);
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const head = { count: "exact" as const, head: true };

  const [
    { data: steps },
    { data: progress },
    { data: entity },
    branches,
    users,
    published,
    todayShifts,
    checkedIn,
    pendingLeave,
    pendingReg,
    pendingSwaps,
    claimedOffers,
    complaints,
  ] = await Promise.all([
    supabase.from("onboarding_steps").select("key, label, description").order("sort_order"),
    supabase.from("entity_onboarding_progress").select("step_key"),
    supabase.from("entities").select("pan, created_at, updated_at").eq("id", user.entity.id).maybeSingle(),
    count(supabase.from("branches").select("id", head)),
    count(supabase.from("users").select("id", head)),
    count(supabase.from("shifts").select("id", head).eq("publish_status", "published")),
    count(supabase.from("shifts").select("id", head).eq("shift_date", today).eq("day_type", "working")),
    count(supabase.from("attendance_records").select("id", head).eq("work_date", today).not("actual_in_at", "is", null)),
    count(supabase.from("leave_requests").select("id", head).eq("status", "pending")),
    count(supabase.from("regularisation_requests").select("id", head).eq("status", "pending")),
    count(supabase.from("shift_swap_requests").select("id", head).in("status", ["pending_counterparty", "pending_approver"])),
    count(supabase.from("shift_offers").select("id", head).eq("status", "claimed")),
    count(
      supabase
        .from("doctor_feedback")
        .select("id", head)
        .eq("kind", "complaint")
        .gte("created_at", `${today.slice(0, 7)}-01`),
    ),
  ]);

  // Each step is done when the data says so; the progress table only adds to that.
  const done = new Set((progress ?? []).map((row) => row.step_key));
  if (entity?.pan) done.add("organisation_profile");
  if (branches > 0) done.add("first_branch");
  if (users > 1) done.add("invite_team");
  if (entity && new Date(entity.updated_at).getTime() - new Date(entity.created_at).getTime() > 60_000) done.add("configure_settings");
  if (published > 0) done.add("publish_first_roster");
  const checklist = steps ?? [];
  const remaining = checklist.filter((step) => !done.has(step.key)).length;

  const tiles: Tile[] = [];
  if (can(user, "timesheets.view"))
    tiles.push({
      label: "Checked in today",
      value: checkedIn,
      hint: `of ${todayShifts} shift${todayShifts === 1 ? "" : "s"} rostered`,
      href: "/app/time-clock",
      alert: checkedIn < todayShifts,
    });
  if (can(user, "leave.view") || can(user, "leave.approve"))
    tiles.push({ label: "Leave to decide", value: pendingLeave, hint: "pending requests", href: "/app/leave", alert: pendingLeave > 0 });
  if (user.isApprover || can(user, "timesheets.view"))
    tiles.push({ label: "Regularisations", value: pendingReg, hint: "waiting for approval", href: "/app/regularisation", alert: pendingReg > 0 });
  if (can(user, "requests.view"))
    tiles.push({
      label: "Swaps and offers",
      value: pendingSwaps + claimedOffers,
      hint: "waiting for a decision",
      href: "/app/requests",
      alert: pendingSwaps + claimedOffers > 0,
    });
  if (can(user, "feedback.view"))
    tiles.push({ label: "Complaints this month", value: complaints, hint: "recorded since the 1st", href: "/app/feedback?kind=complaint" });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{user.entity.name}</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.fullName} · {formatDay(today)}
        </p>
      </div>

      {tiles.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((t) => (
            <Link key={t.label} href={t.href} className="rounded-lg border bg-card p-4 transition-colors hover:bg-muted/40">
              <div className="text-sm text-muted-foreground">{t.label}</div>
              <div className={cn("mt-1 text-3xl font-semibold tabular-nums", t.alert && "text-primary")}>{t.value}</div>
              <div className="text-xs text-muted-foreground">{t.hint}</div>
            </Link>
          ))}
        </div>
      ) : null}

      {user.doctorId ? (
        <div className="flex flex-wrap gap-2">
          <Link href="/app/my-schedule" className="rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-muted/40">
            My Schedule
          </Link>
          <Link href="/app/time-clock" className="rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-muted/40">
            Time Clock
          </Link>
        </div>
      ) : null}

      {remaining > 0 && user.isEntityAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle>Get set up</CardTitle>
            <CardDescription>
              {remaining} of {checklist.length} steps left.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {checklist.map((step) => {
                const complete = done.has(step.key);
                return (
                  <li key={step.key} className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
                        complete
                          ? "border-success bg-success text-success-foreground"
                          : "border-muted-foreground/40",
                      )}
                    >
                      {complete ? <Check className="size-3" /> : null}
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span
                        className={cn(
                          "text-sm font-medium",
                          complete && "text-muted-foreground line-through",
                        )}
                      >
                        {step.label}
                      </span>
                      {step.description ? (
                        <span className="text-sm text-muted-foreground">
                          {step.description}
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Organisation ID</CardTitle>
          <CardDescription>
            Quote this when you contact support. It cannot be changed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrgIdField orgId={user.entity.orgId} />
        </CardContent>
      </Card>
    </div>
  );
}
