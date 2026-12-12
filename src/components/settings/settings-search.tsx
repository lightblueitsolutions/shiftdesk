"use client";

import { Search } from "lucide-react";
import { useRef } from "react";

/**
 * A small client island for the Settings sidebar search box. It filters the
 * already-rendered (and already permission-gated, server-filtered) nav
 * items by plain text match, hiding items/groups/sections with no match,
 * instead of taking the item list as a prop — icons and permission checks
 * live on the server, so nothing crosses the server/client boundary here.
 */
export function SettingsSearch({ navId }: { navId: string }) {
  const inputRef = useRef<HTMLInputElement>(null);

  function onChange(value: string) {
    const nav = document.getElementById(navId);
    if (!nav) return;
    const q = value.trim().toLowerCase();

    const groups = Array.from(nav.querySelectorAll<HTMLElement>("[data-settings-group]"));
    for (const group of groups) {
      const items = Array.from(group.querySelectorAll<HTMLElement>("[data-settings-item]"));
      let anyVisible = false;
      for (const item of items) {
        const label = (item.dataset.settingsLabel ?? "").toLowerCase();
        const visible = q === "" || label.includes(q);
        item.hidden = !visible;
        if (visible) anyVisible = true;
      }
      group.hidden = !anyVisible;
    }

    const sections = Array.from(nav.querySelectorAll<HTMLElement>("[data-settings-section]"));
    for (const section of sections) {
      const groupsInSection = Array.from(section.querySelectorAll<HTMLElement>("[data-settings-group]"));
      const anyGroupVisible = groupsInSection.some((g) => !g.hidden);
      section.hidden = !anyGroupVisible;
    }
  }

  return (
    <div className="relative px-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        type="search"
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search settings"
        aria-label="Search settings"
        aria-controls={navId}
        className="w-full rounded-md border bg-background py-1.5 pl-8 pr-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      />
    </div>
  );
}
