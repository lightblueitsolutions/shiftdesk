import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentPlatformAdmin } from "@/lib/platform/session";

import { PlatformSignInForm } from "./sign-in-form";

export const instant = false;

export const metadata: Metadata = { title: "Platform sign in" };

export default async function PlatformSignInPage() {
  if (await getCurrentPlatformAdmin()) redirect("/platform");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <div className="flex flex-col gap-1.5">
            <CardTitle as="h1">ShiftDesk Platform</CardTitle>
            <CardDescription>Light Blue staff only — sign in with your platform admin email.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <PlatformSignInForm />
        </CardContent>
      </Card>
    </main>
  );
}
