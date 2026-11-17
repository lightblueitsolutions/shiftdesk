"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createFeedbackAction } from "@/lib/feedback/actions";
import type { FormState } from "@/lib/forms";

type Kind = "complaint" | "review";

export function FeedbackForm({
  targets,
  categories,
  kind: initialKind,
  action = createFeedbackAction,
  onCancel,
}: {
  targets: { doctorId: string; doctorName: string; branchId: string; branchName: string }[];
  categories: Record<Kind, string[]>;
  kind: Kind;
  /** Defaults to the full-page action (redirects to the feedback detail page). Pass a variant to land elsewhere, e.g. the dashboard's quick-entry panel. */
  action?: (state: FormState | null, formData: FormData) => Promise<FormState>;
  /** When set, Cancel calls this instead of linking to /app/feedback — for use inside an overlay panel. */
  onCancel?: () => void;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(action, null);
  const failed = state && !state.ok ? state : null;
  const v = failed?.values ?? {};
  const err = (n: string) => failed?.fields?.[n];
  const [kind, setKind] = useState<Kind>((v.kind as Kind) || initialKind);
  const [category, setCategory] = useState(v.category ?? "");

  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <Field label="Kind" required error={err("kind")}>
            {(p) => (
              <Select {...p} name="kind" defaultValue={kind} onChange={(e) => setKind(e.target.value as Kind)} disabled={isPending}>
                <option value="complaint">Complaint</option>
                <option value="review">Review</option>
              </Select>
            )}
          </Field>
          <Field label={kind === "review" ? "Stars" : "Severity"} required error={err("rating")} hint={kind === "review" ? "5 is best." : "5 is most serious."}>
            {(p) => (
              <Select {...p} name="rating" defaultValue={v.rating ?? ""} disabled={isPending}>
                <option value="">Choose</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Doctor and branch" required error={err("target")} className="sm:col-span-2">
            {(p) => (
              <Select {...p} name="target" defaultValue={v.target ?? ""} disabled={isPending}>
                <option value="">Choose</option>
                {targets.map((t) => (
                  <option key={`${t.doctorId}|${t.branchId}`} value={`${t.doctorId}|${t.branchId}`}>
                    {t.doctorName} · {t.branchName}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Category" required error={err("category")}>
            {(p) => (
              <Select {...p} name="category" defaultValue={category} onChange={(e) => setCategory(e.target.value)} disabled={isPending}>
                <option value="">Choose</option>
                {categories[kind].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {category === "Other" ? (
            <Field label="What was it about" required error={err("categoryOther")}>
              {(p) => <Input {...p} name="categoryOther" maxLength={120} defaultValue={v.categoryOther ?? ""} disabled={isPending} />}
            </Field>
          ) : (
            <div className="hidden sm:block" />
          )}
          <Field label="Details" error={err("comment")} className="sm:col-span-2">
            {(p) => <Textarea {...p} name="comment" rows={4} maxLength={2000} defaultValue={v.comment ?? ""} disabled={isPending} />}
          </Field>
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {kind === "review"
              ? "The doctor will see this review. Their reporting manager can hide it."
              : "The doctor will not see this complaint unless their reporting manager chooses to show it."}
          </p>
        </CardContent>
      </Card>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button type="button" variant="outline" disabled={isPending} onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button asChild variant="outline" disabled={isPending}>
            <Link href="/app/feedback">Cancel</Link>
          </Button>
        )}
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
