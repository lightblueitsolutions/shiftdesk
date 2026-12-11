import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { SettingsShell } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { CHANNELS, TEMPLATE_GROUPS } from "@/lib/templates/catalogue";
import { getChannelSummary, listChannelTemplates } from "@/lib/templates/data";

import { ChannelIntro, ChannelTabs, type TabStatus, TemplateEditor } from "./templates-ui";

export const instant = false;

export const metadata: Metadata = { title: "Message Templates" };

export default async function MessageTemplatesPage({ searchParams }: PageProps<"/app/settings/templates">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const canEdit = can(user, "templates.manage");
  if (!canEdit && !can(user, "templates.view")) return <AccessDenied />;

  const params = await searchParams;
  const channel = CHANNELS.find((c) => c.value === params.channel) ?? CHANNELS[0];
  const [{ rows, state }, summary] = await Promise.all([listChannelTemplates(user.entity.id, channel.value), getChannelSummary(user.entity.id)]);

  const paid = (c: "sms" | "whatsapp_api"): TabStatus =>
    !summary[c].providerConnected
      ? { tone: "warning", text: "Not available yet" }
      : summary[c].masterEnabled
        ? { tone: "positive", text: "On" }
        : { tone: "neutral", text: "Off" };
  const statuses: Record<string, TabStatus> = {
    email: { tone: "positive", text: "Live" },
    whatsapp: { tone: "positive", text: "Always on" },
    whatsapp_api: paid("whatsapp_api"),
    sms: paid("sms"),
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="Message Templates"
        description="What every email, SMS and WhatsApp message says, and exactly which change sends it. Saving a template makes it live straight away."
      />
      <SettingsShell user={user} activeHref="/app/settings/templates">
        <ChannelTabs active={channel.value} statuses={statuses} />

        <ChannelIntro
          key={`${channel.value}-${state.masterEnabled}`}
          channel={channel}
          masterEnabled={state.masterEnabled}
          providerConnected={state.providerConnected}
          canEdit={canEdit}
          total={rows.length}
          switchedOff={rows.filter((r) => !r.enabled).length}
          edited={rows.filter((r) => r.customised).length}
        />

        {TEMPLATE_GROUPS.map((group) => {
          const inGroup = rows.filter((r) => r.def.group === group);
          if (!inGroup.length) return null;
          return (
            <section key={group} aria-labelledby={`group-${group}`} className="flex flex-col gap-2">
              <h2 id={`group-${group}`} className="micro px-1 uppercase tracking-wide text-muted-foreground">
                {group}
              </h2>
              <div className="overflow-hidden rounded-xl border bg-card">
                {inGroup.map((row) => (
                  <TemplateEditor key={`${channel.value}:${row.def.key}`} channel={channel} row={row} canEdit={canEdit} entityName={user.entity.name} />
                ))}
              </div>
            </section>
          );
        })}
      </SettingsShell>
    </div>
  );
}
