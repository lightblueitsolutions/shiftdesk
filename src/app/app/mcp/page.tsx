import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bot, Unplug } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { PageHeader } from "@/components/ui/page-header";
import { canUseMcp, getCurrentUser } from "@/lib/auth/session";
import { MCP_URL } from "@/lib/brand";
import { formatInstantDate } from "@/lib/dates";
import { disconnectAiApp } from "@/lib/mcp/actions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "MCP" };

/** A user's own MCP page: the link to paste into an AI app, and the apps already connected. */
export default async function McpPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const allowed = canUseMcp(user);

  const supabase = await createClient();
  const { data: grants } = await supabase.auth.oauth.listGrants();
  const apps = grants ?? [];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="MCP" description="Use ShiftDesk from your AI app: ask about your roster, attendance and leave in plain words." />

      <Card>
        <CardHeader>
          <CardTitle as="h2">Connect an AI app</CardTitle>
          <CardDescription>
            {allowed
              ? "The AI sees only what your own login can see, and cannot change anything."
              : "MCP is turned off for your login. Ask your ShiftDesk administrator to allow it for your role."}
          </CardDescription>
        </CardHeader>
        {allowed ? (
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-md border bg-muted/50 px-3 py-2 font-mono text-sm">{MCP_URL}</code>
              <CopyButton text={MCP_URL} label="Copy link" />
            </div>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>In your AI app, add a custom connector (in Claude: Settings, Connectors, Add custom connector).</li>
              <li>Paste the link above.</li>
              <li>Sign in with your ShiftDesk login and press Connect.</li>
              <li>Ask things like &ldquo;Who is on duty today?&rdquo; or &ldquo;What are my shifts next week?&rdquo;</li>
            </ol>
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Connected apps</CardTitle>
          <CardDescription>Disconnect an app to stop it using your account straight away.</CardDescription>
        </CardHeader>
        <CardContent>
          {apps.length === 0 ? (
            <p className="text-sm text-muted-foreground">No AI apps are connected.</p>
          ) : (
            <ul className="divide-y">
              {apps.map((g) => (
                <li key={g.client.id} className="flex items-center gap-3 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Bot className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{g.client.name || "AI app"}</p>
                    <p className="text-xs text-muted-foreground">Connected {formatInstantDate(new Date(g.granted_at), user.entity.timezone)}</p>
                  </div>
                  <form action={disconnectAiApp}>
                    <input type="hidden" name="clientId" value={g.client.id} />
                    <Button type="submit" variant="outline" size="sm">
                      <Unplug />
                      Disconnect
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
