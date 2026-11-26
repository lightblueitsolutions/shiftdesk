"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AutoCheckoutFields, OverrideToggle, RoundingFields } from "@/components/settings/attendance-rule-fields";
import type { AutoCheckout, RoundingRules } from "@/lib/attendance-rules";
import type { BranchDetail } from "@/lib/branches/data";
import { saveBranchAction } from "@/lib/branches/actions";
import type { FormState } from "@/lib/forms";

type Manager = { id: string; fullName: string; username: string };

export function BranchForm({
  branch,
  managers,
  orgDefaults,
}: {
  branch: BranchDetail | null;
  managers: Manager[];
  orgDefaults: { rounding: RoundingRules; autoCheckout: AutoCheckout };
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    saveBranchAction.bind(null, branch?.id ?? null),
    null,
  );

  const failed = state && !state.ok ? state : null;
  const err = (name: string) => failed?.fields?.[name];
  // After a failed save show what was typed, not what was stored.
  const val = (name: string, stored: string | number | null | undefined) =>
    failed?.values?.[name] ?? (stored == null ? "" : String(stored));
  const checked = failed?.values
    ? failed.values.isActive === "on"
    : (branch?.isActive ?? true);

  return (
    <form
      action={formAction}
      // Keyed on the failed attempt so React re-reads defaultValue from it.
      key={failed ? JSON.stringify(failed.values) : "initial"}
      className="flex flex-col gap-6"
    >
      {failed ? <FormError>{failed.error}</FormError> : null}

      <Card>
        <CardHeader>
          <CardTitle as="h2">Details</CardTitle>
          <CardDescription>How this branch appears across ShiftDesk.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" required error={err("fullName")} className="sm:col-span-2">
            {(p) => (
              <Input {...p} name="fullName" defaultValue={val("fullName", branch?.fullName)} required disabled={isPending} />
            )}
          </Field>
          <Field label="Short name" required hint="Shown in the top bar and on rosters." error={err("shortName")}>
            {(p) => (
              <Input {...p} name="shortName" defaultValue={val("shortName", branch?.shortName)} required disabled={isPending} />
            )}
          </Field>
          <Field label="Branch ID" hint="Optional. Must be unique." error={err("branchCode")}>
            {(p) => (
              <Input {...p} name="branchCode" defaultValue={val("branchCode", branch?.branchCode)} autoCapitalize="characters" disabled={isPending} />
            )}
          </Field>
          <Field label="Address" error={err("address")} className="sm:col-span-2">
            {(p) => (
              <Textarea {...p} name="address" rows={3} defaultValue={val("address", branch?.address)} disabled={isPending} />
            )}
          </Field>
          <Field label="Phone" error={err("phone")}>
            {(p) => (
              <PhoneInput {...p} name="phone" defaultValue={val("phone", branch?.phone)} disabled={isPending} />
            )}
          </Field>
          <Field label="Email" error={err("email")}>
            {(p) => (
              <Input {...p} name="email" type="email" defaultValue={val("email", branch?.email)} disabled={isPending} />
            )}
          </Field>
          <Field label="Branch manager" error={err("branchManagerUserId")}>
            {(p) => (
              <Select {...p} name="branchManagerUserId" defaultValue={val("branchManagerUserId", branch?.branchManagerUserId)} disabled={isPending}>
                <option value="">No manager</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} (@{m.username})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={checked}
                disabled={isPending}
                className="size-4 accent-primary"
              />
              Active
              <span className="font-normal text-muted-foreground">
                Inactive branches cannot be rostered.
              </span>
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Rostering rules</CardTitle>
          <CardDescription>
            Applied when shifts are assigned and timesheets are calculated at this branch.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="Minimum weekly off days" required error={err("minWeeklyOffDays")}>
            {(p) => (
              <Input {...p} name="minWeeklyOffDays" type="number" inputMode="numeric" min={0} max={7} defaultValue={val("minWeeklyOffDays", branch?.minWeeklyOffDays ?? 1)} required disabled={isPending} />
            )}
          </Field>
          <Field label="Minimum rest between shifts (minutes)" hint="Leave blank for no limit." error={err("minRestMinutes")}>
            {(p) => (
              <Input {...p} name="minRestMinutes" type="number" inputMode="numeric" min={0} defaultValue={val("minRestMinutes", branch?.minRestMinutes)} disabled={isPending} />
            )}
          </Field>
          <Field label="Maximum hours per day" hint="Leave blank for no limit." error={err("maxHoursPerDay")}>
            {(p) => (
              <Input {...p} name="maxHoursPerDay" type="number" inputMode="numeric" min={1} max={24} defaultValue={val("maxHoursPerDay", branch?.maxHoursPerDay)} disabled={isPending} />
            )}
          </Field>
          <Field label="Casual leave per year (days)" required error={err("defaultCasualLeaveQuota")}>
            {(p) => (
              <Input {...p} name="defaultCasualLeaveQuota" type="number" inputMode="numeric" min={0} defaultValue={val("defaultCasualLeaveQuota", branch?.defaultCasualLeaveQuota ?? 0)} required disabled={isPending} />
            )}
          </Field>
          <Field label="Late arrivals waived per month" required error={err("defaultLateWaiverQuota")}>
            {(p) => (
              <Input {...p} name="defaultLateWaiverQuota" type="number" inputMode="numeric" min={0} defaultValue={val("defaultLateWaiverQuota", branch?.defaultLateWaiverQuota ?? 0)} required disabled={isPending} />
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Attendance rules</CardTitle>
          <CardDescription>
            Leave these off to follow Settings &gt; Attendance Rules. A permanent doctor&apos;s own rounding still wins.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <OverrideToggle
            name="ownRounding"
            label="This branch rounds differently"
            offHint="Follows the organisation's rounding rules."
            defaultOn={failed?.values ? failed.values.ownRounding === "on" : branch?.roundingRules != null}
            disabled={isPending}
          >
            <RoundingFields defaults={branch?.roundingRules ?? orgDefaults.rounding} values={failed?.values} err={err} disabled={isPending} />
          </OverrideToggle>
          <OverrideToggle
            name="ownAutoCheckout"
            label="This branch has its own auto checkout"
            offHint="Follows the organisation's auto checkout."
            defaultOn={failed?.values ? failed.values.ownAutoCheckout === "on" : branch?.autoCheckout != null}
            disabled={isPending}
          >
            <AutoCheckoutFields defaults={branch?.autoCheckout ?? orgDefaults.autoCheckout} values={failed?.values} err={err} disabled={isPending} />
          </OverrideToggle>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Late check-in alert</CardTitle>
          <CardDescription>
            Email the selected person once a doctor&apos;s lates at this branch cross both numbers below in a pay
            period. Leave all three blank to turn the alert off.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-3">
          <Field label="Minutes late or more" hint="e.g. 20" error={err("lateAlertThresholdMinutes")}>
            {(p) => (
              <Input
                {...p}
                name="lateAlertThresholdMinutes"
                type="number"
                inputMode="numeric"
                min={1}
                max={600}
                defaultValue={val("lateAlertThresholdMinutes", branch?.lateAlertThresholdMinutes)}
                disabled={isPending}
              />
            )}
          </Field>
          <Field label="Times in a month" hint="e.g. 3" error={err("lateAlertOccurrences")}>
            {(p) => (
              <Input
                {...p}
                name="lateAlertOccurrences"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                defaultValue={val("lateAlertOccurrences", branch?.lateAlertOccurrences)}
                disabled={isPending}
              />
            )}
          </Field>
          <Field label="Send the alert to" error={err("lateAlertRecipientUserId")}>
            {(p) => (
              <Select
                {...p}
                name="lateAlertRecipientUserId"
                defaultValue={val("lateAlertRecipientUserId", branch?.lateAlertRecipientUserId)}
                disabled={isPending}
              >
                <option value="">No one (alert off)</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} (@{m.username})
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Scheduled report alerts</CardTitle>
          <CardDescription>
            This person gets the daily overtime alert, the weekly and monthly overtime roll-ups, and the
            7th-consecutive-day alert for this branch. Leave blank to turn all four off.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Field label="Send scheduled alerts to" error={err("scheduledAlertRecipientUserId")}>
            {(p) => (
              <Select
                {...p}
                name="scheduledAlertRecipientUserId"
                defaultValue={val("scheduledAlertRecipientUserId", branch?.scheduledAlertRecipientUserId)}
                disabled={isPending}
                className="sm:w-80"
              >
                <option value="">No one (alerts off)</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} (@{m.username})
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Push notifications</CardTitle>
          <CardDescription>
            Schedule, leave and request updates are pushed to a doctor&apos;s installed app. Switch this off to stop
            pushes for this branch without touching anyone&apos;s subscription.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <label className="flex items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              name="pushNotificationsEnabled"
              defaultChecked={failed?.values ? failed.values.pushNotificationsEnabled === "on" : (branch?.pushNotificationsEnabled ?? true)}
              disabled={isPending}
              className="size-4 accent-primary"
            />
            Send push notifications for this branch
          </label>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" disabled={isPending}>
          <Link href="/app/branches">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : branch ? "Save changes" : "Add branch"}
        </Button>
      </div>
    </form>
  );
}
