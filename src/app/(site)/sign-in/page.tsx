import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";
import { PRODUCT_NAME, TAGLINE } from "@/lib/brand";

import { SignInForm } from "./sign-in-form";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

export const metadata: Metadata = { title: `Login to ${PRODUCT_NAME}` };

/** Laid out as HomeDesk's login: the form on the left, the brand panel on the right. */
export default async function SignInPage() {
  if (await getCurrentUser()) redirect("/app");

  return (
    <main className="grid flex-1 lg:min-h-[calc(100dvh-80px)] lg:grid-cols-2">
      <div className="flex items-center justify-center bg-gradient-to-b from-[#fbfdfe] to-white px-5 py-16 sm:px-10">
        <div className="w-full max-w-[460px]">
          <p className="font-heading text-[13px] font-bold uppercase tracking-[0.2em] text-[var(--teal)]">Secure workspace</p>
          <h1 className="mt-3 font-heading text-[34px] font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-[40px]">Welcome to {PRODUCT_NAME}</h1>
          <p className="mt-2 text-[17px] text-[var(--ink-soft)]">Sign in to manage your duty roster.</p>
          <div className="mt-10 rounded-[24px] border border-[#e1eeee] bg-white p-7 shadow-[0_24px_60px_-30px_rgba(25,169,157,0.35)] sm:p-9">
            <SignInForm />
          </div>
        </div>
      </div>

      <div className="relative hidden items-center justify-center overflow-hidden bg-gradient-to-br from-[var(--navy)] via-[#1d6aa3] to-[var(--teal)] lg:flex">
        <div aria-hidden="true" className="absolute -right-24 -top-24 size-96 rounded-full bg-[var(--green)]/25 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-32 -left-24 size-96 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-col items-center text-center">
          <span className="flex size-[230px] items-center justify-center rounded-[52px] bg-white shadow-[0_40px_80px_-24px_rgba(5,20,45,0.55)]">
            <img src="/logos/shiftdesk-app-icon.svg" alt="" className="size-[176px]" />
          </span>
          <p className="mt-12 font-heading text-[60px] font-bold leading-none tracking-[-0.02em] text-white">{PRODUCT_NAME}</p>
          <p className="mt-5 text-[22px] text-white/85">{TAGLINE}</p>
        </div>
      </div>
    </main>
  );
}
