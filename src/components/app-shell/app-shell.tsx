"use client";

import { useEffect, useId, useState } from "react";

import { LightBlueFooter } from "@/components/brand/light-blue-footer";
import type { NavModule } from "@/lib/navigation";
import { cn } from "@/lib/utils";

import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";

type AppShellProps = {
  modules: NavModule[];
  settings: NavModule | null;
  fullName: string;
  username: string;
  entityName: string;
  orgId: number;
  branchLabel: string;
  children: React.ReactNode;
};

export function AppShell({
  modules,
  settings,
  children,
  ...bar
}: AppShellProps) {
  const [navOpen, setNavOpen] = useState(false);
  const navId = useId();

  // Escape closes the drawer, which is what anyone who has used one expects.
  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  return (
    <div className="flex min-h-full flex-1">
      {/* Permanent on desktop. */}
      <div className="hidden lg:block">
        <Sidebar
          modules={modules}
          settings={settings}
          label="Main navigation"
        />
      </div>

      {/*
        Off-canvas below lg. It stays mounted so the close transition runs,
        which means a closed drawer is still in the page: translated off-screen
        but focusable. `inert` takes it out of the tab order and the
        accessibility tree, or the first Tab on a phone would land on a link
        nobody can see.
      */}
      <div
        id={navId}
        inert={!navOpen}
        className={cn(
          "fixed inset-0 z-40 lg:hidden",
          navOpen ? "pointer-events-auto" : "pointer-events-none",
        )}
      >
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setNavOpen(false)}
          className={cn(
            "absolute inset-0 bg-foreground/40 transition-opacity",
            navOpen ? "opacity-100" : "opacity-0",
          )}
        />
        <div
          className={cn(
            "absolute inset-y-0 left-0 transition-transform duration-200",
            navOpen ? "translate-x-0" : "-translate-x-full",
          )}
          onClick={() => setNavOpen(false)}
        >
          <Sidebar
            modules={modules}
            settings={settings}
            label="Main navigation"
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          {...bar}
          navOpen={navOpen}
          navId={navId}
          onOpenNav={() => setNavOpen(true)}
        />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="border-t px-4 py-4">
          <LightBlueFooter />
        </footer>
      </div>
    </div>
  );
}
