import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/sign-out";
import { twoFactorGateStatus } from "@/lib/auth/two-factor-policy";

import { VerifyTwoFactorCard } from "./verify-two-factor-card";
import { afterSignInPath } from "@/lib/auth/return-to";

export const instant = false;

export const metadata: Metadata = { title: "Verify it's you" };

/**
 * §5.7's second-factor gate. Reached only when AppLayout (or the sign-in
 * actions themselves) found a second factor still outstanding for this
 * sign-in — see requiresSecondFactor / secondFactorAlreadyCleared.
 */
export default async function VerifyTwoFactorPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const status = await twoFactorGateStatus(user);
  if (!status.pending) redirect(await afterSignInPath());

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <div className="flex flex-col gap-1.5">
            <CardTitle as="h1">{status.needsSetup ? "Set up two-factor authentication" : "Verify it's you"}</CardTitle>
            <CardDescription>
              {status.needsSetup
                ? "Your role requires a second step at sign-in. Finish setting up your authenticator app to continue."
                : "Your role requires a second step at sign-in."}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <VerifyTwoFactorCard
            methods={status.methods}
            needsSetup={status.needsSetup}
            canUseBackupCode={status.canUseBackupCode}
            canRemember={status.canRemember}
          />
          <form action={signOut} className="text-center">
            <button type="submit" className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Sign out instead
            </button>
          </form>
        </CardContent>
      </Card>
      <div className="flex flex-col gap-2">
        <SupportLink />
      </div>
    </main>
  );
}
