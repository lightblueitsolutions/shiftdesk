"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import { TotpSetupPanel } from "@/components/auth/totp-setup-panel";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { sendSecondFactorEmailAction, verifySecondFactorAction, type VerifySecondFactorState } from "@/lib/auth/two-factor-verify";

type Method = "email" | "authenticator";

export function VerifyTwoFactorCard({
  methods,
  needsSetup,
  canUseBackupCode,
  canRemember,
}: {
  methods: Method[];
  needsSetup: boolean;
  canUseBackupCode: boolean;
  canRemember: boolean;
}) {
  const router = useRouter();

  if (needsSetup) {
    return <TotpSetupPanel onConfirmed={() => router.push("/app")} />;
  }

  return <VerifyForm methods={methods} canUseBackupCode={canUseBackupCode} canRemember={canRemember} />;
}

function VerifyForm({ methods, canUseBackupCode, canRemember }: { methods: Method[]; canUseBackupCode: boolean; canRemember: boolean }) {
  const [method, setMethod] = useState<"email" | "authenticator" | "backup">(methods[0] ?? "authenticator");
  const [sent, setSent] = useState(false);
  const [sendPending, startSend] = useTransition();
  const [sendError, setSendError] = useState<string | null>(null);
  const [state, formAction, isPending] = useActionState<VerifySecondFactorState | null, FormData>(verifySecondFactorAction, null);

  const sendEmailCode = () => {
    startSend(async () => {
      const result = await sendSecondFactorEmailAction();
      if (result.ok) {
        setSent(true);
        setSendError(null);
      } else {
        setSendError(result.error);
      }
    });
  };

  const showMethodPicker = methods.length > 1 || canUseBackupCode;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="method" value={method} />

      {showMethodPicker ? (
        <div className="flex gap-2 text-sm">
          {methods.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMethod(m);
                setSent(false);
              }}
              className={`rounded-md px-3 py-1.5 font-medium ${method === m ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}
            >
              {m === "email" ? "Email code" : "Authenticator app"}
            </button>
          ))}
          {canUseBackupCode ? (
            <button
              key="backup"
              type="button"
              onClick={() => setMethod("backup")}
              className={`rounded-md px-3 py-1.5 font-medium ${method === "backup" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}
            >
              Backup code
            </button>
          ) : null}
        </div>
      ) : null}

      {method === "email" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">We&apos;ll email a 6-digit code to your account&apos;s address.</p>
          <Button type="button" variant="outline" onClick={sendEmailCode} disabled={sendPending} className="self-start">
            {sendPending ? "Sending…" : sent ? "Resend code" : "Send code"}
          </Button>
          {sendError ? <FormError>{sendError}</FormError> : null}
        </div>
      ) : null}

      {method === "backup" ? (
        <p className="text-sm text-muted-foreground">Enter one of the backup codes from when they were generated. Each code works once.</p>
      ) : null}

      <Field label={method === "backup" ? "Backup code" : "6-digit code"}>
        {(p) => (
          <Input
            {...p}
            name="code"
            autoComplete="one-time-code"
            placeholder={method === "backup" ? "XXXXX-XXXXX" : "123456"}
            disabled={isPending}
            required
          />
        )}
      </Field>

      {method !== "backup" && canRemember ? (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" name="remember" className="size-4 accent-primary" />
          Remember this computer
        </label>
      ) : null}

      {state && !state.ok ? <FormError>{state.error}</FormError> : null}

      <Button type="submit" size="lg" disabled={isPending}>
        {isPending ? "Verifying…" : "Verify and continue"}
      </Button>
    </form>
  );
}
