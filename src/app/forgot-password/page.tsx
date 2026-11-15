import type { Metadata } from "next";
import Link from "next/link";

import { LightBlueFooter } from "@/components/brand/light-blue-footer";
import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = { title: "Forgot password" };

/**
 * ShiftDesk accounts are created by an administrator, not by self-signup, and
 * many staff have no company email address — which is why sign-in takes a
 * username in the first place. A self-serve reset link would therefore have
 * nowhere to send mail for a good share of users, so the route back in is
 * through whoever issued the account.
 */
export default function ForgotPasswordPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <div className="flex flex-col gap-1.5">
            <CardTitle as="h1">Forgot your password?</CardTitle>
            <CardDescription>
              Ask your ShiftDesk administrator to reset it.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <p className="text-sm text-muted-foreground">
            Your account was created by an administrator at your organisation.
            They can issue you a new password, which you will be asked to
            change the first time you sign in with it.
          </p>

          <Button asChild variant="outline" className="w-full">
            <Link href="/sign-in">Back to sign in</Link>
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <SupportLink />
        <LightBlueFooter />
      </div>
    </main>
  );
}
