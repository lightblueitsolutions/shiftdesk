"use client";

import { Eye, EyeOff, Lock, User } from "lucide-react";
import { useActionState, useState } from "react";

import { signInFormAction } from "@/lib/auth/sign-in";
import { cn } from "@/lib/utils";

const input =
  "h-[60px] w-full rounded-[16px] border-2 border-[var(--line)] bg-white pl-14 pr-4 text-[16px] text-[var(--ink)] outline-none transition-colors placeholder:text-[#9aa3b2] focus:border-[var(--teal)] focus:shadow-[0_0_0_4px_rgba(25,169,157,0.12)] aria-invalid:border-[var(--red)] disabled:opacity-60";

export function SignInForm() {
  const [state, formAction, isPending] = useActionState(signInFormAction, null);
  const [show, setShow] = useState(false);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <label htmlFor="username" className="text-[16px] font-medium text-[var(--ink)]">
          Enter your username
        </label>
        <div className="relative">
          <User className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-[var(--ink-soft)]" />
          <input
            id="username"
            name="username"
            placeholder="Your username"
            // Keyed on the attempt so React replaces the field and shows the
            // echoed value, instead of keeping the now-stale DOM node.
            key={state?.username}
            defaultValue={state?.username}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            disabled={isPending}
            aria-invalid={state?.invalidCredentials}
            className={input}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <label htmlFor="password" className="text-[16px] font-medium text-[var(--ink)]">
          Password
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-[var(--ink-soft)]" />
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            placeholder="Your password"
            autoComplete="current-password"
            required
            disabled={isPending}
            aria-invalid={state?.invalidCredentials}
            className={cn(input, "pr-14")}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--neutral-bg)] hover:text-[var(--ink)]"
          >
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
      </div>

      {state ? (
        // Deliberately one message for both an unknown username and a wrong
        // password. Telling them apart would say which usernames exist across
        // every clinic on the platform.
        <p role="alert" className="rounded-[12px] bg-[var(--red-bg)] px-4 py-3 text-[14.5px] text-[var(--red)]">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="h-[60px] rounded-full bg-gradient-to-r from-[var(--navy)] via-[#1d6aa3] to-[var(--teal)] text-[18px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(27,79,138,0.6)] transition-all hover:-translate-y-0.5 hover:shadow-[0_20px_38px_-14px_rgba(25,169,157,0.7)] disabled:translate-y-0 disabled:opacity-70"
      >
        {isPending ? "Signing in…" : "Sign In"}
      </button>

      <a href="/forgot-password" className="-mt-1 self-center text-[14px] font-medium text-[var(--ink-soft)] hover:text-[var(--navy)] hover:underline">
        Forgot password?
      </a>
    </form>
  );
}
