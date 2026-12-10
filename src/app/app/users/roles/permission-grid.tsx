"use client";

import { useState } from "react";

import type { PermissionGroup } from "@/lib/users/data";

type Col = "view" | "edit" | "delete" | "approve";
const COLS: { key: Col; label: string }[] = [
  { key: "view", label: "View" },
  { key: "edit", label: "Create & edit" },
  { key: "delete", label: "Delete" },
  { key: "approve", label: "Approve" },
];

/** "schedule.publish" → resource "schedule", column "approve". Others land in "Other". */
function column(code: string): Col | null {
  const action = code.split(".").pop();
  if (action === "view") return "view";
  if (action === "manage" || action === "create") return "edit";
  if (action === "delete") return "delete";
  if (action === "approve" || action === "publish") return "approve";
  return null;
}

type Row = { resource: string; title: string; cells: Partial<Record<Col, { code: string; label: string }>>; other: { code: string; label: string }[] };

function rowsFor(group: PermissionGroup): Row[] {
  const byResource = new Map<string, Row>();
  for (const p of group.permissions) {
    const resource = p.code.split(".").slice(0, -1).join(".");
    const row = byResource.get(resource) ?? { resource, title: "", cells: {}, other: [] };
    const col = column(p.code);
    // Settings carry several "manage" rights, one per area: each is its own row.
    if (col && !row.cells[col]) row.cells[col] = p;
    else row.other.push(p);
    byResource.set(resource, row);
  }
  for (const row of byResource.values()) {
    const first = row.cells.view ?? row.cells.edit ?? row.cells.approve ?? row.cells.delete ?? row.other[0];
    row.title = TITLES[row.resource] ?? first?.label.replace(/^(View|Create and edit|Edit|Manage|Approve or reject|Publish|Delete) (the )?/, "") ?? row.resource;
    row.title = row.title.charAt(0).toUpperCase() + row.title.slice(1);
  }
  return [...byResource.values()];
}

const TITLES: Record<string, string> = {
  oncall: "On-call pool",
  "settings.entity": "Entity-wide toggles",
  "settings.organisation": "Organisation profile",
  "settings.shift": "Shift master and round-off",
  "settings.wage": "Wage master and doctor rates",
  activity_log: "Activity log",
  templates: "Message templates",
};

/**
 * Zoho-style permission matrix: one heading per department, one row per
 * area, columns View / Create & edit / Delete / Approve / Full. Edit, Delete
 * and Approve each imply View, so View can't be cleared while any is on.
 */
export function PermissionGrid({
  groups,
  initial,
  canGrant,
  readOnly,
}: {
  groups: PermissionGroup[];
  initial: string[];
  canGrant: (code: string) => boolean;
  readOnly: boolean;
}) {
  const [chosen, setChosen] = useState(() => new Set(initial));

  const toggle = (row: Row, code: string, on: boolean) => {
    setChosen((prev) => {
      const next = new Set(prev);
      if (on) {
        next.add(code);
        if (row.cells.view && code !== row.cells.view.code && canGrant(row.cells.view.code)) next.add(row.cells.view.code);
      } else next.delete(code);
      return next;
    });
  };

  const all = (row: Row) => [...Object.values(row.cells), ...row.other].map((p) => p!.code);
  const setFull = (row: Row, on: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      for (const c of all(row)) {
        if (!canGrant(c)) continue;
        if (on) next.add(c);
        else next.delete(c);
      }
      return next;
    });

  return (
    <div className="flex flex-col gap-5">
      {[...chosen].map((c) => (
        <input key={c} type="hidden" name="permissionCodes" value={c} />
      ))}
      {groups.map((g) => (
        <section key={g.module} className="overflow-x-auto rounded-lg border">
          <h3 className="border-b bg-muted/50 px-3 py-2 font-heading text-sm font-semibold">{g.module}</h3>
          <table className="w-full min-w-[640px] table-fixed text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="w-[200px] px-3 py-2 text-left font-medium">Area</th>
                <th className="w-16 px-2 py-2 font-medium">Full</th>
                {COLS.map((c) => (
                  <th key={c.key} className="w-24 px-2 py-2 font-medium">
                    {c.label}
                  </th>
                ))}
                <th className="px-3 py-2 text-left font-medium">Other</th>
              </tr>
            </thead>
            <tbody>
              {rowsFor(g).map((row) => {
                const codes = all(row);
                const full = codes.every((c) => chosen.has(c));
                const some = codes.some((c) => chosen.has(c));
                const impliesView = (["edit", "delete", "approve"] as Col[]).some((k) => row.cells[k] && chosen.has(row.cells[k]!.code));
                return (
                  <tr key={row.resource} className="border-b last:border-0">
                    <td className="px-3 py-2">{row.title}</td>
                    <td className="px-2 py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Full access to ${row.title}`}
                        checked={full}
                        ref={(el) => {
                          if (el) el.indeterminate = some && !full;
                        }}
                        disabled={readOnly || codes.some((c) => !canGrant(c))}
                        onChange={(e) => setFull(row, e.target.checked)}
                        className="size-4 accent-primary"
                      />
                    </td>
                    {COLS.map((c) => {
                      const p = row.cells[c.key];
                      if (!p) return <td key={c.key} className="px-2 py-2 text-center text-muted-foreground/40">–</td>;
                      const locked = readOnly || !canGrant(p.code) || (c.key === "view" && impliesView);
                      return (
                        <td key={c.key} className="px-2 py-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={p.label}
                            title={c.key === "view" && impliesView ? "Needed by the rights ticked in this row" : p.label}
                            checked={chosen.has(p.code)}
                            disabled={locked}
                            onChange={(e) => toggle(row, p.code, e.target.checked)}
                            className="size-4 accent-primary"
                          />
                        </td>
                      );
                    })}
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {row.other.map((p) => (
                          <label key={p.code} className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={chosen.has(p.code)}
                              disabled={readOnly || !canGrant(p.code)}
                              onChange={(e) => toggle(row, p.code, e.target.checked)}
                              className="size-4 accent-primary"
                            />
                            {p.label}
                          </label>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
