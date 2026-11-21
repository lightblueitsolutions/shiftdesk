"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Badge } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createDoctorLoginAction } from "@/lib/doctors/login-actions";
import type { FormState } from "@/lib/forms";

/** The doctor's own sign-in: shown when it exists, or a form to create it. */
export function DoctorLoginCard({
  doctorId,
  login,
  canCreate,
  canManageUsers,
}: {
  doctorId: string;
  login: { userId: string; username: string; isActive: boolean } | null;
  canCreate: boolean;
  canManageUsers: boolean;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    createDoctorLoginAction.bind(null, doctorId),
    null,
  );
  const failed = state && !state.ok ? state : null;
  const err = (n: string) => failed?.fields?.[n];

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Doctor login</CardTitle>
        <CardDescription>
          With a login the doctor sees their own schedule, checks in from their phone, regularises missed check-ins,
          applies for leave and sees their payslips. Nothing about other doctors.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {login ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            Signs in as <span className="font-mono">@{login.username}</span>
            <Badge tone={login.isActive ? "positive" : "neutral"}>{login.isActive ? "Active" : "Deactivated"}</Badge>
            {canManageUsers ? (
              <Link href={`/app/users/${login.userId}`} className="text-primary underline underline-offset-2">
                Reset password, change username or deactivate
              </Link>
            ) : (
              <span className="text-muted-foreground">Password resets and deactivation are under Users.</span>
            )}
          </p>
        ) : !canCreate ? (
          <p className="text-muted-foreground text-sm">No login yet. Someone who manages users and doctors can create one here.</p>
        ) : (
          <form
            action={formAction}
            key={failed ? JSON.stringify(failed.values) : "initial"}
            className="grid gap-5 sm:grid-cols-2"
          >
            {failed ? <div className="sm:col-span-2"><FormError>{failed.error}</FormError></div> : null}
            <Field label="Username" required hint="What the doctor types to sign in." error={err("username")}>
              {(p) => (
                <Input
                  {...p}
                  name="username"
                  defaultValue={failed?.values?.username ?? ""}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  disabled={isPending}
                />
              )}
            </Field>
            <Field label="Temporary password" required hint="They replace it on first sign-in. 8+ characters, a letter and a number." error={err("password")}>
              {(p) => <Input {...p} name="password" type="text" autoComplete="off" spellCheck={false} required disabled={isPending} />}
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? "Creating…" : "Create login"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
