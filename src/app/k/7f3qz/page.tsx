import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { currentChallenge, provisioningConfigured } from "@/lib/provisioning/gate";
import { createAdminClient } from "@/lib/supabase/admin";

import { CodeStep, EmailStep, PassphraseStep } from "./gate-forms";
import { TenantWizard, type WizardModule, type WizardPlan } from "./tenant-wizard";

export const instant = false;

// Nothing on this page says what it is for.
export const metadata: Metadata = {
  title: { absolute: "Verification" },
  robots: { index: false, follow: false, nocache: true },
};

async function loadCatalogue(): Promise<{ plans: WizardPlan[]; modules: WizardModule[] }> {
  const admin = createAdminClient();
  const [plans, modules, planModules] = await Promise.all([
    admin.from("plans").select("tier, name, list_price_inr, sort_order").order("sort_order"),
    admin.from("platform_modules").select("key, name, description, sort_order").order("sort_order"),
    admin.from("plan_modules").select("tier, module_key"),
  ]);
  return {
    plans: (plans.data ?? []).map((p) => ({
      tier: p.tier,
      name: p.name,
      listPrice: p.list_price_inr,
      defaults: (planModules.data ?? []).filter((m) => m.tier === p.tier).map((m) => m.module_key),
    })),
    modules: (modules.data ?? []).map((m) => ({ key: m.key, name: m.name, description: m.description })),
  };
}

export default async function Page() {
  await connection();
  // Without its admin address and passphrase settings the page doesn't exist (BUG-23).
  if (!provisioningConfigured()) notFound();
  const challenge = await currentChallenge();
  const stage = challenge?.stage ?? "email";

  return (
    <main className="flex flex-1 flex-col items-center bg-background px-4 py-12 sm:py-20">
      <div className="w-full max-w-2xl">
        {stage === "email" ? <EmailStep /> : null}
        {stage === "otp" ? <CodeStep /> : null}
        {stage === "passphrase" ? <PassphraseStep /> : null}
        {stage === "details" ? <TenantWizard {...await loadCatalogue()} /> : null}
      </div>
    </main>
  );
}
