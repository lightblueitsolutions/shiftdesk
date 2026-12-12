import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/sign-out";

import { ChangePasswordForm } from "./change-password-form";
import { TwoFactorSettings } from "./two-factor-settings";

export const instant = false;

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <div className="flex flex-col gap-1.5">
            <CardTitle as="h1">Choose a new password</CardTitle>
            <CardDescription>
              {user.mustChangePassword
                ? `Welcome, ${user.fullName}. Your administrator gave you a temporary password; replace it with one only you know.`
                : "Replace your current password."}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ChangePasswordForm />
          <form action={signOut} className="text-center">
            <button type="submit" className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Sign out instead
            </button>
          </form>
        </CardContent>
      </Card>
      <TwoFactorSettings
        mode={user.twoFactor.mode}
        on={user.twoFactor.on}
        totpConfirmed={user.twoFactor.totpConfirmed}
        selfCanDisable={user.twoFactor.selfCanDisable}
        isEntityAdmin={user.isEntityAdmin}
      />
      <div className="flex flex-col gap-2">
        <SupportLink />
      </div>
    </main>
  );
}
