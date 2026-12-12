import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";
import { PRODUCT_NAME, TAGLINE } from "@/lib/brand";

import { SignInCard } from "./sign-in-card";
import { afterSignInPath } from "@/lib/auth/return-to";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

export const metadata: Metadata = { title: `Login to ${PRODUCT_NAME}` };

/**
 * Laid out to the sign-in-flow-standard.md spec: the form on the left, the
 * brand panel on the right, inside the site's usual header/footer shell.
 *
 * No sign-out reason is ever shown here (spec §1) — whatever sent someone
 * back to this page, they see the identical plain sign-in screen.
 */
export default async function SignInPage() {
  if (await getCurrentUser()) redirect(await afterSignInPath());

  return (
    <main className="grid flex-1 lg:min-h-[calc(100dvh-80px)] lg:grid-cols-2">
      <div className="flex items-center justify-center bg-gradient-to-b from-white to-[var(--teal-bg)] px-5 py-12 sm:px-10 lg:py-8">
        <div className="w-full max-w-[500px]">
          <p className="font-heading text-[13px] font-bold uppercase tracking-[0.22em] text-[var(--teal)]">Secure sign-in</p>
          <h1 className="mt-4 font-heading text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-[var(--ink)] sm:text-[44px] sm:leading-[52px]">
            Welcome to {PRODUCT_NAME}
          </h1>
          <p className="mt-3 text-[16px] text-[var(--ink-soft)] sm:text-[18px] sm:leading-[28px]">Sign in to run your roster.</p>

          <div className="mt-8 rounded-[16px] border border-[var(--line)] bg-white p-6 pb-6 shadow-[0_24px_60px_-30px_rgba(27,79,138,0.35)] sm:p-8 sm:pb-6">
            <SignInCard />
          </div>
        </div>
      </div>

      <div className="relative flex items-center justify-center overflow-hidden bg-[linear-gradient(150deg,var(--navy-dark),var(--navy)_45%,var(--teal))] px-6 py-8 lg:px-10 lg:py-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-white/15 blur-2xl lg:size-96" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-20 size-72 rounded-full bg-white/10 blur-2xl lg:size-96" />

        <div className="relative flex w-full max-w-sm items-center gap-5 lg:max-w-none lg:flex-col lg:gap-0 lg:text-center">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-[22px] bg-[var(--navy)] p-2 shadow-[0_24px_48px_-16px_rgba(5,20,45,0.5)] ring-[3px] ring-white lg:size-[216px] lg:rounded-[48px] lg:p-3.5 lg:ring-[8px]">
            <img src="/logos/shiftdesk-app-icon.svg" alt="" className="size-full" />
          </span>
          <div className="flex min-w-0 flex-col lg:items-center">
            <p className="truncate font-heading text-[28px] font-extrabold leading-none text-white lg:mt-10 lg:text-[64px]">{PRODUCT_NAME}</p>
            <p className="mt-1 truncate text-[14px] text-white/85 lg:mt-5 lg:text-[22px]">{TAGLINE}</p>
          </div>
        </div>
      </div>
    </main>
  );
}
