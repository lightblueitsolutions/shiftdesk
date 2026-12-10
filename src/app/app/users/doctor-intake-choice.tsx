"use client";

import Link from "next/link";
import { useState } from "react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Replaces the old "is this a doctor? (yes-permanent / yes-on-call)" link
 * pair with the two-step flow Ibrahim asked for: first a plain yes/no on
 * whether this person is a doctor at all, then — only once that is yes —
 * the permanent/on-call choice as its own clear step. Picking a category
 * still hands off to the doctor form via the same `?category=` query param
 * the doctor form already reads; nothing about the data model changes.
 */
export function DoctorIntakeChoice({ onCallOnly = false }: { onCallOnly?: boolean }) {
  const [isDoctor, setIsDoctor] = useState(false);

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <label
        className={cn(
          "flex cursor-pointer items-start gap-3 rounded-lg border p-4 text-sm transition-colors",
          isDoctor ? "border-primary bg-primary/5" : "hover:bg-secondary",
        )}
      >
        <input
          type="checkbox"
          checked={isDoctor}
          onChange={(e) => setIsDoctor(e.target.checked)}
          className="mt-0.5 size-4 accent-primary"
        />
        <span className="flex flex-col gap-0.5">
          <span className="font-medium">Select this if this user is a doctor</span>
          <span className="text-muted-foreground">
            Doctors are added with their category; the matching doctor role is given automatically if they get a login.
          </span>
        </span>
      </label>

      {isDoctor && onCallOnly ? (
        <Link href="/app/doctors/new" className="block">
          <Card className="cursor-pointer transition-colors hover:border-primary hover:bg-primary/5">
            <CardHeader>
              <CardTitle as="h3">On-call</CardTitle>
              <CardDescription>Your role can only add on-call doctors. Called in when a shift needs covering.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ) : isDoctor ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Is this a permanent doctor or an on-call doctor?</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link href="/app/doctors/new?category=permanent" className="block">
              <Card className="cursor-pointer transition-colors hover:border-primary hover:bg-primary/5">
                <CardHeader>
                  <CardTitle as="h3">Permanent</CardTitle>
                  <CardDescription>Rostered every week from a template.</CardDescription>
                </CardHeader>
              </Card>
            </Link>
            <Link href="/app/doctors/new?category=on_call" className="block">
              <Card className="cursor-pointer transition-colors hover:border-primary hover:bg-primary/5">
                <CardHeader>
                  <CardTitle as="h3">On-call</CardTitle>
                  <CardDescription>Called in when a shift needs covering.</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Not a doctor? Fill in the staff details below instead.</p>
      )}
    </div>
  );
}
