"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { echoedList, type FormState } from "@/lib/forms";
import { saveRoleAction } from "@/lib/users/actions";
import type { PermissionGroup, RoleDetail } from "@/lib/users/data";

export function RoleForm({
  role,
  groups,
  grantable,
}: {
  role: RoleDetail | null;
  groups: PermissionGroup[];
  /** Codes the signed-in user may grant: everything for an entity admin. */
  grantable: string[] | "all";
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    saveRoleAction.bind(null, role?.id ?? null),
    null,
  );
  const failed = state && !state.ok ? state : null;
  const chosen = new Set(
    failed?.values ? echoedList(failed.values, "permissionCodes") : (role?.permissionCodes ?? []),
  );
  const canGrant = (code: string) => grantable === "all" || grantable.includes(code);

  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}

      <Card>
        <CardHeader>
          <CardTitle as="h2">Role</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          <Field
            label="Name"
            required
            hint={role?.isSystem ? "A built-in role's name cannot be changed." : undefined}
            error={failed?.fields?.name}
          >
            {(p) => (
              <Input
                {...p}
                name="name"
                defaultValue={failed?.values?.name ?? role?.name ?? ""}
                required
                readOnly={role?.isSystem}
                disabled={isPending}
              />
            )}
          </Field>
          <Field label="Description" error={failed?.fields?.description}>
            {(p) => (
              <Textarea {...p} name="description" rows={2} defaultValue={failed?.values?.description ?? role?.description ?? ""} disabled={isPending} />
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Permissions</CardTitle>
          <CardDescription>
            {grantable === "all"
              ? "Tick what people in this role can do."
              : "You can only grant permissions you hold yourself; the others are locked."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2">
          {groups.map((group) => (
            <fieldset key={group.module} className="flex flex-col gap-2">
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.module}</legend>
              {group.permissions.map((perm) => {
                const locked = !canGrant(perm.code);
                const isChosen = chosen.has(perm.code);
                return (
                  <label key={perm.code} className="flex cursor-pointer items-start gap-3 text-sm aria-disabled:cursor-not-allowed aria-disabled:opacity-60" aria-disabled={locked || undefined}>
                    <input
                      type="checkbox"
                      name={locked ? undefined : "permissionCodes"}
                      value={perm.code}
                      defaultChecked={isChosen}
                      disabled={isPending || locked}
                      className="mt-0.5 size-4 accent-primary"
                    />
                    {/* A locked box keeps whatever the role already had. */}
                    {locked && isChosen ? <input type="hidden" name="permissionCodes" value={perm.code} /> : null}
                    <span>{perm.label}</span>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href="/app/users/roles">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : role ? "Save changes" : "Create role"}
        </Button>
      </div>
    </form>
  );
}
