import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { SettingsShell } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { CHANNELS, TEMPLATE_GROUPS } from "@/lib/templates/catalogue";
import { listChannelTemplates } from "@/lib/templates/data";
import { cn } from "@/lib/utils";

import { ChannelMasterSwitch, TemplateEditor } from "./templates-ui";

export const instant = false;

export const metadata: Metadata = { title: "Message Templates" };

export default async function MessageTemplatesPage({ searchParams }: PageProps<"/app/settings/templates">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const canEdit = can(user, "templates.manage");
  if (!canEdit && !can(user, "templates.view")) return <AccessDenied />;

  const params = await searchParams;
  const channel = CHANNELS.find((c) => c.value === params.channel) ?? CHANNELS[0];
  const { rows, state } = await listChannelTemplates(user.entity.id, channel.value);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="Message Templates"
        description="The wording of every email, SMS and WhatsApp message ShiftDesk sends, and exactly which change sends it. A saved template is live immediately."
      />
      <SettingsShell user={user} activeHref="/app/settings/templates">
        <nav aria-label="Channels" className="flex gap-1 overflow-x-auto rounded-lg border bg-card p-1">
          {CHANNELS.map((c) => (
            <Link
              key={c.value}
              href={`/app/settings/templates?channel=${c.value}`}
              aria-current={c.value === channel.value ? "page" : undefined}
              className={cn(
                "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                c.value === channel.value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {c.label}
            </Link>
          ))}
        </nav>

        <p className="text-sm text-muted-foreground">{channel.blurb}</p>

        {channel.value === "sms" || channel.value === "whatsapp_api" ? (
          <ChannelMasterSwitch
            key={`${channel.value}-${state.masterEnabled}`}
            channel={channel.value}
            label={channel.label}
            enabled={state.masterEnabled ?? false}
            providerConnected={state.providerConnected ?? false}
            canEdit={canEdit}
          />
        ) : null}

        {!canEdit ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">You can read these templates but not change them.</p>
        ) : null}

        {TEMPLATE_GROUPS.map((group) => {
          const inGroup = rows.filter((r) => r.def.group === group);
          if (!inGroup.length) return null;
          return (
            <section key={group} className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-muted-foreground">{group}</h2>
              {inGroup.map((row) => (
                <TemplateEditor key={JSON.stringify(row)} channel={channel} row={row} canEdit={canEdit} entityName={user.entity.name} />
              ))}
            </section>
          );
        })}
      </SettingsShell>
    </div>
  );
}
