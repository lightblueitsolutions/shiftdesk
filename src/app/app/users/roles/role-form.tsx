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

import { PermissionGrid } from "./permission-grid";
import type { PermissionGroup, RoleDetail } from "@/lib/users/data";

export function RoleForm({
  role,
  groups,
  grantable,
  copyFrom,
}: {
  role: RoleDetail | null;
  /** Prefill a new role from a template. */
  copyFrom?: RoleDetail | null;
  groups: PermissionGroup[];
  /** Codes the signed-in user may grant: everything for an entity admin. */
  grantable: string[] | "all";
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    saveRoleAction.bind(null, role?.id ?? null),
    null,
  );
  const failed = state && !state.ok ? state : null;
  const readOnly = Boolean(role?.isSystem);
  const chosen = new Set(
    failed?.values ? echoedList(failed.values, "permissionCodes") : (role?.permissionCodes ?? copyFrom?.permissionCodes ?? []),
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
            hint={readOnly ? "Built-in template roles cannot be changed." : undefined}
            error={failed?.fields?.name}
          >
            {(p) => (
              <Input
                {...p}
                name="name"
                defaultValue={failed?.values?.name ?? role?.name ?? (copyFrom ? `${copyFrom.name} (copy)` : "")}
                required
                readOnly={readOnly}
                disabled={isPending}
              />
            )}
          </Field>
          <Field label="Description" error={failed?.fields?.description}>
            {(p) => (
              <Textarea {...p} name="description" rows={2} defaultValue={failed?.values?.description ?? role?.description ?? copyFrom?.description ?? ""} readOnly={readOnly} disabled={isPending} />
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Permissions</CardTitle>
          <CardDescription>
            {readOnly
              ? "A built-in template role. Copy it to make a version you can change."
              : grantable === "all"
                ? "Tick what people in this role can do. Create & edit, Delete and Approve each include View."
                : "You can only grant permissions you hold yourself; the others are locked."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PermissionGrid groups={groups} initial={[...chosen]} canGrant={canGrant} readOnly={readOnly} />
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href="/app/users/roles">Cancel</Link>
        </Button>
        {readOnly ? null : (
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : role ? "Save changes" : "Create role"}
          </Button>
        )}
      </div>
    </form>
  );
}
