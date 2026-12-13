import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AiActivityTable } from "@/components/ai/activity-table";
import { AiSwitch, DisconnectAllButton, DisconnectButton } from "@/components/ai/ai-forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { PageHeader } from "@/components/ui/page-header";
import { aiActivity, filtersFrom, myAiState } from "@/lib/ai/data";
import { connectLink } from "@/lib/ai/origin";
import { formatWhen, refusalText, statusLine } from "@/lib/ai/view";
import { getCurrentUser } from "@/lib/auth/session";

export const instant = false;

export const metadata: Metadata = { title: "AI Assistant" };

/**
 * My profile, AI Assistant (LBIT v6.1 §22.6): the user's own AI Assistant switch (Off by
 * default), and only once it is On the link to paste into an AI app as a custom connector with
 * numbered steps; every connected AI app with Disconnect, and the user's own AI Activity. Shown
 * in the account menu only when the user's role has the AI assistant (MCP) tick in Role Master
 * (the Super Admin always has it); opening the address otherwise shows why it is not available.
 */
export default async function MyAiAssistantPage({ searchParams }: PageProps<"/app/profile/ai-assistant">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const tz = user.entity.timezone;
  const filters = filtersFrom(await searchParams);
  const [state, activity, link] = await Promise.all([myAiState(), aiActivity(false, filters, tz), connectLink()]);
  const s = state.data;
  const rows = s?.connections ?? [];
  const acts = activity.data ?? [];
  const available = !!s && s.plan_ok && s.role_ok;
  const why = refusalText(s?.refusal ?? (s && !s.plan_ok ? "plan" : s && !s.role_ok ? "role_off" : "inactive"));
  const apps = [...new Set([...rows.map((r) => r.ai_app), ...acts.map((a) => a.ai_app ?? "").filter(Boolean)])].sort();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader title="AI Assistant" description="Connect an AI assistant you already use to your own ShiftDesk account." />

      <Card>
        <CardHeader>
          <CardTitle as="h2" className="text-base">
            AI Assistant
          </CardTitle>
          <CardDescription>{!available ? "Not available" : s?.user_on ? statusLine(rows) : "Off"}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {available ? (
            <>
              <AiSwitch
                key={String(s?.user_on)}
                kind="my"
                checked={!!s?.user_on}
                label="AI Assistant"
                help="Off until you switch it On. Then your connect link appears below. Switching Off stops every AI app at once; switching On again does not reconnect them."
              />
              {!s?.user_on ? (
                <p className="text-sm text-muted-foreground">Switch it On to see your link and the steps to add it to your AI app.</p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{why}</p>
          )}
        </CardContent>
      </Card>

      {available && s?.user_on ? (
        <Card>
          <CardHeader>
            <CardTitle as="h2" className="text-base">
              Connect an AI app
            </CardTitle>
            <CardDescription>Add ShiftDesk to your AI app as a custom connector, using this link</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 break-all rounded-md border bg-muted px-3 py-2 font-mono text-sm">{link}</code>
              <CopyButton text={link} label="Copy the link" />
            </div>
            <ol className="ml-5 list-decimal space-y-1.5 text-muted-foreground">
              <li>Copy the link above.</li>
              <li>
                Open your AI app&rsquo;s connector settings. In Claude: Settings, then Connectors, then Add custom connector. In
                ChatGPT: Settings, then Connectors (turn on developer mode), then Create.
              </li>
              <li>Give it a name, for example ShiftDesk, paste the link and save.</li>
              <li>Press Connect. Sign in with your own ShiftDesk username and password when asked, then press Allow.</li>
              <li>Go back to the AI app and ask it something, for example &ldquo;Who is on duty tomorrow?&rdquo;</li>
            </ol>
            <p className="text-xs text-muted-foreground">
              The link is the same for everyone. Your AI app only gets your account, after you sign in.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <CardTitle as="h2" className="text-base">
              Connected AI apps
            </CardTitle>
            {rows.length ? <CardDescription>{rows.length} connected</CardDescription> : null}
          </div>
          {rows.length ? <DisconnectAllButton scope="mine" question="Disconnect every AI app connected to your account?" /> : null}
        </CardHeader>
        <CardContent>
          {rows.length ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-col gap-3 rounded-lg border p-4">
                  <p className="font-medium">{r.ai_app}</p>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Connected on</dt>
                    <dd className="font-mono text-xs leading-5">{formatWhen(r.connected_at, tz)}</dd>
                    <dt className="text-muted-foreground">Last used</dt>
                    <dd className="font-mono text-xs leading-5">{formatWhen(r.last_used_at, tz)}</dd>
                    <dt className="text-muted-foreground">Actions, last 7 days</dt>
                    <dd className="font-mono text-xs leading-5">{r.actions_7d ?? 0}</dd>
                  </dl>
                  <div className="flex flex-wrap items-center gap-2">
                    <DisconnectButton id={r.id} />
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/app/profile/ai-assistant?ai_app=${encodeURIComponent(r.ai_app)}#activity`}>View activity</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No AI app is connected.</p>
          )}
        </CardContent>
      </Card>

      <Card id="activity" className="scroll-mt-20">
        <CardHeader>
          <CardTitle as="h2" className="text-base">
            My AI Activity
          </CardTitle>
          <CardDescription>Everything done through your AI connections, newest first</CardDescription>
        </CardHeader>
        <CardContent>
          <AiActivityTable rows={acts} timeZone={tz} filters={filters} apps={apps} action="/app/profile/ai-assistant#activity" />
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Your AI assistant can see and do what you can in ShiftDesk. Everything it does is recorded under your name.
      </p>
    </div>
  );
}
