"use server";

import { redirect } from "next/navigation";

import { PROVISION_PATH } from "@/lib/provisioning/gate";

/**
 * The footer's hidden entry point. Kept server-side so the page's path never
 * appears in the public site's JavaScript; the page's own gate is still the
 * protection.
 */
export async function openProvisioningAction(): Promise<void> {
  redirect(PROVISION_PATH);
}
