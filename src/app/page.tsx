import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

/**
 * There is no public marketing site yet, so the root sends people where they
 * can actually do something. When the public pages land this becomes the
 * homepage and the redirect moves behind them.
 */
export default async function RootPage() {
  redirect((await getCurrentUser()) ? "/app" : "/sign-in");
}
