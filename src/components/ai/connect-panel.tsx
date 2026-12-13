"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { allowConnectAction, cancelConnectAction, type ConnectState } from "@/lib/ai/connect-actions";

export interface ConnectWho {
  name: string;
  username: string;
  organisation: string;
  role: string | null;
}

/** Who is connecting what: the same three lines on every step. */
export function WhoBlock({ who, appName }: { who: ConnectWho; appName: string }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg border bg-muted/40 p-3 text-sm">
      <dt className="text-muted-foreground">Signed in as</dt>
      <dd className="min-w-0 break-words">
        {who.name} <span className="font-mono text-xs text-muted-foreground">({who.username})</span>
      </dd>
      <dt className="text-muted-foreground">Company</dt>
      <dd className="min-w-0 break-words">{who.organisation}</dd>
      <dt className="text-muted-foreground">AI app</dt>
      <dd className="min-w-0 break-words">{appName}</dd>
    </dl>
  );
}

/**
 * The decision steps of the AI connect page (LBIT v6.1 §22.2): the refusal, the Allow screen,
 * Done. Plain words throughout; no error codes and nothing about any other organisation.
 */
export function ConnectPanel({
  authorizationId,
  view,
  appName,
  redirectUrl,
  refusal,
  who,
}: {
  authorizationId: string;
  view: "redirect" | "refused" | "allow";
  appName: string;
  redirectUrl?: string;
  refusal?: string;
  who?: ConnectWho;
}) {
  const [allowed, allow, allowing] = useActionState<ConnectState, FormData>(allowConnectAction, {});
  const [cancelled, cancel, cancelling] = useActionState<ConnectState, FormData>(cancelConnectAction, {});

  const goTo = allowed.done?.url ?? (cancelled.cancelled || undefined) ?? redirectUrl;
  useEffect(() => {
    if (!goTo) return;
    const t = setTimeout(() => window.location.assign(goTo), allowed.done ? 1500 : 0);
    return () => clearTimeout(t);
  }, [goTo, allowed.done]);

  const hidden = <input type="hidden" name="authorization_id" value={authorizationId} />;
  const whoBlock = who ? <WhoBlock who={who} appName={appName} /> : null;

  if (allowed.done) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <CheckCircle2 aria-hidden className="size-10 text-[var(--success-ink)]" />
        <h2 className="font-heading text-xl font-semibold">Connected</h2>
        <p className="text-sm text-muted-foreground">Go back to {allowed.done.appName} to start.</p>
        <Button asChild className="w-full">
          <a href={allowed.done.url}>Go back to {allowed.done.appName}</a>
        </Button>
      </div>
    );
  }
  if (cancelled.cancelled !== undefined) {
    return (
      <p className="text-center text-sm text-muted-foreground" role="status">
        Cancelled. Nothing was connected. You can close this page.
      </p>
    );
  }
  if (view === "redirect") {
    return (
      <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 aria-hidden className="size-4 animate-spin" />
        Going back to your AI app…
      </p>
    );
  }
  if (view === "refused") {
    return (
      <div className="flex flex-col gap-4">
        {whoBlock}
        <p role="alert" className="rounded-md bg-[var(--amber-bg)] px-3 py-2 text-sm text-[var(--amber)]">
          {refusal}
        </p>
        <form action={cancel}>
          {hidden}
          <Button type="submit" variant="outline" className="w-full" disabled={cancelling}>
            Close
          </Button>
        </form>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {whoBlock}
      <p className="text-sm">
        It can see and do what you can in ShiftDesk, under your role{who?.role ? `, ${who.role}` : ""}. Every action is
        recorded under your name. You can disconnect it at any time in Settings.
      </p>
      {allowed.error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {allowed.error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <form action={allow} className="flex-1">
          {hidden}
          <Button type="submit" className="w-full" disabled={allowing || cancelling}>
            {allowing ? <Loader2 className="animate-spin" /> : null}
            Allow
          </Button>
        </form>
        <form action={cancel} className="flex-1">
          {hidden}
          <Button type="submit" variant="outline" className="w-full" disabled={allowing || cancelling}>
            Cancel
          </Button>
        </form>
      </div>
    </div>
  );
}
