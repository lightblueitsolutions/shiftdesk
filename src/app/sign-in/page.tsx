import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LightBlueFooter } from "@/components/brand/light-blue-footer";
import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";
import { PRODUCT_NAME, SALES_EMAIL } from "@/lib/brand";

import { SignInForm } from "./sign-in-form";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getCurrentUser()) redirect("/app");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <div className="flex flex-col gap-1.5">
            <CardTitle as="h1">Sign in to {PRODUCT_NAME}</CardTitle>
            <CardDescription>
              Use the username your administrator gave you.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <SignInForm />

          <p className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <a
              href={`mailto:${SALES_EMAIL}?subject=ShiftDesk access request`}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Get access
            </a>
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <SupportLink />
        <LightBlueFooter />
      </div>
    </main>
  );
}
