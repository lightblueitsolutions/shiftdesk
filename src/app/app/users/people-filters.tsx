"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type Option = { id: string; name: string };

type FilterState = {
  type: "doctor" | "staff" | null;
  branchId: string | null;
  userType: string | null;
  q: string | null;
};

/**
 * Filters apply themselves: a select change or a debounced search keystroke
 * replaces the URL, so the list reloads without a "Filter" button to find.
 * Each select still has a name, so it degrades to a plain GET form without JS.
 */
export function PeopleFilters({
  seeDoctors,
  seeUsers,
  branches,
  roles,
  filter,
}: {
  seeDoctors: boolean;
  seeUsers: boolean;
  branches: Option[];
  roles: Option[];
  filter: FilterState;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [type, setType] = useState(filter.type ?? "");
  const [branchId, setBranchId] = useState(filter.branchId ?? "");
  const [userType, setUserType] = useState(filter.userType ?? "");
  const [q, setQ] = useState(filter.q ?? "");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const navigate = (next: { type?: string; branchId?: string; userType?: string; q?: string }) => {
    const t = next.type ?? type;
    const b = next.branchId ?? branchId;
    const ut = next.userType ?? userType;
    const query = next.q ?? q;
    const params = new URLSearchParams();
    if (t) params.set("type", t);
    params.set("branch", b);
    if (ut) params.set("ut", ut);
    if (query) params.set("q", query);
    router.replace(params.toString() ? `${pathname}?${params.toString()}` : pathname, { scroll: false });
  };

  // "All user types" only offers categories that match the chosen group, so a
  // stale combination (e.g. type=doctor, ut=admin) can't linger in the URL.
  const showDoctorUt = type !== "staff";
  const showStaffUt = type !== "doctor";

  const handleTypeChange = (value: string) => {
    setType(value);
    const stillValid =
      value === "doctor" ? userType === "permanent" || userType === "on_call" : value === "staff" ? userType !== "permanent" && userType !== "on_call" : true;
    const nextUserType = stillValid ? userType : "";
    setUserType(nextUserType);
    navigate({ type: value, userType: nextUserType });
  };

  const handleBranchChange = (value: string) => {
    setBranchId(value);
    navigate({ branchId: value });
  };

  const handleUserTypeChange = (value: string) => {
    setUserType(value);
    navigate({ userType: value });
  };

  const handleSearchChange = (value: string) => {
    setQ(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => navigate({ q: value }), 300);
  };

  const hasFilters = type || branchId || userType || q;

  const clearAll = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setType("");
    setBranchId("");
    setUserType("");
    setQ("");
    router.replace(pathname, { scroll: false });
  };

  return (
    <form method="get" action="/app/users" className="flex flex-wrap items-end gap-2" onSubmit={(e) => e.preventDefault()}>
      <Input
        name="q"
        value={q}
        onChange={(e) => handleSearchChange(e.target.value)}
        placeholder="Search by name, phone or username"
        aria-label="Search"
        className="w-64"
      />
      <Select name="type" value={type} onChange={(e) => handleTypeChange(e.target.value)} aria-label="Doctors or staff" className="w-40">
        <option value="">Everyone</option>
        {seeDoctors ? <option value="doctor">Doctors</option> : null}
        {seeUsers ? <option value="staff">Non-doctors</option> : null}
      </Select>
      <Select name="branch" value={branchId} onChange={(e) => handleBranchChange(e.target.value)} aria-label="Branch" className="w-44">
        <option value="">All branches</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Select>
      <Select name="ut" value={userType} onChange={(e) => handleUserTypeChange(e.target.value)} aria-label="User type" className="w-52">
        <option value="">All user types</option>
        {seeDoctors && showDoctorUt ? (
          <>
            <option value="permanent">Permanent doctors</option>
            <option value="on_call">On-call doctors</option>
          </>
        ) : null}
        {seeUsers && showStaffUt ? <option value="admin">Entity admins</option> : null}
        {showStaffUt
          ? roles.map((r) => (
              <option key={r.id} value={r.id}>
                Role: {r.name}
              </option>
            ))
          : null}
      </Select>
      <Button type="submit" variant="outline">
        Filter
      </Button>
      {hasFilters ? (
        <Button type="button" variant="ghost" onClick={clearAll}>
          Clear filters
        </Button>
      ) : null}
    </form>
  );
}
