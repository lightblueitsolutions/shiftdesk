"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { echoedList, type FormState } from "@/lib/forms";
import { saveRoleAction } from "@/lib/users/actions";

import { PermissionGrid } from "./permission-grid";
import type { PermissionGroup, RoleDetail, TwoFactorMethod, TwoFactorMode } from "@/lib/users/data";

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
    failed?.values ? echoedList(failed.values, "permissionCodes") : (role?.permissionCodes ?? copyFrom?.permissionCodes ?? ["mcp.use"]),
  );
  const canGrant = (code: string) => grantable === "all" || grantable.includes(code);
  // MCP has its own card below, editable even on a template role, so it stays out of the grid.
  const gridGroups = groups
    .map((g) => ({ ...g, permissions: g.permissions.filter((p) => p.code !== "mcp.use") }))
    .filter((g) => g.permissions.length > 0);

  // §5.7. The one part of a built-in template role a tenant may still edit —
  // same exception shape as PermissionGrid's own readOnly prop, just never
  // set to true here. Falls back to the template default (7 days for a
  // fresh non-admin role) only when there is nothing stored yet to echo.
  const initialMode = (failed?.values?.twoFactorMode ?? role?.twoFactorMode ?? copyFrom?.twoFactorMode ?? "off") as TwoFactorMode;
  const [mode, setMode] = useState<TwoFactorMode>(initialMode);
  const storedMethods = role?.twoFactorMethods ?? copyFrom?.twoFactorMethods ?? ["email", "authenticator"];
  const chosenMethods = new Set<TwoFactorMethod>(
    failed?.values ? (echoedList(failed.values, "twoFactorMethods") as TwoFactorMethod[]) : storedMethods,
  );
  const rememberDefault = role?.twoFactorRememberDays ?? copyFrom?.twoFactorRememberDays ?? (role ? 0 : 7);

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
          <PermissionGrid groups={gridGroups} initial={[...chosen]} canGrant={canGrant} readOnly={readOnly} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">MCP</CardTitle>
          <CardDescription>
            Lets people in this role connect an AI app (Claude, ChatGPT and others) to their own login. The AI can only see what
            this role can see.{readOnly ? " Can be set here directly, even on a built-in template role." : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="mcpUse"
              defaultChecked={chosen.has("mcp.use")}
              disabled={isPending || !canGrant("mcp.use")}
              className="size-4 accent-primary"
            />
            <span className="font-medium">Allow MCP</span>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Two-factor</CardTitle>
          <CardDescription>
            {readOnly
              ? "Unlike the rest of a built-in template role, two-factor policy can be set here directly — no copy needed (§5.7)."
              : "Whether people in this role need a second step to sign in (§5.7)."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Two-factor for this role" error={failed?.fields?.twoFactorMode}>
            {(p) => (
              <Select
                {...p}
                name="twoFactorMode"
                value={mode}
                onChange={(e) => setMode(e.target.value as TwoFactorMode)}
                disabled={isPending}
              >
                <option value="off">Off</option>
                <option value="optional">Optional</option>
                <option value="mandatory">Mandatory</option>
              </Select>
            )}
          </Field>

          <Field
            label="Remember this computer for"
            hint="0–30 days. 30 is the platform cap."
            error={failed?.fields?.twoFactorRememberDays}
          >
            {(p) => (
              <Input
                {...p}
                name="twoFactorRememberDays"
                type="number"
                min={0}
                max={30}
                defaultValue={failed?.values?.twoFactorRememberDays ?? String(rememberDefault)}
                disabled={isPending}
              />
            )}
          </Field>

          <fieldset className="flex flex-col gap-2 sm:col-span-2">
            <legend className="mb-1 text-sm font-medium">Allowed methods</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="twoFactorMethods"
                value="email"
                defaultChecked={chosenMethods.has("email")}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              Email code
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="twoFactorMethods"
                value="authenticator"
                defaultChecked={chosenMethods.has("authenticator")}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              Authenticator app
            </label>
            {failed?.fields?.twoFactorMethods ? (
              <p className="text-xs font-medium text-destructive">{failed.fields.twoFactorMethods}</p>
            ) : null}
          </fieldset>

          {mode === "mandatory" ? null : (
            <label className="flex items-start gap-3 text-sm sm:col-span-2">
              <input
                type="checkbox"
                name="twoFactorUserCanDisable"
                defaultChecked={
                  failed?.values ? failed.values.twoFactorUserCanDisable === "on" : (role?.twoFactorUserCanDisable ?? copyFrom?.twoFactorUserCanDisable ?? false)
                }
                disabled={isPending}
                className="mt-0.5 size-4 accent-primary"
              />
              <span className="flex flex-col">
                <span className="font-medium">Users may turn it off themselves</span>
                <span className="text-xs text-muted-foreground">Hidden when Mandatory — nobody may turn it off then.</span>
              </span>
            </label>
          )}

          <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground sm:col-span-2">
            Backup codes: Super Admin roles only. Not a toggle here — generation is a separate action on that person&rsquo;s own account.
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href="/app/users/roles">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : readOnly ? "Save two-factor settings" : role ? "Save changes" : "Create role"}
        </Button>
      </div>
    </form>
  );
}
