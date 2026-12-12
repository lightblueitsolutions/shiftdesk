import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftRight, Ban, Bot, Eye, KeyRound, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { canUseMcp, getCurrentUser } from "@/lib/auth/session";
import { PRODUCT_NAME } from "@/lib/brand";
import { createClient } from "@/lib/supabase/server";

import { continueSignIn, decideConnection } from "./actions";
import { signInStep } from "./sign-in-step";

export const instant = false;

export const metadata: Metadata = { title: `Connect an AI app to ${PRODUCT_NAME}` };

/**
 * Supabase Auth's OAuth 2.1 server sends the browser here (the dashboard's
 * Authorization Path) when an AI app asks to connect over MCP. The user signs
 * in as usual and approves; the app then gets a token for this one login, so
 * it can never reach more than the login itself could.
 */
export default async function ConnectAiPage({ searchParams }: PageProps<"/connect-ai">) {
  const { authorization_id } = await searchParams;
  const id = typeof authorization_id === "string" && /^[A-Za-z0-9_-]+$/.test(authorization_id) ? authorization_id : null;
  if (!id) {
    return (
      <Layout heading="This link is not valid" lead="Start the connection again from your AI app.">
        <BackToApp />
      </Layout>
    );
  }

  const step = await signInStep();
  if (step !== "done") {
    return (
      <Layout heading="Sign in to connect" lead={`Your AI app wants to use your ${PRODUCT_NAME} account. Sign in first and you will come straight back here.`}>
        <form action={continueSignIn}>
          <input type="hidden" name="authorization_id" value={id} />
          <Button type="submit" size="lg" className="w-full">
            {step === "signed-out" ? "Sign in" : "Finish signing in"}
          </Button>
        </form>
      </Layout>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error || !data) {
    return (
      <Layout heading="This request has expired" lead="Start the connection again from your AI app.">
        <BackToApp />
      </Layout>
    );
  }
  // Already approved before: Supabase hands back the app's redirect at once.
  if (!("authorization_id" in data)) redirect(data.redirect_url);

  const user = await getCurrentUser();
  const appName = data.client.name || "An AI app";

  if (!user || !canUseMcp(user)) {
    return (
      <Layout heading="MCP is turned off" lead={`Your ${PRODUCT_NAME} administrator has not allowed AI apps for your login. Ask them to turn on MCP for your role.`}>
        <form action={decideConnection}>
          <input type="hidden" name="authorization_id" value={id} />
          <Button type="submit" name="decision" value="deny" variant="outline" size="lg" className="w-full">
            Back to {appName}
          </Button>
        </form>
      </Layout>
    );
  }

  return (
    <Layout heading={`Connect ${appName}`} lead={`${appName} wants to use ${PRODUCT_NAME} as you.`}>
      <div className="flex items-center gap-3 rounded-[12px] bg-[var(--teal-bg)] px-4 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--navy)] font-heading text-sm font-bold text-white">
          {initials(user.fullName)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-[var(--ink)]">{user.fullName}</p>
          <p className="truncate text-[13px] text-[var(--ink-soft)]">{user.entity.name}</p>
        </div>
      </div>

      <ul className="mt-6 flex flex-col gap-4">
        <Point icon={Eye} title="Sees only what you can see">
          Schedules, attendance and leave, limited by your role and branches.
        </Point>
        <Point icon={Ban} title="Cannot change anything">
          Read-only for now. Wages and pay are never shared.
        </Point>
        <Point icon={KeyRound} title="Never sees your password">
          You can disconnect it any time from your profile.
        </Point>
      </ul>

      <form action={decideConnection} className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
        <input type="hidden" name="authorization_id" value={id} />
        <Button type="submit" name="decision" value="deny" variant="outline" size="lg" className="sm:flex-1">
          Cancel
        </Button>
        <Button type="submit" name="decision" value="approve" size="lg" className="sm:flex-1">
          Connect
        </Button>
      </form>
    </Layout>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function Point({ icon: Icon, title, children }: { icon: typeof Eye; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--teal-bg)] text-[var(--teal)]">
        <Icon className="size-4" aria-hidden />
      </span>
      <div>
        <p className="text-[15px] font-semibold text-[var(--ink)]">{title}</p>
        <p className="text-[14px] leading-5 text-[var(--ink-soft)]">{children}</p>
      </div>
    </li>
  );
}

function BackToApp() {
  return (
    <Button asChild variant="outline" size="lg" className="w-full">
      <Link href="/app">Go to {PRODUCT_NAME}</Link>
    </Button>
  );
}

/** Same two-panel layout as the sign-in page, so the AI hand-off feels like part of ShiftDesk. */
function Layout({ heading, lead, children }: { heading: string; lead: string; children: React.ReactNode }) {
  return (
    <main className="grid flex-1 lg:min-h-[calc(100dvh-80px)] lg:grid-cols-2">
      <div className="flex items-center justify-center bg-gradient-to-b from-white to-[var(--teal-bg)] px-5 py-12 sm:px-10 lg:py-8">
        <div className="w-full max-w-[500px]">
          <p className="flex items-center gap-2 font-heading text-[13px] font-bold uppercase tracking-[0.22em] text-[var(--teal)]">
            <ShieldCheck className="size-4" aria-hidden />
            MCP connection
          </p>
          <h1 className="mt-4 font-heading text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-[var(--ink)] sm:text-[40px] sm:leading-[48px]">
            {heading}
          </h1>
          <p className="mt-3 text-[16px] text-[var(--ink-soft)] sm:text-[18px] sm:leading-[28px]">{lead}</p>

          <div className="mt-8 rounded-[16px] border border-[var(--line)] bg-white p-6 shadow-[0_24px_60px_-30px_rgba(27,79,138,0.35)] sm:p-8">
            {children}
          </div>
        </div>
      </div>

      <div className="relative hidden items-center justify-center overflow-hidden bg-[linear-gradient(150deg,var(--navy-dark),var(--navy)_45%,var(--teal))] px-10 py-8 lg:flex">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 size-96 rounded-full bg-white/15 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-20 size-96 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-col items-center text-center">
          <div className="flex items-center gap-6">
            <span className="flex size-[136px] items-center justify-center rounded-[36px] bg-[var(--navy)] p-3 shadow-[0_24px_48px_-16px_rgba(5,20,45,0.5)] ring-[6px] ring-white">
              <img src="/logos/shiftdesk-app-icon.svg" alt="" className="size-full" />
            </span>
            <span className="flex size-12 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30">
              <ArrowLeftRight className="size-5" aria-hidden />
            </span>
            <span className="flex size-[136px] items-center justify-center rounded-[36px] bg-white/10 text-white shadow-[0_24px_48px_-16px_rgba(5,20,45,0.5)] ring-[6px] ring-white/80 backdrop-blur">
              <Bot className="size-16" aria-hidden />
            </span>
          </div>
          <p className="mt-10 font-heading text-[40px] font-extrabold leading-none text-white">Ask, don&apos;t click</p>
          <p className="mt-4 max-w-sm text-[18px] text-white/85">
            Your AI assistant reads your roster, attendance and leave, as you, and nothing more.
          </p>
        </div>
      </div>
    </main>
  );
}
