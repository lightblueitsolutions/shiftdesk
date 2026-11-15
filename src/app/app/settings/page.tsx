import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Building2, ScrollText, ShieldCheck, Stethoscope, UsersRound } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listApprovalRules, listApproverChoices } from "@/lib/settings/approvals";
import { getOrgSettings } from "@/lib/settings/data";
import { timeZones } from "@/lib/settings/zones";
import { cn } from "@/lib/utils";

import { ApprovalRules } from "./approvals";
import { OrganisationForm, RequestsForm, WageForm } from "./forms";

export const instant = false;

export const metadata: Metadata = { title: "Settings" };

const TABS = [
  { value: "organisation", label: "Organisation" },
  { value: "wage", label: "Wage & Tax" },
  { value: "requests", label: "Shift Swap & Offer" },
  { value: "approvals", label: "Approvals" },
  { value: "masters", label: "Masters" },
] as const;

const MASTERS = [
  { href: "/app/branches", label: "Branch Master", text: "Branches, their codes, managers and rostering rules: leave and waiver quotas, weekly offs, round-off step.", icon: Building2, permission: "branches.view" },
  { href: "/app/users", label: "User Master", text: "Staff logins, their roles and the branches each one can see.", icon: UsersRound, permission: "users.view" },
  { href: "/app/users/roles", label: "Role Master", text: "Which permissions each role grants.", icon: ShieldCheck, permission: "roles.manage" },
  { href: "/app/doctors", label: "Doctor Master", text: "Doctors, home branch, hourly rate per branch, TDS override, leave quota and auto-approve.", icon: Stethoscope, permission: "doctors.view" },
  { href: "/app/activity", label: "Audit Trail", text: "Every change, who made it and when. View only.", icon: ScrollText, permission: "activity_log.view" },
];

export default async function SettingsPage({ searchParams }: PageProps<"/app/settings">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "settings.organisation.manage")) notFound();

  const params = await searchParams;
  const tab = TABS.find((t) => t.value === params.tab)?.value ?? "organisation";
  const notice = typeof params.notice === "string" ? params.notice : null;
  const s = await getOrgSettings(user.entity.id);
  if (!s) notFound();
  const approvals =
    tab === "approvals" ? await Promise.all([listApprovalRules(), listApproverChoices()]) : null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Settings"
        description={`${s.legalName} · Org ID ${s.orgId}`}
        actions={<Badge tone={s.subscriptionStatus === "active" ? "positive" : "warning"}>{`${s.tier[0].toUpperCase()}${s.tier.slice(1)} plan · ${s.subscriptionStatus}`}</Badge>}
      />
      <nav aria-label="Settings sections" className="flex gap-6 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={`/app/settings?tab=${t.value}`}
            aria-current={tab === t.value ? "page" : undefined}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
              tab === t.value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {notice ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      {tab === "organisation" ? (
        <OrganisationForm key={JSON.stringify(s)} s={s} zones={timeZones(s.timezone)} />
      ) : null}
      {tab === "wage" ? <WageForm key={JSON.stringify(s)} s={s} /> : null}
      {tab === "requests" ? <RequestsForm key={JSON.stringify(s)} s={s} /> : null}
      {approvals ? <ApprovalRules rules={approvals[0]} choices={approvals[1]} /> : null}
      {tab === "masters" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {MASTERS.filter((m) => can(user, m.permission)).map((m) => (
            <Link key={m.href} href={m.href} className="group">
              <Card className="h-full transition-colors group-hover:border-primary/40">
                <CardContent className="flex gap-3 pt-6">
                  <m.icon className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div>
                    <div className="font-semibold group-hover:text-primary">{m.label}</div>
                    <p className="mt-1 text-sm text-muted-foreground">{m.text}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
