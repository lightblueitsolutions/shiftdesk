"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select } from "@/components/ui/select";
import { OverrideToggle, RoundingFields } from "@/components/settings/attendance-rule-fields";
import type { RoundingRules } from "@/lib/attendance-rules";
import { saveDoctorAction } from "@/lib/doctors/actions";
import type { BranchChoice, DoctorCategory, DoctorDetail } from "@/lib/doctors/data";
import { echoedList, type FormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

type Props = {
  doctor: DoctorDetail | null;
  initialCategory: DoctorCategory;
  branches: BranchChoice[];
  managers: { id: string; fullName: string }[];
  canEditRates: boolean;
  /** The organisation's rules, to prefill a new override. */
  defaultRounding: RoundingRules;
  /** Whether the tenant deducts TDS from on-call doctors at all; governs the per-doctor exclusion checkbox. */
  applyTdsToOncall: boolean;
  readOnly?: boolean;
  /** True when the actor's role can only touch on-call doctors (doctors.manage_oncall, not doctors.manage). */
  lockCategory?: boolean;
};

export function DoctorForm({
  doctor,
  initialCategory,
  branches,
  managers,
  canEditRates,
  defaultRounding,
  applyTdsToOncall,
  readOnly = false,
  lockCategory = false,
}: Props) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    saveDoctorAction.bind(null, doctor?.id ?? null),
    null,
  );

  const failed = state && !state.ok ? state : null;
  const echoed = failed?.values;
  const err = (name: string) => failed?.fields?.[name];
  const val = (name: string, stored: string | number | null | undefined) =>
    echoed?.[name] ?? (stored == null ? "" : String(stored));
  const flag = (name: string, stored: boolean) => (echoed ? echoed[name] === "on" : stored);

  const [category, setCategory] = useState<DoctorCategory>(
    lockCategory ? "on_call" : ((echoed?.category as DoctorCategory | undefined) ?? initialCategory),
  );
  const permanent = category === "permanent";

  const [selected, setSelected] = useState<Set<string>>(
    () =>
      new Set(
        echoed
          ? echoedList(echoed, "branchIds")
          : doctor
            ? Object.keys(doctor.rates)
            : branches.length === 1
              ? [branches[0].id]
              : [],
      ),
  );
  const [homeBranchId, setHomeBranchId] = useState(
    val("homeBranchId", doctor?.homeBranchId ?? (branches.length === 1 ? branches[0].id : null)),
  );

  // A new doctor starts with their home branch's leave and late quotas.
  const homeDefaults = branches.find((b) => b.id === homeBranchId);
  const [lateQuota, setLateQuota] = useState(
    val("lateWaiverQuota", doctor?.lateWaiverQuota ?? homeDefaults?.defaultLateWaiverQuota ?? 0),
  );
  const [leaveQuota, setLeaveQuota] = useState(
    val("casualLeaveQuota", doctor?.casualLeaveQuota ?? homeDefaults?.defaultCasualLeaveQuota ?? 0),
  );

  const chooseHome = (id: string) => {
    setHomeBranchId(id);
    if (id) setSelected((s) => new Set(s).add(id));
    const b = branches.find((x) => x.id === id);
    if (!doctor && b) {
      setLateQuota(String(b.defaultLateWaiverQuota));
      setLeaveQuota(String(b.defaultCasualLeaveQuota));
    }
  };

  const toggleBranch = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const disabled = isPending || readOnly;

  return (
    <form
      action={formAction}
      // Keyed on the failed attempt so uncontrolled inputs re-read what was typed.
      key={failed ? JSON.stringify(echoed) : "initial"}
      className="flex flex-col gap-6"
    >
      {failed ? <FormError>{failed.error}</FormError> : null}

      <fieldset disabled={disabled} className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle as="h2">Category</CardTitle>
            <CardDescription>
              {lockCategory
                ? "Your role can only add or edit on-call doctors."
                : "Permanent doctors have a home branch and a weekly roster. On-call doctors are records only: no login, and checked in at the counter."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {lockCategory ? (
              <>
                <input type="hidden" name="category" value="on_call" />
                <div className="flex flex-col gap-0.5 rounded-lg border border-primary bg-primary/5 p-4 text-sm">
                  <span className="font-medium">On-call</span>
                  <span className="text-muted-foreground">Called in when a shift needs covering.</span>
                </div>
              </>
            ) : (
              <div role="radiogroup" aria-label="Category" className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["permanent", "Permanent", "Rostered every week from a template."],
                    ["on_call", "On-call", "Called in when a shift needs covering."],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label
                    key={value}
                    className={cn(
                      "flex cursor-pointer flex-col gap-0.5 rounded-lg border p-4 text-sm transition-colors",
                      category === value ? "border-primary bg-primary/5" : "hover:bg-secondary",
                    )}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <input
                        type="radio"
                        name="category"
                        value={value}
                        checked={category === value}
                        onChange={() => setCategory(value)}
                        className="size-4 accent-primary"
                      />
                      {label}
                    </span>
                    <span className="pl-6 text-muted-foreground">{hint}</span>
                  </label>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2">Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" required error={err("fullName")} className="sm:col-span-2">
              {(p) => <Input {...p} name="fullName" defaultValue={val("fullName", doctor?.fullName)} required />}
            </Field>
            <Field label="Mobile" required hint="Used for WhatsApp." error={err("mobile")}>
              {(p) => (
                <PhoneInput {...p} name="mobile" autoComplete="off" defaultValue={val("mobile", doctor?.mobile)} required />
              )}
            </Field>
            <Field label="Email" error={err("email")}>
              {(p) => <Input {...p} name="email" type="email" defaultValue={val("email", doctor?.email)} />}
            </Field>
            <Field label="Medical council" error={err("councilName")}>
              {(p) => <Input {...p} name="councilName" defaultValue={val("councilName", doctor?.councilName)} />}
            </Field>
            <Field label="Registration number" error={err("registrationNumber")}>
              {(p) => <Input {...p} name="registrationNumber" defaultValue={val("registrationNumber", doctor?.registrationNumber)} />}
            </Field>

            {permanent ? (
              <>
                <Field label="Reporting manager" error={err("reportingManagerUserId")}>
                  {(p) => (
                    <Select {...p} name="reportingManagerUserId" defaultValue={val("reportingManagerUserId", doctor?.reportingManagerUserId)}>
                      <option value="">None</option>
                      {managers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Check-in" hint="Self check-in needs the doctor to have a login." error={err("checkinMode")}>
                  {(p) => (
                    <Select {...p} name="checkinMode" defaultValue={val("checkinMode", doctor?.checkinMode ?? "counter")}>
                      <option value="counter">At the counter</option>
                      <option value="self">Self check-in</option>
                    </Select>
                  )}
                </Field>
              </>
            ) : (
              <>
                <Field label="Usually available" error={err("availability")}>
                  {(p) => (
                    <Select {...p} name="availability" defaultValue={val("availability", doctor?.availability)}>
                      <option value="">Not specified</option>
                      <option value="morning">Mornings</option>
                      <option value="evening">Evenings</option>
                      <option value="both">Mornings and evenings</option>
                    </Select>
                  )}
                </Field>
                <Field label="Available till" hint="Leave blank if open-ended." error={err("availableTill")}>
                  {(p) => <Input {...p} name="availableTill" type="date" defaultValue={val("availableTill", doctor?.availableTill)} />}
                </Field>
              </>
            )}

            <label className="flex cursor-pointer items-center gap-3 text-sm font-medium sm:col-span-2">
              <input type="checkbox" name="isActive" defaultChecked={flag("isActive", doctor?.isActive ?? true)} className="size-4 accent-primary" />
              Active
              <span className="font-normal text-muted-foreground">Inactive doctors cannot be rostered.</span>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2">Branches and hourly rates</CardTitle>
            <CardDescription>
              {canEditRates
                ? "A rate change applies from today; earlier wages keep the old rate."
                : "Rates are set by someone with wage settings access."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <Field
              label="Home branch"
              required={permanent}
              hint={permanent ? undefined : "Optional for on-call doctors."}
              error={err("homeBranchId")}
            >
              {(p) => (
                <Select {...p} name="homeBranchId" value={homeBranchId} onChange={(e) => chooseHome(e.target.value)} required={permanent}>
                  <option value="">{permanent ? "Choose a branch" : "None"}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <fieldset className="flex flex-col gap-2" aria-describedby={err("branchIds") ? "branchIds-error" : undefined}>
              <legend className="mb-2 text-sm font-medium">Works at</legend>
              {branches.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No active branches. <Link href="/app/branches/new" className="underline">Add a branch</Link> first.
                </p>
              ) : null}
              {branches.map((b) => {
                const on = selected.has(b.id);
                const isHome = b.id === homeBranchId;
                const stored = doctor?.rates[b.id];
                return (
                  <div key={b.id} className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2">
                    <label className="flex min-w-48 flex-1 cursor-pointer items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        name="branchIds"
                        value={b.id}
                        checked={on || isHome}
                        disabled={isHome}
                        onChange={(e) => toggleBranch(b.id, e.target.checked)}
                        className="size-4 accent-primary"
                      />
                      {/* A disabled checkbox is not submitted, so the home branch rides along here. */}
                      {isHome ? <input type="hidden" name="branchIds" value={b.id} /> : null}
                      {b.name}
                      {isHome ? <span className="text-xs text-muted-foreground">Home</span> : null}
                    </label>
                    {(on || isHome) && canEditRates ? (
                      <label className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground">₹ / hour</span>
                        <Input
                          name={`rate_${b.id}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.01"
                          className="w-28"
                          aria-invalid={err(`rate_${b.id}`) ? true : undefined}
                          defaultValue={val(`rate_${b.id}`, stored)}
                          aria-label={`Hourly rate at ${b.name}`}
                        />
                      </label>
                    ) : (on || isHome) && stored != null ? (
                      <span className="text-sm text-muted-foreground">₹{stored} / hour</span>
                    ) : null}
                    {err(`rate_${b.id}`) ? (
                      <p className="w-full text-xs text-destructive">{err(`rate_${b.id}`)}</p>
                    ) : null}
                  </div>
                );
              })}
              {err("branchIds") ? (
                <p id="branchIds-error" className="text-sm text-destructive">
                  {err("branchIds")}
                </p>
              ) : null}
            </fieldset>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2">{permanent ? "Leave, lateness and pay" : "Pay"}</CardTitle>
            {permanent ? null : (
              <CardDescription>On-call doctors have no leave or lateness quotas: they are called in as needed.</CardDescription>
            )}
          </CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            {permanent ? (
              <>
                <Field label="Late arrivals waived per month" error={err("lateWaiverQuota")}>
                  {(p) => (
                    <Input {...p} name="lateWaiverQuota" type="number" inputMode="numeric" min={0} value={lateQuota} onChange={(e) => setLateQuota(e.target.value)} />
                  )}
                </Field>
                <Field label="Casual leave (days)" error={err("casualLeaveQuota")}>
                  {(p) => (
                    <Input {...p} name="casualLeaveQuota" type="number" inputMode="numeric" min={0} value={leaveQuota} onChange={(e) => setLeaveQuota(e.target.value)} />
                  )}
                </Field>
                <Field label="Casual leave is allowed per" error={err("casualLeavePeriod")}>
                  {(p) => (
                    <Select {...p} name="casualLeavePeriod" defaultValue={val("casualLeavePeriod", doctor?.casualLeavePeriod ?? "monthly")}>
                      <option value="monthly">Month</option>
                      <option value="quarterly">Quarter (Jan–Mar, Apr–Jun…)</option>
                      <option value="half_yearly">Half year (Jan–Jun, Jul–Dec)</option>
                      <option value="yearly">Year (Jan–Dec)</option>
                    </Select>
                  )}
                </Field>
                <Field label="TDS rate (%)" hint="10% under Section 194J. Change it for a lower-deduction certificate or a missing PAN." error={err("tdsRateOverride")}>
                  {(p) => (
                    <Input {...p} name="tdsRateOverride" type="number" inputMode="decimal" min={0} max={100} step="0.01" defaultValue={val("tdsRateOverride", doctor ? (doctor.tdsRateOverride ?? 10) : 10)} />
                  )}
                </Field>
              </>
            ) : (
              <>
                {/* Kept harmless at their quota-less defaults: no waiver, no leave, no rate override. */}
                <input type="hidden" name="lateWaiverQuota" value="0" />
                <input type="hidden" name="casualLeaveQuota" value="0" />
                <input type="hidden" name="casualLeavePeriod" value="monthly" />
                <input type="hidden" name="tdsRateOverride" value="" />
                {applyTdsToOncall ? (
                  <label className="flex cursor-pointer items-start gap-3 text-sm font-medium sm:col-span-2">
                    <input type="checkbox" name="tdsExcluded" defaultChecked={flag("tdsExcluded", doctor?.tdsExcluded ?? false)} className="mt-0.5 size-4 accent-primary" />
                    <span>
                      Exclude this doctor from TDS
                      <span className="block font-normal text-muted-foreground">
                        Your organisation deducts TDS from on-call doctors by default. Tick this for a doctor it shouldn&apos;t apply to.
                      </span>
                    </span>
                  </label>
                ) : (
                  <input type="hidden" name="tdsExcluded" value="off" />
                )}
              </>
            )}
            <div className="flex flex-col justify-end gap-3 text-sm">
              <label className="flex cursor-pointer items-center gap-3 font-medium">
                <input type="checkbox" name="wageCalcEnabled" defaultChecked={flag("wageCalcEnabled", doctor?.wageCalcEnabled ?? true)} className="size-4 accent-primary" />
                Calculate fees
              </label>
              {permanent ? (
                <label className="flex cursor-pointer items-center gap-3 font-medium">
                  <input type="checkbox" name="leaveAutoApprove" defaultChecked={flag("leaveAutoApprove", doctor?.leaveAutoApprove ?? false)} className="size-4 accent-primary" />
                  Approve leave automatically
                </label>
              ) : (
                <input type="hidden" name="leaveAutoApprove" value="off" />
              )}
            </div>
          </CardContent>
        </Card>

        {permanent ? (
          <Card>
            <CardHeader>
              <CardTitle as="h2">Rounding rules</CardTitle>
              <CardDescription>Only permanent doctors can have their own. On-call doctors follow their branch.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <OverrideToggle
                name="ownRounding"
                label="This doctor rounds differently"
                offHint="Follows the branch's rules, or the organisation's where the branch has none."
                defaultOn={echoed ? echoed.ownRounding === "on" : doctor?.roundingRules != null}
                disabled={isPending || readOnly}
              >
                <RoundingFields defaults={doctor?.roundingRules ?? defaultRounding} values={echoed} err={err} disabled={isPending || readOnly} />
              </OverrideToggle>
            </CardContent>
          </Card>
        ) : null}
      </fieldset>

      {readOnly ? null : (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="outline" disabled={isPending}>
            <Link href="/app/users?type=doctor">Cancel</Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : doctor ? "Save changes" : "Add doctor"}
          </Button>
        </div>
      )}
    </form>
  );
}
