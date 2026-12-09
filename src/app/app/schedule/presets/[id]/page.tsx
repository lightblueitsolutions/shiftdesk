import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listActiveBranches, listRosterDoctors } from "@/lib/schedule/data";
import { getPreset } from "@/lib/schedule/presets";

import { PresetForm } from "./preset-form";

export const instant = false;

export const metadata: Metadata = { title: "Default shift" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PresetPage({ params }: PageProps<"/app/schedule/presets/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.manage")) return <AccessDenied />;
  const { id } = await params;
  if (id !== "new" && !UUID.test(id)) notFound();

  const [preset, branches, doctors] = await Promise.all([
    id === "new" ? Promise.resolve(null) : getPreset(id),
    listActiveBranches(),
    listRosterDoctors(),
  ]);
  if (id !== "new" && !preset) notFound();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={preset ? preset.name : "New default shift"}
        description="Set the timing for each day, then tick the doctors who work it. Each doctor's weekly pattern is replaced by this one, and it shows as a row on the schedule board."
        backTo="/app/schedule/presets"
        backLabel="Default shifts"
      />
      <PresetForm preset={preset} branches={branches} doctors={doctors} />
    </div>
  );
}
