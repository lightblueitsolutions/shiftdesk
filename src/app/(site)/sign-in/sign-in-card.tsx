"use client";

import { ArrowLeft, ChevronRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import { resendOtpAction, requestOtpAction, startOverOtpAction, verifyOtpAction } from "@/lib/auth/otp";
import { signInFormAction, type SignInFormState } from "@/lib/auth/sign-in";
import { cn } from "@/lib/utils";

type View = "password" | "methods" | "identify" | "code";
type MethodsReason = "another_way" | "forgot";
type CodeMeta = { maskedEmail: string | null; sendCount: number; lastSentAt: number };

const fieldLabel = "text-[15px] font-semibold text-[var(--ink)]";
const fieldBox =
  "h-[52px] w-full rounded-[12px] border-2 border-[var(--line)] bg-white pl-[46px] pr-4 text-[16px] text-[var(--ink)] outline-none transition-colors placeholder:text-[#9aa3b2] focus:border-[var(--teal)] focus:shadow-[0_0_0_4px_rgba(25,169,157,0.12)] aria-invalid:border-[var(--red)] disabled:opacity-60";
const fieldIcon = "pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[var(--ink-soft)]";

const primaryButton =
  "flex h-14 w-full items-center justify-center rounded-[12px] bg-gradient-to-r from-[var(--navy)] via-[#1d6aa3] to-[var(--teal)] text-[17px] font-bold text-white shadow-[0_14px_30px_-12px_rgba(27,79,138,0.55)] transition-all hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70";
const secondaryButton =
  "flex h-12 w-full items-center justify-center gap-2 rounded-[12px] border-2 border-[var(--teal)] bg-[var(--teal-bg)] text-[15px] font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--teal)]/15 disabled:opacity-70";

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-[12px] bg-[var(--red-bg)] px-4 py-3 text-[14.5px] text-[var(--red)]">
      {children}
    </p>
  );
}

function BackLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center justify-center gap-1.5 self-center text-[14px] font-medium text-[var(--ink-soft)] hover:text-[var(--navy)] hover:underline"
    >
      <ArrowLeft className="size-4" /> {children}
    </button>
  );
}

/** Six boxes: typing advances, Backspace goes back, and a paste fills all six. */
function OtpBoxes({ value, onChange, invalid, disabled }: { value: string; onChange: (v: string) => void; invalid: boolean; disabled: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const setDigit = (i: number, d: string) => {
    const next = digits.slice();
    next[i] = d;
    onChange(next.join(""));
  };

  return (
    <div className="flex justify-between gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          maxLength={1}
          value={d}
          disabled={disabled}
          aria-invalid={invalid}
          aria-label={`Digit ${i + 1} of 6`}
          onChange={(e) => {
            const digit = e.target.value.replace(/\D/g, "").slice(-1);
            setDigit(i, digit);
            if (digit && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (pasted.length > 1) {
              e.preventDefault();
              onChange(pasted.padEnd(6, "").slice(0, 6));
              refs.current[Math.min(pasted.length, 5)]?.focus();
            }
          }}
          className="h-14 w-full rounded-[12px] border-2 border-[var(--line)] bg-white text-center text-[20px] font-bold text-[var(--ink)] outline-none transition-colors focus:border-[var(--teal)] focus:shadow-[0_0_0_4px_rgba(25,169,157,0.12)] aria-invalid:border-[var(--red)] disabled:opacity-60"
        />
      ))}
    </div>
  );
}

export function SignInCard() {
  const [view, setView] = useState<View>("password");
  const [methodsReason, setMethodsReason] = useState<MethodsReason>("another_way");
  const [identity, setIdentity] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");

  const [passwordState, setPasswordState] = useState<SignInFormState | null>(null);
  const [identifyError, setIdentifyError] = useState<string | null>(null);
  const [codeMeta, setCodeMeta] = useState<CodeMeta | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const [passwordPending, startPasswordTransition] = useTransition();
  const [sendPending, startSendTransition] = useTransition();
  const [resendPending, startResendTransition] = useTransition();
  const [verifyPending, startVerifyTransition] = useTransition();
  const [startingOver, startOverTransition] = useTransition();

  useEffect(() => {
    if (!codeMeta) return;
    const tick = () => setSecondsLeft(Math.max(0, 30 - Math.floor((Date.now() - codeMeta.lastSentAt) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [codeMeta]);

  const submitPassword = (formData: FormData) => {
    startPasswordTransition(async () => {
      const result = await signInFormAction(null, formData);
      setPasswordState(result);
    });
  };

  const submitSend = (formData: FormData) => {
    startSendTransition(async () => {
      const result = await requestOtpAction(null, formData);
      if (result?.ok) {
        setCodeMeta({ maskedEmail: result.maskedEmail, sendCount: result.sendCount, lastSentAt: result.lastSentAt });
        setCodeError(null);
        setIdentifyError(null);
        setView("code");
      } else {
        setIdentifyError(result?.error ?? "Sign-in is unavailable. Please try again.");
      }
    });
  };

  const submitResend = () => {
    startResendTransition(async () => {
      const result = await resendOtpAction(null);
      if (result?.ok) {
        setCodeMeta({ maskedEmail: result.maskedEmail, sendCount: result.sendCount, lastSentAt: result.lastSentAt });
        setCodeError(null);
      } else if (result?.stage === "identify") {
        setView("identify");
        setCode("");
        setCodeError(null);
      } else {
        setCodeError(result?.error ?? null);
        if (result && "sendCount" in result && result.sendCount !== undefined) {
          setCodeMeta((m) => (m ? { ...m, sendCount: result.sendCount! } : m));
        }
      }
    });
  };

  const submitVerify = (formData: FormData) => {
    startVerifyTransition(async () => {
      const result = await verifyOtpAction(null, formData);
      // A success redirects server-side and never returns a value here.
      if (result && !result.ok) {
        setCodeError(result.error);
        if (result.stage === "identify") {
          setView("identify");
          setCode("");
        }
      }
    });
  };

  if (view === "password") {
    return (
      <form
        action={submitPassword}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="identity" className={fieldLabel}>
            Enter your username, email or mobile number
          </label>
          <div className="relative">
            <User className={fieldIcon} />
            <input
              id="identity"
              name="identity"
              placeholder="Username, email or mobile"
              key={passwordState?.identity}
              defaultValue={passwordState?.identity}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              disabled={passwordPending}
              aria-invalid={passwordState?.invalidCredentials}
              className={fieldBox}
              onChange={(e) => setIdentity(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="password" className={fieldLabel}>
            Password
          </label>
          <div className="relative">
            <Lock className={fieldIcon} />
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder="Your password"
              autoComplete="current-password"
              required
              disabled={passwordPending}
              aria-invalid={passwordState?.invalidCredentials}
              className={cn(fieldBox, "pr-12")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide" : "Show"}
              className="absolute right-3 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--neutral-bg)] hover:text-[var(--ink)]"
            >
              {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
            </button>
          </div>
        </div>

        {passwordState?.error ? <ErrorText>{passwordState.error}</ErrorText> : null}

        <button type="submit" disabled={passwordPending} className={primaryButton}>
          {passwordPending ? "Signing in…" : "Sign in"}
        </button>

        <button
          type="button"
          onClick={() => {
            setMethodsReason("forgot");
            setView("methods");
          }}
          className="-mt-1 self-center text-[14px] font-medium text-[var(--ink-soft)] hover:text-[var(--navy)] hover:underline"
        >
          Forgot password?
        </button>

        <div className="relative flex items-center">
          <div className="h-px flex-1 bg-[var(--line)]" />
          <span className="px-3 text-[13px] text-[var(--ink-soft)]">or</span>
          <div className="h-px flex-1 bg-[var(--line)]" />
        </div>

        <button
          type="button"
          onClick={() => {
            setMethodsReason("another_way");
            setView("methods");
          }}
          className={secondaryButton}
        >
          <Mail className="size-[18px]" /> Sign in another way
        </button>
      </form>
    );
  }

  if (view === "methods") {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="font-heading text-[20px] font-bold text-[var(--ink)]">Sign in another way</h2>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-[var(--ink-soft)]">
            {methodsReason === "forgot"
              ? "Forgot your password? Sign in with a one-time password (OTP), then change it in My profile."
              : "Choose how to get a one-time password (OTP)."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIdentifyError(null);
            setView("identify");
          }}
          className="flex min-h-[72px] w-full items-center gap-3.5 rounded-[12px] border border-[var(--line)] p-3.5 text-left transition-colors hover:border-[var(--teal)]"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-[var(--teal-bg)] text-[var(--teal)]">
            <Mail className="size-5" />
          </span>
          <span className="flex-1">
            <span className="block text-[16px] font-semibold text-[var(--ink)]">Send an OTP via email</span>
            <span className="block text-[14px] text-[var(--ink-soft)]">To the email address on your account</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-[var(--ink-soft)]" />
        </button>

        <BackLink onClick={() => setView("password")}>Back to password</BackLink>
      </div>
    );
  }

  if (view === "identify") {
    return (
      <form action={submitSend} className="flex flex-col gap-5">
        <div>
          <h2 className="font-heading text-[20px] font-bold text-[var(--ink)]">Send an OTP via email</h2>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-[var(--ink-soft)]">
            If we find your account, we email a 6-digit OTP to its address. It works for 10 minutes.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="otp-identity" className={fieldLabel}>
            Enter your username, email or mobile number
          </label>
          <div className="relative">
            <User className={fieldIcon} />
            <input
              id="otp-identity"
              name="identity"
              placeholder="Username, email or mobile"
              defaultValue={identity}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              disabled={sendPending}
              aria-invalid={identifyError ? true : undefined}
              className={fieldBox}
              onChange={(e) => setIdentity(e.target.value)}
            />
          </div>
        </div>

        {identifyError ? <ErrorText>{identifyError}</ErrorText> : null}

        <button type="submit" disabled={sendPending} className={primaryButton}>
          {sendPending ? "Sending…" : "Send OTP"}
        </button>

        <BackLink onClick={() => setView("methods")}>Other ways to sign in</BackLink>
      </form>
    );
  }

  // view === "code"
  const sendCount = codeMeta?.sendCount ?? 1;
  const lastResend = codeError === "That was the last resend. Start again.";

  return (
    <form action={submitVerify} className="flex flex-col gap-5">
      <div>
        <h2 className="font-heading text-[20px] font-bold text-[var(--ink)]">Enter the OTP</h2>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-[var(--ink-soft)]">
          If the account exists, a 6-digit code is on its way. It works for 10 minutes.
          {codeMeta?.maskedEmail ? ` Sent to ${codeMeta.maskedEmail}.` : ""}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label className={fieldLabel}>6-digit OTP</label>
        <OtpBoxes value={code} onChange={setCode} invalid={!!codeError} disabled={verifyPending} />
        <input type="hidden" name="code" value={code} />
      </div>

      {codeError && !lastResend ? <ErrorText>{codeError}</ErrorText> : null}

      <button type="submit" disabled={verifyPending || code.length !== 6} className={primaryButton}>
        {verifyPending ? "Signing in…" : "Sign in"}
      </button>

      {lastResend || sendCount >= 3 ? (
        <p className="self-center text-[14px] text-[var(--ink-soft)]">
          That was the last resend.{" "}
          <button
            type="button"
            disabled={startingOver}
            onClick={() =>
              startOverTransition(async () => {
                await startOverOtpAction();
                setCode("");
                setCodeError(null);
                setCodeMeta(null);
                setView("methods");
              })
            }
            className="font-medium text-[var(--navy)] underline-offset-2 hover:underline disabled:opacity-60"
          >
            Start again
          </button>
        </p>
      ) : (
        <button
          type="button"
          onClick={submitResend}
          disabled={resendPending || verifyPending || secondsLeft > 0}
          className="self-center text-[14px] font-medium text-[var(--navy)] underline-offset-2 hover:underline disabled:cursor-default disabled:text-[var(--ink-soft)] disabled:no-underline"
        >
          {secondsLeft > 0 ? `Resend OTP in ${secondsLeft} s` : "Resend OTP"}
        </button>
      )}

      <BackLink
        onClick={() => {
          setCode("");
          setCodeError(null);
          setView("identify");
        }}
      >
        Back
      </BackLink>
    </form>
  );
}
