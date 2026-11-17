import { Badge } from "@/components/ui/page-header";
import type { OrgSettings } from "@/lib/settings/data";
import { cn } from "@/lib/utils";

/** Branch caps per tier, as sold (spec §15; same as the platform tenant form). */
const PLANS = [
  { tier: "desk", name: "Desk", branches: 1, blurb: "A single clinic or centre." },
  { tier: "ward", name: "Ward", branches: 3, blurb: "A small group of branches." },
  { tier: "campus", name: "Campus", branches: 15, blurb: "A regional chain." },
  { tier: "enterprise", name: "Enterprise", branches: null, blurb: "Uncapped branches." },
] as const;

const STATUS: Record<string, { label: string; tone: "positive" | "warning" | "neutral"; note: string }> = {
  active: { label: "Active", tone: "positive", note: "Your subscription is in good standing." },
  grace: { label: "Grace period", tone: "warning", note: "Payment is overdue. Everything still works until the grace period ends." },
  suspended: { label: "Suspended", tone: "warning", note: "Access is limited until the subscription is renewed." },
  cancelled: { label: "Cancelled", tone: "neutral", note: "This subscription has been cancelled." },
};

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function SubscriptionPanel({ s, branches }: { s: OrgSettings; branches: { total: number; active: number } }) {
  const plan = PLANS.find((p) => p.tier === s.tier) ?? PLANS[0];
  const status = STATUS[s.subscriptionStatus] ?? STATUS.active;
  const cap = plan.branches;
  const used = branches.active;
  const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Current plan</p>
            <h2 className="mt-1 font-heading text-2xl font-semibold">{plan.name}</h2>
            <p className="text-sm text-muted-foreground">{plan.blurb}</p>
          </div>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>

        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Subscribed since</dt>
            <dd className="mt-0.5 font-medium">{formatDate(s.subscriptionStartedOn)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Org ID</dt>
            <dd className="mt-0.5 font-mono font-medium">{s.orgId}</dd>
          </div>
          {s.subscriptionStatus === "grace" ? (
            <div>
              <dt className="text-muted-foreground">Grace period ends</dt>
              <dd className="mt-0.5 font-medium">{formatDate(s.graceUntil)}</dd>
            </div>
          ) : (
            <div>
              <dt className="text-muted-foreground">Billing</dt>
              <dd className="mt-0.5 font-medium">Invoiced by Light Blue IT Solutions</dd>
            </div>
          )}
        </dl>

        <div className="mt-5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">Active branches</span>
            <span className="tabular-nums text-muted-foreground">
              {used} {cap ? `of ${cap}` : "(no limit)"}
            </span>
          </div>
          {cap ? (
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={cap}>
              <div className={cn("h-full rounded-full", pct >= 100 ? "bg-amber-500" : "bg-primary")} style={{ width: `${pct}%` }} />
            </div>
          ) : null}
          {branches.total > branches.active ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Plus {branches.total - branches.active} inactive, which don&apos;t count toward the limit.
            </p>
          ) : null}
        </div>

        <p className="mt-4 text-sm text-muted-foreground">{status.note}</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-semibold">Plans</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((p) => {
            const current = p.tier === plan.tier;
            return (
              <div
                key={p.tier}
                className={cn("flex flex-col gap-1 rounded-xl border bg-card p-4", current && "border-primary ring-1 ring-primary")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading font-semibold">{p.name}</span>
                  {current ? <Badge tone="positive">Your plan</Badge> : null}
                </div>
                <span className="text-sm">{p.branches ? `Up to ${p.branches} branch${p.branches > 1 ? "es" : ""}` : "Unlimited branches"}</span>
                <span className="text-xs text-muted-foreground">{p.blurb}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold">Change your plan</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          To upgrade, add branches beyond your limit or change billing, contact your Light Blue account manager.
        </p>
      </section>
    </div>
  );
}
