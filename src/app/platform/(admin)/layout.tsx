import { LogOut } from "lucide-react";

import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import { requirePlatformAdmin, signOutPlatform } from "@/lib/platform/session";

export const instant = false;

/**
 * Guards every `/platform/*` route except `/platform/sign-in`, which sits
 * outside this route group on purpose — the same reason `/app`'s layout
 * cannot also wrap `/sign-in`.
 */
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdmin();

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b bg-card px-4 lg:px-6">
        <ShiftDeskWordmark />
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Platform
        </span>
        <div className="flex-1" />
        <span className="hidden text-sm text-muted-foreground sm:inline">{admin.fullName}</span>
        <form action={signOutPlatform}>
          <button
            type="submit"
            aria-label="Sign out"
            title="Sign out"
            className="flex size-9 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10"
          >
            <LogOut className="size-[18px]" />
          </button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
