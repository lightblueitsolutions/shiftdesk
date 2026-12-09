import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { SETTINGS_TABS, SettingsShell } from "@/components/settings/settings-shell";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listDoctorChoices } from "@/lib/notifications/data";
import { listNotificationRules, listRoleChoices, listTemplateOverrides } from "@/lib/notifications/templates-data";
import { listApprovalRules, listApproverChoices } from "@/lib/settings/approvals";
import { countBranches, getOrgSettings, listRuleOverrides } from "@/lib/settings/data";
import { timeZones } from "@/lib/settings/zones";

import { ApprovalRules } from "./approvals";
import { AttendanceRulesForm, OrganisationForm, RequestsForm, WageForm } from "./forms";
import { NotificationRules, NotificationTogglesForm, TestNotificationForm, WhatsAppTemplates } from "./notifications";
import { SubscriptionPanel } from "./subscription";

export const instant = false;

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/app/settings">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "settings.organisation.manage")) return <AccessDenied />;

  const params = await searchParams;
  const tab = SETTINGS_TABS.find((t) => t.value === params.tab)?.value ?? "organisation";
  const notice = typeof params.notice === "string" ? params.notice : null;
  const s = await getOrgSettings(user.entity.id);
  if (!s) notFound();
  const branchCount = tab === "subscription" ? await countBranches(user.entity.id) : null;
  const overrides = tab === "attendance" ? await listRuleOverrides() : null;
  const approvals =
    tab === "approvals" ? await Promise.all([listApprovalRules(), listApproverChoices()]) : null;
  const notifications =
    tab === "notifications"
      ? await Promise.all([
          listTemplateOverrides(user.entity.id),
          listDoctorChoices(),
          listNotificationRules(user.entity.id),
          listRoleChoices(user.entity.id),
        ])
      : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="Settings"
        description={`${s.legalName} · Org ID ${s.orgId}`}
        actions={<Badge tone={s.subscriptionStatus === "active" ? "positive" : "warning"}>{`${s.tier[0].toUpperCase()}${s.tier.slice(1)} plan · ${s.subscriptionStatus}`}</Badge>}
      />

      <SettingsShell user={user} activeTab={tab}>
        {notice ? (
          <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
            {notice}
          </p>
        ) : null}

        {tab === "organisation" ? (
          <OrganisationForm key={JSON.stringify(s)} s={s} zones={timeZones(s.timezone)} />
        ) : null}
        {branchCount ? <SubscriptionPanel s={s} branches={branchCount} /> : null}
        {tab === "wage" ? <WageForm key={JSON.stringify(s)} s={s} /> : null}
        {overrides ? <AttendanceRulesForm key={JSON.stringify(s)} s={s} overrides={overrides} /> : null}
        {tab === "requests" ? <RequestsForm key={JSON.stringify(s)} s={s} /> : null}
        {approvals ? <ApprovalRules rules={approvals[0]} choices={approvals[1]} /> : null}
        {notifications ? (
          <div className="flex flex-col gap-8">
            <NotificationTogglesForm key={JSON.stringify(s)} s={s} />
            <NotificationRules rules={notifications[2]} roles={notifications[3]} />
            <WhatsAppTemplates overrides={notifications[0]} />
            <TestNotificationForm doctors={notifications[1]} />
          </div>
        ) : null}
      </SettingsShell>
    </div>
  );
}
