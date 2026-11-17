import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MessageCircle, Plus } from "lucide-react";

import { RowActions } from "@/components/masters/row-actions";
import { SettingsShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Pager, pageParam } from "@/components/ui/pager";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { listDoctors, type DoctorCategory } from "@/lib/doctors/data";
import { deleteDoctorAction } from "@/lib/masters/delete-actions";
import { whatsAppHref } from "@/lib/phone";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "Doctors" };

const CATEGORY_LABEL: Record<DoctorCategory, string> = { permanent: "Permanent", on_call: "On-call" };
const AVAILABILITY_LABEL = { morning: "Mornings", evening: "Evenings", both: "Mornings & evenings" };

export default async function DoctorsPage({ searchParams }: PageProps<"/app/doctors">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "doctors.view")) notFound();

  const { category: raw, saved, page: pageRaw } = await searchParams;
  const category: DoctorCategory | null = raw === "permanent" || raw === "on_call" ? raw : null;
  const page = pageParam(pageRaw);
  const branchId = await getActiveSelectedBranchId();
  const { rows: doctors, more } = await listDoctors(category, page, branchId);
  const canManage = can(user, "doctors.manage");

  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (category) q.set("category", category);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `/app/doctors?${s}` : "/app/doctors";
  };

  const addButton = canManage ? (
    <Button asChild>
      <Link href="/app/doctors/new">
        <Plus />
        Add doctor
      </Link>
    </Button>
  ) : null;

  const tab = (value: DoctorCategory | null, label: string) => (
    <Link
      key={label}
      href={value ? `/app/doctors?category=${value}` : "/app/doctors"}
      aria-current={category === value ? "page" : undefined}
      className={cn(
        "-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
        category === value
          ? "border-primary text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="Doctors"
        description="Permanent doctors are rostered every week; on-call doctors are called in when needed."
        actions={addButton}
      />
      <SettingsShell user={user} activeHref="/app/doctors">
        <nav aria-label="Doctor category" className="flex gap-6 border-b">
          {tab(null, "All")}
          {tab("permanent", "Permanent")}
          {tab("on_call", "On-call")}
        </nav>

        {typeof saved === "string" ? (
          <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
            Saved <strong>{saved}</strong>.
          </p>
        ) : null}

        {doctors.length === 0 ? (
          <EmptyState
            title={page > 1 ? "No more doctors" : category ? `No ${CATEGORY_LABEL[category].toLowerCase()} doctors` : "No doctors yet"}
            description="Add a doctor, assign their branches and set their hourly rate at each."
            action={page > 1 ? undefined : addButton}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Doctor</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Branches</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {doctors.map((d) => (
                <TableRow key={d.id} data-inactive={!d.isActive}>
                  <TableCell>
                    <Link href={`/app/doctors/${d.id}`} className="font-medium text-foreground underline-offset-4 hover:underline">
                      {d.fullName}
                    </Link>
                    {d.category === "on_call" && d.availability ? (
                      <div className="text-xs text-muted-foreground">
                        {AVAILABILITY_LABEL[d.availability]}
                        {d.availableTill ? ` till ${formatDate(d.availableTill)}` : ""}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge tone={d.category === "permanent" ? "positive" : "neutral"}>{CATEGORY_LABEL[d.category]}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <a
                      href={whatsAppHref(d.mobile)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
                      aria-label={`WhatsApp ${d.fullName} on ${d.mobile}`}
                    >
                      <MessageCircle className="size-3.5 text-muted-foreground" />
                      {d.mobile}
                    </a>
                  </TableCell>
                  <TableCell className="text-xs">
                    {d.branches.length ? d.branches.join(", ") : "—"}
                    {d.homeBranch ? <div className="text-muted-foreground">Home: {d.homeBranch}</div> : null}
                  </TableCell>
                  <TableCell>
                    {d.isActive ? <Badge tone="positive">Active</Badge> : <Badge>Inactive</Badge>}
                  </TableCell>
                  <TableCell>
                    <RowActions editHref={`/app/doctors/${d.id}`} name={d.fullName} onDelete={canManage ? deleteDoctorAction.bind(null, d.id) : undefined} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <Pager page={page} more={more} href={pageHref} />
      </SettingsShell>
    </div>
  );
}

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}
