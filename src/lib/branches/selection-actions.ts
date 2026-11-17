"use server";

import { cookies } from "next/headers";

import { BRANCH_COOKIE } from "./selection";

/** Sets the top-bar branch selection. `null` clears it back to "All Branches". */
export async function setSelectedBranchAction(branchId: string | null) {
  const store = await cookies();
  if (branchId) {
    store.set(BRANCH_COOKIE, branchId, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  } else {
    store.delete(BRANCH_COOKIE);
  }
}
