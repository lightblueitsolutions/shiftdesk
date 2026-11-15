import type { Metadata } from "next";
import { Check } from "lucide-react";
import { redirect } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { OrgIdField } from "./org-id-field";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const supabase = await createClient();

  const [{ data: steps }, { data: progress }] = await Promise.all([
    supabase
      .from("onboarding_steps")
      .select("key, label, description")
      .order("sort_order"),
    supabase.from("entity_onboarding_progress").select("step_key"),
  ]);

  const done = new Set((progress ?? []).map((row) => row.step_key));
  const checklist = steps ?? [];
  const remaining = checklist.filter((step) => !done.has(step.key)).length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {user.entity.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.fullName}.
        </p>
      </div>

      {remaining > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Get set up</CardTitle>
            <CardDescription>
              {remaining} of {checklist.length} steps left.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {checklist.map((step) => {
                const complete = done.has(step.key);
                return (
                  <li key={step.key} className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
                        complete
                          ? "border-success bg-success text-success-foreground"
                          : "border-muted-foreground/40",
                      )}
                    >
                      {complete ? <Check className="size-3" /> : null}
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span
                        className={cn(
                          "text-sm font-medium",
                          complete && "text-muted-foreground line-through",
                        )}
                      >
                        {step.label}
                      </span>
                      {step.description ? (
                        <span className="text-sm text-muted-foreground">
                          {step.description}
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Organisation ID</CardTitle>
          <CardDescription>
            Quote this when you contact support. It cannot be changed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrgIdField orgId={user.entity.orgId} />
        </CardContent>
      </Card>
    </div>
  );
}
