import { shiftLabel } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import type { ShiftRef } from "@/lib/requests/data";

/** Step one of raising a swap or an offer: pick the shift, by a plain GET. */
export function ShiftPicker({ action, shifts, label }: { action: string; shifts: ShiftRef[]; label: string }) {
  if (shifts.length === 0) {
    return <EmptyState title="No upcoming shifts" description="Only working shifts of Permanent doctors in the next three weeks can change hands." />;
  }
  return (
    <form method="get" action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="flex flex-1 flex-col gap-1.5 text-sm">
        <span className="font-medium">{label}</span>
        <Select name="shift" required defaultValue="">
          <option value="" disabled>
            Choose a shift
          </option>
          {shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {shiftLabel(s)}
            </option>
          ))}
        </Select>
      </label>
      <Button type="submit">Continue</Button>
    </form>
  );
}
