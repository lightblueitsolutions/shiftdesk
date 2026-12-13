import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { AiActivityTable } from "@/components/ai/activity-table";
import { DisconnectAllButton, DisconnectButton } from "@/components/ai/ai-forms";
import { SettingsShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { aiActivity, aiAssistantSettings, aiConnections, filtersFrom } from "@/lib/ai/data";
import { formatWhen } from "@/lib/ai/view";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata: Metadata = { title: "AI Assistant" };

/**
 * Rule Settings, General, AI Assistant (LBIT v6.1 §22.4, §22.7), the Super Admin's: how access
 * works (there is no organisation-wide switch: a role's AI assistant (MCP) tick in Role Master,
 * then each user's own switch), every connected AI app with Disconnect and Disconnect all, and
 * AI Activity for every user, all of them or one at a time. Every change here is audited by the
 * database.
 */
export default async function AiAssistantSettingsPage({ searchParams }: PageProps<"/app/settings/ai-assistant">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!user.isEntityAdmin) return <AccessDenied />;
  const tz = user.entity.timezone;
  const filters = filtersFrom(await searchParams);

  const db = await createClient();
  const [settings, conns, activity, { data: people }, { data: roles }] = await Promise.all([
    aiAssistantSettings(),
    aiConnections(),
    aiActivity(true, filters, tz),
    db.from("users").select("id, full_name").order("full_name").limit(1000),
    db.from("roles").select("id, name").order("name"),
  ]);
  const planOk = settings.data?.plan_ok ?? true;
  const rows = conns.data ?? [];
  const acts = activity.data ?? [];
  const apps = [...new Set([...rows.map((r) => r.ai_app), ...acts.map((a) => a.ai_app ?? "").filter(Boolean)])].sort();
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="AI Assistant"
        description="Users can connect an AI assistant they already use (Claude, ChatGPT and others) to their own account, through MCP. The AI can see and do only what that user can, and everything it does is recorded under their name."
      />
      <SettingsShell user={user} activeHref="/app/settings/ai-assistant">
        <p className="text-xs text-muted-foreground">Every change here is audited</p>

        <Card>
          <CardHeader>
            <CardTitle as="h2" className="text-base">
              Who can use it
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {planOk ? null : (
              <p className="flex items-center gap-2 text-muted-foreground">
                <Lock aria-hidden className="size-4 shrink-0" />
                Your plan does not include AI assistant (MCP). To add it, ask about an upgrade from Settings, Subscription.
              </p>
            )}
            <ol className="ml-5 list-decimal space-y-1.5 text-muted-foreground">
              <li>
                In{" "}
                <Link href="/app/users/roles" className="font-medium text-primary underline-offset-4 hover:underline">
                  Role Master
                </Link>
                , open a role and turn on AI assistant (MCP). It is off for every role until you do. You, the Super Admin, always
                have it.
              </li>
              <li>Users on that role then see AI Assistant under their name at the top right. It stays Off until they switch it On.</li>
              <li>Once On, they see their connect link and the steps to add it to their AI app.</li>
            </ol>
            <p className="text-xs text-muted-foreground">
              To stop AI for a role, turn AI assistant (MCP) off on that role. Everyone on it is disconnected at once.{" "}
              <Link href="/app/profile/ai-assistant" className="font-medium text-primary underline-offset-4 hover:underline">
                Open my AI Assistant
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <CardTitle as="h2" className="text-base">
                Connections
              </CardTitle>
              {rows.length ? <CardDescription>{rows.length} connected</CardDescription> : null}
            </div>
            {rows.length ? (
              <DisconnectAllButton scope="all" question="Disconnect every AI app for every user in your organisation?" />
            ) : null}
          </CardHeader>
          <CardContent>
            {rows.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>AI app</TableHead>
                    <TableHead>Connected on</TableHead>
                    <TableHead>Last used</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.user_name ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{r.role_name ?? "—"}</TableCell>
                      <TableCell>{r.ai_app}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">{formatWhen(r.connected_at, tz)}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">{formatWhen(r.last_used_at, tz)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {r.user_id ? (
                            <Button asChild size="sm" variant="ghost">
                              <Link href={`/app/settings/ai-assistant?user=${encodeURIComponent(r.user_id)}#ai-activity`}>View activity</Link>
                            </Button>
                          ) : null}
                          <DisconnectButton id={r.id} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">No AI app is connected.</p>
            )}
          </CardContent>
        </Card>

        <Card id="ai-activity" className="scroll-mt-20">
          <CardHeader>
            <CardTitle as="h2" className="text-base">
              AI Activity
            </CardTitle>
            <CardDescription>Everything done through any AI connection, by every user, newest first.</CardDescription>
          </CardHeader>
          <CardContent>
            <AiActivityTable
              rows={acts}
              timeZone={tz}
              filters={filters}
              apps={apps}
              people={(people ?? []).map((p) => ({ id: p.id, name: p.full_name }))}
              roles={roles ?? []}
              personLabel="User"
              action="/app/settings/ai-assistant#ai-activity"
              exportHref={`/app/settings/ai-assistant/export${qs ? `?${qs}` : ""}`}
            />
          </CardContent>
        </Card>
      </SettingsShell>
    </div>
  );
}
