"use client";

import { useActionState, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTenantAction } from "@/lib/provisioning/actions";
import { cn } from "@/lib/utils";

export type WizardPlan = { tier: "desk" | "ward" | "campus" | "enterprise"; name: string; listPrice: number | null; defaults: string[] };
export type WizardModule = { key: string; name: string; description: string };

const STEPS = ["Organisation", "Super admin", "Plan & modules", "Review"] as const;
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function TenantWizard({ plans, modules }: { plans: WizardPlan[]; modules: WizardModule[] }) {
  const [state, action, pending] = useActionState(createTenantAction, null);
  const [step, setStep] = useState(0);
  const [entityName, setEntityName] = useState("");
  const [branchName, setBranchName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [tier, setTier] = useState<WizardPlan["tier"] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [rate, setRate] = useState("");

  const plan = plans.find((p) => p.tier === tier) ?? null;
  const defaults = useMemo(() => new Set(plan?.defaults ?? []), [plan]);
  const added = modules.filter((m) => picked.has(m.key) && !defaults.has(m.key));
  const removed = modules.filter((m) => defaults.has(m.key) && !picked.has(m.key));
  const rateNumber = Number(rate.replace(/[₹,\s]/g, ""));
  const rateValid = rate.trim() !== "" && Number.isFinite(rateNumber) && rateNumber >= 0;

  const canNext = [
    entityName.trim().length >= 2 && branchName.trim().length >= 2,
    adminName.trim().length >= 2 && EMAIL.test(adminEmail.trim()),
    Boolean(plan) && picked.size > 0 && rateValid,
    true,
  ][step];

  if (state?.ok) return <Success result={state} />;

  const choosePlan = (p: WizardPlan) => {
    setTier(p.tier);
    setPicked(new Set(p.defaults));
  };
  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const serverFieldStep: Record<string, number> = { entityName: 0, branchName: 0, adminName: 1, adminEmail: 1, tier: 2, modules: 2, rate: 2 };
  const fieldError = (k: string) => (state && !state.ok ? state.fields?.[k] : undefined);

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap gap-2 text-xs">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className={cn(
              "rounded-full border px-3 py-1",
              i === step ? "border-primary bg-primary text-primary-foreground" : i < step ? "border-primary/40 text-primary" : "text-muted-foreground",
            )}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      <div className="rounded-xl border bg-card p-6 shadow-sm">
        {step === 0 ? (
          <div className="flex flex-col gap-4">
            <TextField id="entityName" label="Full entity name" value={entityName} onChange={setEntityName} error={fieldError("entityName")} />
            <TextField id="branchName" label="First branch / location full name" value={branchName} onChange={setBranchName} error={fieldError("branchName")} />
          </div>
        ) : null}

        {step === 1 ? (
          <div className="flex flex-col gap-4">
            <TextField id="adminName" label="Super admin's full name" value={adminName} onChange={setAdminName} error={fieldError("adminName")} />
            <TextField id="adminEmail" label="Super admin's email address" type="email" value={adminEmail} onChange={setAdminEmail} error={fieldError("adminEmail")} />
          </div>
        ) : null}

        {step === 2 ? (
          <div className="flex flex-col gap-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {plans.map((p) => (
                <button
                  key={p.tier}
                  type="button"
                  onClick={() => choosePlan(p)}
                  className={cn(
                    "flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors",
                    tier === p.tier ? "border-primary bg-primary/5 ring-2 ring-primary/30" : "hover:border-primary/50",
                  )}
                >
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.listPrice == null ? "Custom price" : `List ${inr(p.listPrice)}/mo`} · {p.defaults.length} modules
                  </span>
                </button>
              ))}
            </div>

            {plan ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">Modules</legend>
                {modules.map((m) => {
                  const isDefault = defaults.has(m.key);
                  const on = picked.has(m.key);
                  return (
                    <label key={m.key} className="flex items-start gap-3 rounded-md border px-3 py-2 text-sm">
                      <input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={on} onChange={() => toggle(m.key)} />
                      <span className="flex flex-1 flex-col">
                        <span className="font-medium">
                          {m.name}
                          {!isDefault && on ? <Badge tone="add">Custom grant</Badge> : null}
                          {isDefault && !on ? <Badge tone="remove">Removed from plan</Badge> : null}
                        </span>
                        <span className="text-xs text-muted-foreground">{m.description}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">{isDefault ? "In plan" : "Higher plan"}</span>
                    </label>
                  );
                })}
                {fieldError("modules") ? <p className="text-sm text-destructive">{fieldError("modules")}</p> : null}
              </fieldset>
            ) : null}

            <div className="flex flex-col gap-2">
              <Label htmlFor="rate">Agreed monthly rate (₹)</Label>
              <Input id="rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className="font-mono" aria-invalid={Boolean(fieldError("rate"))} />
              <p className="text-xs text-muted-foreground">Locked for this tenant. It won&apos;t change if plan prices change later.</p>
              {fieldError("rate") ? <p className="text-sm text-destructive">{fieldError("rate")}</p> : null}
            </div>
          </div>
        ) : null}

        {step === 3 && plan ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <Row label="Entity">{entityName.trim()}</Row>
            <Row label="First branch">{branchName.trim()}</Row>
            <Row label="Super admin">{adminName.trim()}</Row>
            <Row label="Admin email">{adminEmail.trim()}</Row>
            <Row label="Plan">{plan.name}</Row>
            <Row label="Modules">{modules.filter((m) => picked.has(m.key)).map((m) => m.name).join(", ")}</Row>
            {added.length ? <Row label="Custom grants">{added.map((m) => m.name).join(", ")}</Row> : null}
            {removed.length ? <Row label="Removed">{removed.map((m) => m.name).join(", ")}</Row> : null}
            <Row label="Agreed rate">
              <span className="font-mono">{inr(rateNumber)}</span> / month
            </Row>
          </dl>
        ) : null}

        {state && !state.ok ? (
          <p role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
            {state.fields ? (
              <button
                type="button"
                className="ml-2 underline"
                onClick={() => setStep(Math.min(...Object.keys(state.fields!).map((k) => serverFieldStep[k] ?? 3)))}
              >
                Go to field
              </button>
            ) : null}
          </p>
        ) : null}
      </div>

      <form action={action} className="flex items-center justify-between gap-3">
        <input type="hidden" name="entityName" value={entityName} />
        <input type="hidden" name="branchName" value={branchName} />
        <input type="hidden" name="adminName" value={adminName} />
        <input type="hidden" name="adminEmail" value={adminEmail} />
        <input type="hidden" name="tier" value={tier ?? ""} />
        <input type="hidden" name="rate" value={rate} />
        {[...picked].map((k) => (
          <input key={k} type="hidden" name="modules" value={k} />
        ))}

        <Button type="button" variant="outline" disabled={step === 0 || pending} onClick={() => setStep((s) => s - 1)}>
          Back
        </Button>
        {step < 3 ? (
          <Button type="button" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
            Next
          </Button>
        ) : (
          <Button type="submit" disabled={pending}>
            {pending ? "Creating…" : "Create organisation"}
          </Button>
        )}
      </form>
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  error,
  type = "text",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  type?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" aria-invalid={Boolean(error)} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </>
  );
}

function Badge({ tone, children }: { tone: "add" | "remove"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "ml-2 rounded-full px-2 py-0.5 text-[11px] font-medium",
        tone === "add" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700",
      )}
    >
      {children}
    </span>
  );
}

function Success({ result }: { result: Extract<NonNullable<Awaited<ReturnType<typeof createTenantAction>>>, { ok: true }> }) {
  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm">
      <h1 className="text-lg font-semibold">{result.entityName} is ready</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {result.welcomeEmailSent
          ? `The welcome email went to ${result.adminEmail}.`
          : `The welcome email could not be sent. Share these details with ${result.adminEmail} yourself.`}{" "}
        The password is shown only here.
      </p>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
        <Row label="Org ID">
          <span className="font-mono">{result.orgId}</span>
        </Row>
        <Row label="Login page">{result.loginUrl}</Row>
        <Row label="Username">
          <span className="font-mono">{result.adminEmail}</span>
          <span className="text-muted-foreground"> or </span>
          <span className="font-mono">{result.username}</span>
        </Row>
        <Row label="Temporary password">
          <span className="font-mono">{result.temporaryPassword}</span>
        </Row>
      </dl>
    </div>
  );
}
