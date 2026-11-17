"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { createTenantAction } from "@/lib/platform/actions";
import type { FormState } from "@/lib/forms";

const TIERS = [
  { value: "desk", label: "Desk — 1 branch" },
  { value: "ward", label: "Ward — up to 3 branches" },
  { value: "campus", label: "Campus — up to 15 branches" },
  { value: "enterprise", label: "Enterprise — uncapped" },
];

export function TenantForm({ zones }: { zones: string[] }) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(createTenantAction, null);

  const failed = state && !state.ok ? state : null;
  const err = (name: string) => failed?.fields?.[name];
  const val = (name: string, fallback = "") => failed?.values?.[name] ?? fallback;

  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}

      <Card>
        <CardHeader>
          <CardTitle as="h2">Entity</CardTitle>
          <CardDescription>Legal identity and subscription (spec §2, §15).</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Legal name" required error={err("legalName")} className="sm:col-span-2">
            {(p) => <Input {...p} name="legalName" defaultValue={val("legalName")} required disabled={isPending} />}
          </Field>
          <Field label="Trade name" hint="Optional. Shown instead of the legal name where space allows." error={err("tradeName")}>
            {(p) => <Input {...p} name="tradeName" defaultValue={val("tradeName")} disabled={isPending} />}
          </Field>
          <Field label="Super admin contact email" required hint="Entity-level contact, separate from the login below." error={err("superAdminEmail")}>
            {(p) => <Input {...p} name="superAdminEmail" type="email" defaultValue={val("superAdminEmail")} required disabled={isPending} />}
          </Field>
          <Field label="Time zone" required error={err("timezone")}>
            {(p) => (
              <Select {...p} name="timezone" defaultValue={val("timezone", "Asia/Kolkata")} required disabled={isPending}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Subscription tier" required error={err("subscriptionTier")}>
            {(p) => (
              <Select {...p} name="subscriptionTier" defaultValue={val("subscriptionTier", "desk")} required disabled={isPending}>
                {TIERS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">First branch</CardTitle>
          <CardDescription>Where shifts are rostered and attendance is marked (spec §2). More can be added later.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Branch full name" required error={err("branchFullName")}>
            {(p) => <Input {...p} name="branchFullName" defaultValue={val("branchFullName")} required disabled={isPending} />}
          </Field>
          <Field label="Branch short name" required hint="Shown in the top bar and on rosters." error={err("branchShortName")}>
            {(p) => <Input {...p} name="branchShortName" defaultValue={val("branchShortName")} required disabled={isPending} />}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Administrator login</CardTitle>
          <CardDescription>The first account, created as an Entity Super Admin, who sets up the rest.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" required error={err("adminFullName")} className="sm:col-span-2">
            {(p) => <Input {...p} name="adminFullName" defaultValue={val("adminFullName")} required disabled={isPending} />}
          </Field>
          <Field label="Username" required hint="What they'll sign in with." error={err("adminUsername")}>
            {(p) => (
              <Input {...p} name="adminUsername" defaultValue={val("adminUsername")} autoCapitalize="none" autoCorrect="off" spellCheck={false} required disabled={isPending} />
            )}
          </Field>
          <Field label="Temporary password" required hint="They must change it on first sign-in." error={err("adminPassword")}>
            {(p) => <Input {...p} name="adminPassword" type="password" autoComplete="new-password" required disabled={isPending} />}
          </Field>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" disabled={isPending}>
          <Link href="/platform">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating…" : "Create tenant"}
        </Button>
      </div>
    </form>
  );
}
