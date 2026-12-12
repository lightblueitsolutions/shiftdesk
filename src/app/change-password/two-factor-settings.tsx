"use client";

import { useState, useTransition } from "react";

import { TotpSetupPanel } from "@/components/auth/totp-setup-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormError } from "@/components/ui/field";
import { disableTwoFactorSelfAction, generateBackupCodesAction } from "@/lib/auth/two-factor-setup";

type Props = {
  mode: "off" | "optional" | "mandatory";
  on: boolean;
  totpConfirmed: boolean;
  selfCanDisable: boolean;
  isEntityAdmin: boolean;
};

/**
 * Self-service two-factor settings (§5.7), on the same screen as "Change
 * Password" — the one self-service account screen this app already has.
 */
export function TwoFactorSettings({ mode, on, totpConfirmed, selfCanDisable, isEntityAdmin }: Props) {
  const [nowOn, setNowOn] = useState(on);
  const [confirmed, setConfirmed] = useState(totpConfirmed);
  const [disablePending, startDisable] = useTransition();
  const [disableError, setDisableError] = useState<string | null>(null);

  if (mode === "off") return null;

  const disable = () => {
    startDisable(async () => {
      const result = await disableTwoFactorSelfAction();
      if (result.ok) {
        setNowOn(false);
        setDisableError(null);
      } else {
        setDisableError(result.error);
      }
    });
  };

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle as="h2">Two-factor authentication</CardTitle>
          <CardDescription>
            {mode === "mandatory"
              ? "Your role requires a second step at sign-in."
              : nowOn
                ? "On for your account."
                : "Add a second step when you sign in."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {!confirmed ? (
            <TotpSetupPanel
              onConfirmed={() => {
                setConfirmed(true);
                setNowOn(true);
              }}
            />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Authenticator app is set up and confirmed.</p>
              {mode === "optional" && nowOn && selfCanDisable ? (
                <>
                  <Button type="button" variant="outline" onClick={disable} disabled={disablePending} className="self-start">
                    {disablePending ? "Turning off…" : "Turn off two-factor authentication"}
                  </Button>
                  {disableError ? <FormError>{disableError}</FormError> : null}
                </>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {isEntityAdmin ? <BackupCodesCard /> : null}
    </div>
  );
}

function BackupCodesCard() {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startGenerate] = useTransition();

  const generate = () => {
    startGenerate(async () => {
      const result = await generateBackupCodesAction();
      if (result.ok) {
        setCodes(result.codes);
        setError(null);
      } else {
        setError(result.error);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Backup codes</CardTitle>
        <CardDescription>
          For a Super Admin only. Each code works once, in place of your authenticator app, if you&apos;re ever without it.
          Generating a new set replaces the old one — every old code, used or not, stops working.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {codes ? (
          <>
            <p className="text-sm font-medium text-destructive">
              Save these now — they are shown only this once.
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-sm">
              {codes.map((code) => (
                <span key={code}>{code}</span>
              ))}
            </div>
          </>
        ) : null}
        <Button type="button" variant="outline" onClick={generate} disabled={pending} className="self-start">
          {pending ? "Generating…" : codes ? "Generate a new set" : "Generate backup codes"}
        </Button>
        {error ? <FormError>{error}</FormError> : null}
      </CardContent>
    </Card>
  );
}
