import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { can, getCurrentUser } from "@/lib/auth/session";
import { ALL_MODULES } from "@/lib/navigation";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

/**
 * Stands in for the twelve modules whose screens are not built yet.
 *
 * It exists so the sidebar navigates somewhere real instead of 404ing, and so
 * permission gating is exercised on every module from the start rather than
 * retrofitted screen by screen.
 */
function moduleFor(segment: string) {
  return ALL_MODULES.find((item) => item.segment === segment) ?? null;
}

export async function generateMetadata({
  params,
}: PageProps<"/app/[module]">): Promise<Metadata> {
  const { module } = await params;
  return { title: moduleFor(module)?.label ?? "Not found" };
}

export default async function ModulePlaceholderPage({
  params,
}: PageProps<"/app/[module]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const { module } = await params;
  const item = moduleFor(module);
  if (!item || !can(user, item.permission)) notFound();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">
        {item.label}
      </h1>

      <Card>
        <CardHeader>
          <CardTitle>Coming soon</CardTitle>
          <CardDescription>
            This module&apos;s screens are still being built. Its data model,
            permissions and tenant isolation are already in place.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          You are seeing this page because your role grants{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
            {item.permission}
          </code>
          .
        </CardContent>
      </Card>
    </div>
  );
}
