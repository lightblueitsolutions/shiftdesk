import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { continueSignIn, decideConnection } from "./actions";
import { signInStep } from "./sign-in-step";

export const instant = false;

export const metadata: Metadata = { title: "Connect an AI app" };

/**
 * Supabase Auth's OAuth 2.1 server sends the browser here (the dashboard's
 * Authorization Path) when an AI app asks to connect to ShiftDesk. The user
 * signs in as usual and approves; the app then gets a token for this one
 * login, so it can never reach more than the login itself could.
 */
export default async function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  const { authorization_id } = await searchParams;
  const id = typeof authorization_id === "string" && /^[A-Za-z0-9_-]+$/.test(authorization_id) ? authorization_id : null;
  if (!id) return <Shell title="This link is not valid" description="Start the connection again from your AI app." />;

  const step = await signInStep();
  if (step !== "done") {
    return (
      <Shell
        title="Sign in to connect"
        description="Sign in to ShiftDesk to let your AI app use your account. You will come straight back here."
      >
        <form action={continueSignIn}>
          <input type="hidden" name="authorization_id" value={id} />
          <Button type="submit" className="w-full">
            {step === "signed-out" ? "Sign in" : "Finish signing in"}
          </Button>
        </form>
      </Shell>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error || !data) {
    return <Shell title="This request has expired" description="Start the connection again from your AI app." />;
  }
  // Already approved before: Supabase hands back the app's redirect at once.
  if (!("authorization_id" in data)) redirect(data.redirect_url);

  const user = await getCurrentUser();
  const appName = data.client.name || "An AI app";

  return (
    <Shell title={`Connect ${appName}?`} description={`It will act as ${user?.fullName ?? "you"} at ${user?.entity.name ?? "your organisation"}.`}>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>It can only see what your own ShiftDesk login can see.</li>
        <li>For now it can read schedules, attendance and leave. It cannot change anything.</li>
        <li>It never sees your password.</li>
      </ul>
      <form action={decideConnection} className="flex gap-3">
        <input type="hidden" name="authorization_id" value={id} />
        <Button type="submit" name="decision" value="deny" variant="outline" className="flex-1">
          Cancel
        </Button>
        <Button type="submit" name="decision" value="approve" className="flex-1">
          Connect
        </Button>
      </form>
    </Shell>
  );
}

function Shell({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <div className="flex flex-col gap-1.5">
            <CardTitle as="h1">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {children ?? (
            <Button asChild variant="outline">
              <Link href="/app">Go to ShiftDesk</Link>
            </Button>
          )}
        </CardContent>
      </Card>
      <SupportLink />
    </main>
  );
}
