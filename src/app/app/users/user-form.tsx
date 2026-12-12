"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select } from "@/components/ui/select";
import { echoedList, type FormState } from "@/lib/forms";
import { createUserAction, updateUserAction } from "@/lib/users/actions";
import type { BranchOption, RoleOption, UserDetail } from "@/lib/users/data";

export function UserForm({
  user,
  roles,
  branches,
  actorIsEntityAdmin,
  actorIsApprover,
  isSelf,
}: {
  user: UserDetail | null;
  roles: RoleOption[];
  branches: BranchOption[];
  actorIsEntityAdmin: boolean;
  /** Only an entity admin or an approver may change who is an approver (BUG-04). */
  actorIsApprover: boolean;
  isSelf: boolean;
}) {
  const action = user ? updateUserAction.bind(null, user.id) : createUserAction;
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(action, null);

  const failed = state && !state.ok ? state : null;
  const err = (n: string) => failed?.fields?.[n];
  const val = (n: string, stored: string | null | undefined) => failed?.values?.[n] ?? stored ?? "";
  const flag = (n: string, stored: boolean) => (failed?.values ? failed.values[n] === "on" : stored);

  // After a failed post, show the branches that were ticked, not the stored ones.
  const chosenBranches = new Set(
    failed?.values ? echoedList(failed.values, "branchIds") : (user?.branchIds ?? []),
  );

  // You cannot change your own role, admin or active status (the database
  // enforces this too). Disabled inputs are not submitted, so the current
  // values travel as hidden fields instead.
  const lockSelf = isSelf;
  const lockApprover = lockSelf || !(actorIsEntityAdmin || actorIsApprover);

  // §5.7, creator-facing fields only — the self-service screen and the
  // actual sign-in challenge are a follow-up PR (see this PR's body).
  // Tracked as state so picking a different role immediately shows the
  // right combination of controls; the server re-derives the real values
  // from the chosen role's mode regardless of what travels in the form.
  const [roleId, setRoleId] = useState(val("roleId", user?.roleId));
  const roleMode = roles.find((r) => r.id === roleId)?.twoFactorMode ?? "off";
  const twoFactorOn = flag("twoFactorOn", user?.twoFactorOn ?? false);
  const twoFactorLocked = flag("twoFactorLocked", user?.twoFactorLocked ?? false);

  return (
    <form
      action={formAction}
      key={failed ? JSON.stringify(failed.values) : "initial"}
      className="flex flex-col gap-6"
    >
      {failed ? <FormError>{failed.error}</FormError> : null}

      <Card>
        <CardHeader>
          <CardTitle as="h2">Person</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" required error={err("fullName")} className="sm:col-span-2">
            {(p) => <Input {...p} name="fullName" defaultValue={val("fullName", user?.fullName)} required disabled={isPending} />}
          </Field>

          {user ? (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Username</span>
              <span className="font-mono text-sm">@{user.username}</span>
              <span className="text-xs text-muted-foreground">
                {isSelf ? "You cannot change your own username. Ask another entity admin." : "Changed below, not here."}
              </span>
            </div>
          ) : (
            <Field label="Username" required hint="What they type to sign in. Letters, numbers, dots, dashes." error={err("username")}>
              {(p) => (
                <Input {...p} name="username" defaultValue={val("username", "")} autoCapitalize="none" autoCorrect="off" spellCheck={false} required disabled={isPending} />
              )}
            </Field>
          )}

          <Field label="Phone" error={err("phone")}>
            {(p) => <PhoneInput {...p} name="phone" defaultValue={val("phone", user?.phone)} disabled={isPending} />}
          </Field>

          <Field label="Employee ID" hint="Optional. Shown in the top bar and the People list instead of initials." error={err("employeeId")}>
            {(p) => <Input {...p} name="employeeId" defaultValue={val("employeeId", user?.employeeId)} disabled={isPending} />}
          </Field>

          {user ? null : (
            <>
              <Field label="Email" hint="Optional. Leave blank if they have none." error={err("email")}>
                {(p) => <Input {...p} name="email" type="email" defaultValue={val("email", "")} disabled={isPending} />}
              </Field>
              <Field label="Temporary password" required hint="They will replace it on first sign-in. 8+ characters, a letter and a number." error={err("password")}>
                {(p) => <Input {...p} name="password" type="text" autoComplete="off" spellCheck={false} required disabled={isPending} />}
              </Field>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Access</CardTitle>
          <CardDescription>
            {lockSelf
              ? "You cannot change your own role, admin status or active status. Ask another entity admin."
              : "What this person can see and do."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Role" error={err("roleId")}>
            {(p) => (
              <Select
                {...p}
                name={lockSelf ? undefined : "roleId"}
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                disabled={isPending || lockSelf}
              >
                <option value="">No role</option>
                {roles.map((r) => (
                  // A role with permissions you don't hold can't be given (BUG-04);
                  // the current one stays listed so the form still shows it.
                  <option key={r.id} value={r.id} disabled={!r.grantable && r.id !== user?.roleId}>
                    {r.grantable ? r.name : `${r.name} (has permissions you don't hold)`}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {lockSelf ? <input type="hidden" name="roleId" value={user?.roleId ?? ""} /> : null}

          <div className="flex flex-col gap-3 sm:pt-7">
            <Toggle
              name="isEntityAdmin"
              label="Entity admin"
              hint="Full access to everything in this organisation."
              defaultChecked={flag("isEntityAdmin", user?.isEntityAdmin ?? false)}
              disabled={isPending || lockSelf || !actorIsEntityAdmin}
              hiddenValue={lockSelf || !actorIsEntityAdmin ? (user?.isEntityAdmin ?? false) : undefined}
            />
            <Toggle
              name="isApprover"
              label="Approver"
              hint="Can approve leave and shift changes."
              defaultChecked={flag("isApprover", user?.isApprover ?? false)}
              disabled={isPending || lockApprover}
              hiddenValue={lockApprover ? (user?.isApprover ?? false) : undefined}
            />
            {user ? (
              <Toggle
                name="isActive"
                label="Active"
                hint="Inactive users cannot sign in."
                defaultChecked={flag("isActive", user.isActive)}
                disabled={isPending || lockSelf}
                hiddenValue={lockSelf ? user.isActive : undefined}
              />
            ) : null}
          </div>

          <fieldset className="flex flex-col gap-2 sm:col-span-2" aria-describedby={err("branchIds") ? "branch-error" : undefined}>
            <legend className="mb-2 text-sm font-medium">Branches</legend>
            {branches.length === 0 ? (
              <p className="text-sm text-muted-foreground">No branches yet.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {branches.map((b) => (
                  <label key={b.id} className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      name="branchIds"
                      value={b.id}
                      defaultChecked={chosenBranches.has(b.id)}
                      disabled={isPending}
                      className="size-4 accent-primary"
                    />
                    <span>{b.name}</span>
                    {b.isActive ? null : <span className="text-xs text-muted-foreground">(inactive)</span>}
                  </label>
                ))}
              </div>
            )}
            {err("branchIds") ? (
              <p id="branch-error" className="text-xs font-medium text-destructive">{err("branchIds")}</p>
            ) : (
              <p className="text-xs text-muted-foreground">Entity admins see every branch whatever is ticked here.</p>
            )}
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Two-factor</CardTitle>
          <CardDescription>
            {roleMode === "off"
              ? "This role has two-factor switched off — nothing to set here. Change it on the role to turn this on."
              : roleMode === "mandatory"
                ? "This role requires two-factor for everyone in it. Fixed on, fixed locked — set on Role Master, not here."
                : "This role makes two-factor optional. Choose it for this person below."}
          </CardDescription>
        </CardHeader>
        {roleMode === "off" ? null : (
          <CardContent className="flex flex-col gap-3">
            <Toggle
              name="twoFactorOn"
              label="Two-factor on"
              hint="This person needs a second step to sign in."
              defaultChecked={twoFactorOn}
              disabled={isPending || roleMode === "mandatory"}
              hiddenValue={roleMode === "mandatory" ? true : undefined}
            />
            {roleMode === "mandatory" ? null : (
              <Toggle
                name="twoFactorLocked"
                label="They may not turn it off themselves"
                hint="Leave unticked to let them disable it later from their own account. Part 2 of §5.7 builds that screen."
                defaultChecked={twoFactorLocked}
                disabled={isPending}
              />
            )}
          </CardContent>
        )}
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline">
          <Link href="/app/users">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : user ? "Save changes" : "Create user"}
        </Button>
      </div>
    </form>
  );
}

function Toggle({
  name,
  label,
  hint,
  defaultChecked,
  disabled,
  hiddenValue,
}: {
  name: string;
  label: string;
  hint: string;
  defaultChecked: boolean;
  disabled: boolean;
  /** When the box is locked, the value to submit in its place. */
  hiddenValue?: boolean;
}) {
  const locked = hiddenValue !== undefined;
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input
        type="checkbox"
        name={locked ? undefined : name}
        defaultChecked={defaultChecked}
        disabled={disabled}
        className="mt-0.5 size-4 accent-primary"
      />
      {locked && hiddenValue ? <input type="hidden" name={name} value="on" /> : null}
      <span className="flex flex-col">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}
