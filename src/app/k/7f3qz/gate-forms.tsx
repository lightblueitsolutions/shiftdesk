"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  requestCodeAction,
  startOverAction,
  verifyCodeAction,
  verifyPassphraseAction,
  type GateState,
} from "@/lib/provisioning/actions";

function useRefreshWhenDone(state: GateState) {
  const router = useRouter();
  useEffect(() => {
    if (state?.done) router.refresh();
  }, [state, router]);
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">{children}</div>;
}

function ErrorLine({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {error}
    </p>
  ) : null;
}

export function EmailStep() {
  const [state, action, pending] = useActionState(requestCodeAction, null);
  useRefreshWhenDone(state);
  return (
    <Shell>
      <form action={action} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Enter admin email</Label>
          <Input id="email" name="email" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} required disabled={pending} />
        </div>
        <ErrorLine error={state?.error} />
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Sending…" : "Continue"}
        </Button>
      </form>
    </Shell>
  );
}

export function CodeStep() {
  const [state, action, pending] = useActionState(verifyCodeAction, null);
  const [restarting, startRestart] = useTransition();
  const router = useRouter();
  useRefreshWhenDone(state);
  return (
    <Shell>
      <form action={action} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Enter the code sent to your email</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            className="font-mono tracking-[0.4em]"
            required
            disabled={pending}
          />
        </div>
        <ErrorLine error={state?.error} />
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Checking…" : "Verify"}
        </Button>
        <button
          type="button"
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
          disabled={restarting}
          onClick={() => startRestart(async () => { await startOverAction(); router.refresh(); })}
        >
          Start again
        </button>
      </form>
    </Shell>
  );
}

export function PassphraseStep() {
  const [state, action, pending] = useActionState(verifyPassphraseAction, null);
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  useRefreshWhenDone(state);
  // A wrong passphrase ends the session server-side; the only way on is back to the start.
  if (state?.error) {
    return (
      <Shell>
        <div className="flex flex-col gap-4">
          <ErrorLine error={state.error} />
          <Button size="lg" onClick={() => router.refresh()}>
            Start again
          </Button>
        </div>
      </Shell>
    );
  }
  return (
    <Shell>
      <form action={action} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="passphrase">Enter verification passphrase</Label>
          <div className="flex gap-2">
            <Input id="passphrase" name="passphrase" type={visible ? "text" : "password"} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required disabled={pending} />
            <Button type="button" variant="outline" onClick={() => setVisible((v) => !v)}>
              {visible ? "Hide" : "Show"}
            </Button>
          </div>
        </div>
        <ErrorLine error={state?.error} />
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Checking…" : "Continue"}
        </Button>
      </form>
    </Shell>
  );
}
