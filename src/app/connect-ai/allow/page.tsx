import type { Metadata } from "next";

import { VerifyTwoFactorCard } from "@/app/verify-2fa/verify-two-factor-card";
import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { ConnectPanel, WhoBlock, type ConnectWho } from "@/components/ai/connect-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { continueSignInAction } from "@/lib/ai/connect-actions";
import { connectView, validAuthorizationId, type ConnectView } from "@/lib/ai/connect-data";
import { refusalText } from "@/lib/ai/view";

export const instant = false;

export const metadata: Metadata = { title: "Connect an AI assistant" };

/**
 * The AI connect page (LBIT v6.1 §22.2). Supabase Auth's OAuth server sends the browser to
 * /connect-ai with an authorization id, which comes on here. A visitor who is not fully signed
 * in goes through the normal sign-in (password change, two-factor) and back. Then: who is
 * signed in, the organisation, the AI app's name, a fresh second step when the role needs
 * one, then Allow or Cancel, and Done.
 */
export default async function ConnectAllowPage({ searchParams }: PageProps<"/connect-ai/allow">) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.authorization_id) ? sp.authorization_id[0] : sp.authorization_id;
  const aid = validAuthorizationId(raw) ? raw : null;
  const view: ConnectView = aid ? await connectView(aid) : { kind: "expired" };
  const appName = "appName" in view ? view.appName : "your AI app";
  const named = view.kind === "refused" || view.kind === "second_step" || view.kind === "allow";
  const title = named ? `Connect ${appName} to ShiftDesk` : view.kind === "sign_in" ? "Sign in to connect" : "Connect an AI assistant";
  const lead = named
    ? `${appName} wants to connect to your account.`
    : view.kind === "sign_in"
      ? "Sign in to ShiftDesk to let your AI app use your account. You will come straight back here."
      : "Link your AI assistant to your ShiftDesk account.";
  const state = "state" in view ? view.state : null;
  const who: ConnectWho | undefined = state
    ? { name: state.user_name, username: state.username, organisation: state.organisation, role: state.role_name }
    : undefined;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <div className="flex flex-col gap-1.5">
            <p className="micro text-muted-foreground">AI assistant</p>
            <CardTitle as="h1">{title}</CardTitle>
            <CardDescription>{lead}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {view.kind === "expired" ? (
            <p className="text-center text-sm text-muted-foreground">This connection request has expired. Start again from your AI app.</p>
          ) : view.kind === "sign_in" ? (
            <form action={continueSignInAction}>
              <input type="hidden" name="authorization_id" value={aid ?? ""} />
              <Button type="submit" className="w-full">
                {view.step === "signed-out" ? "Sign in" : "Finish signing in"}
              </Button>
            </form>
          ) : view.kind === "second_step" ? (
            <>
              {who ? <WhoBlock who={who} appName={appName} /> : null}
              <p className="text-sm text-muted-foreground">Your role needs a second step. Confirm it is you before connecting.</p>
              {view.methods.length || view.canUseBackupCode ? (
                <VerifyTwoFactorCard methods={view.methods} needsSetup={false} canUseBackupCode={view.canUseBackupCode} canRemember={false} />
              ) : (
                <p role="alert" className="text-sm font-medium text-destructive">
                  Set up the authenticator app on your account first, then connect again.
                </p>
              )}
            </>
          ) : (
            <ConnectPanel
              authorizationId={aid ?? ""}
              view={view.kind}
              appName={appName}
              redirectUrl={view.kind === "redirect" ? view.url : undefined}
              refusal={view.kind === "refused" ? (refusalText(view.reason) ?? undefined) : undefined}
              who={who}
            />
          )}
        </CardContent>
      </Card>
      <SupportLink />
    </main>
  );
}
