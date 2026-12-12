"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { confirmTotpSetupAction, startTotpSetupAction, type TotpSetupState } from "@/lib/auth/two-factor-setup";

/**
 * Authenticator-app setup, shared by the account-settings screen
 * (/change-password) and the first-time-mandatory gate (/verify-2fa) — the
 * steps are identical either way: generate, show the QR and text secret,
 * confirm one code.
 */
export function TotpSetupPanel({ onConfirmed }: { onConfirmed: () => void }) {
  const [setup, setSetup] = useState<TotpSetupState | null>(null);
  const [code, setCode] = useState("");
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [startPending, startStart] = useTransition();
  const [confirmPending, startConfirm] = useTransition();

  const begin = () => {
    startStart(async () => {
      setSetup(await startTotpSetupAction());
    });
  };

  const confirm = () => {
    startConfirm(async () => {
      const formData = new FormData();
      formData.set("code", code);
      const result = await confirmTotpSetupAction(null, formData);
      if (result.ok) {
        onConfirmed();
      } else {
        setConfirmError(result.error);
      }
    });
  };

  if (!setup) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Use an authenticator app (Google Authenticator, Authy, 1Password, or similar) to generate a sign-in code.
        </p>
        <Button type="button" onClick={begin} disabled={startPending} className="self-start">
          {startPending ? "Starting…" : "Set up authenticator app"}
        </Button>
      </div>
    );
  }

  if (!setup.ok) {
    return <FormError>{setup.error}</FormError>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-3 rounded-lg border bg-muted/30 p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL, never a remote image */}
        <img src={setup.qrDataUrl} alt="Scan this QR code with your authenticator app" width={180} height={180} className="rounded-md bg-white p-2" />
        <p className="text-center text-xs text-muted-foreground">Can&apos;t scan it? Enter this code by hand:</p>
        <code className="rounded bg-background px-2 py-1 font-mono text-sm tracking-wider">{setup.base32}</code>
      </div>

      <Field label="Code from your authenticator app" error={confirmError ?? undefined}>
        {(p) => (
          <Input
            {...p}
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            disabled={confirmPending}
            placeholder="123456"
          />
        )}
      </Field>

      <Button type="button" onClick={confirm} disabled={confirmPending || code.length !== 6}>
        {confirmPending ? "Confirming…" : "Confirm and turn on"}
      </Button>
    </div>
  );
}
