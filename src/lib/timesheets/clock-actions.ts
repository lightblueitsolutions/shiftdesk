"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/session";
import { addDays, shiftHasEnded, todayIn } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

import { record } from "./record";

export type ClockResult = { ok: boolean; message: string };

/** Great-circle distance in metres. */
function metres(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/**
 * A doctor's own check-in or check-out (spec §8). Location is mandatory and
 * must fall inside one of the branch's check-in locations; there is no
 * fallback when the device withholds it.
 */
export async function selfClockAction(
  shiftId: string,
  position: { latitude: number; longitude: number; accuracy: number | null },
): Promise<ClockResult> {
  const user = await getCurrentUser();
  if (!user?.doctorId) return { ok: false, message: "Only a doctor's own login can use self check-in." };
  const { latitude, longitude } = position;
  if (![latitude, longitude].every((n) => Number.isFinite(n)) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return { ok: false, message: "Your location could not be read. Allow location access and try again." };
  }

  const supabase = await createClient();
  const [{ data: doctor }, { data: shift }] = await Promise.all([
    supabase.from("doctors").select("checkin_mode").eq("id", user.doctorId).maybeSingle(),
    supabase
      .from("shifts")
      .select("id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, attendance_records(actual_in_at, actual_out_at, status)")
      .eq("id", shiftId)
      .maybeSingle(),
  ]);
  if (doctor?.checkin_mode !== "self") return { ok: false, message: "Your check-in is recorded at the branch counter." };
  if (!shift || shift.doctor_id !== user.doctorId || shift.day_type !== "working" || !shift.branch_id) {
    return { ok: false, message: "That shift is not yours or no longer exists." };
  }
  const today = todayIn(user.entity.timezone);
  // Today's shift, or last night's when it runs past midnight.
  if (shift.shift_date !== today && shift.shift_date !== addDays(today, -1)) {
    return { ok: false, message: "You can only check in on the day of the shift. Use Regularisation for an earlier day." };
  }

  const { data: places } = await supabase
    .from("branch_checkin_locations")
    .select("id, label, latitude, longitude, radius_metres")
    .eq("branch_id", shift.branch_id)
    .eq("is_active", true);
  if (!places?.length) {
    return { ok: false, message: "This branch has no check-in location set up yet. Ask the branch admin, or check in at the counter." };
  }
  const nearest = places
    .map((p) => ({ ...p, distance: metres(latitude, longitude, Number(p.latitude), Number(p.longitude)) }))
    .sort((a, b) => a.distance - b.distance)[0];
  const within = nearest.distance <= nearest.radius_metres;
  if (!within) {
    return {
      ok: false,
      message: `You are about ${Math.round(nearest.distance)} m from ${nearest.label}. Check-in works within ${nearest.radius_metres} m.`,
    };
  }

  const att = Array.isArray(shift.attendance_records) ? shift.attendance_records[0] : shift.attendance_records;
  if (att?.actual_in_at && att.actual_out_at) return { ok: false, message: "This shift is already checked in and out." };
  // Check-in closes when the shift ends; after that it is a missed shift and
  // goes through regularisation (Demo audit B-06). Checking out stays open.
  if (!att?.actual_in_at && shift.start_time && shift.end_time && shiftHasEnded(shift.shift_date, shift.start_time, shift.end_time, user.entity.timezone)) {
    return { ok: false, message: "This shift has already ended. Use Regularisation to record the times you worked." };
  }

  // A doctor cannot be checked into two shifts at once. There is no safe
  // auto-checkout for this (some doctors genuinely work through the night,
  // so a fixed cutoff time would wrongly close a real shift) — so a new
  // check-in is refused outright while an earlier one is still open, rather
  // than silently letting both run at the same time.
  if (!att?.actual_in_at) {
    const { data: open } = await supabase
      .from("attendance_records")
      .select("shift_id, shifts(shift_date)")
      .eq("doctor_id", user.doctorId)
      .not("actual_in_at", "is", null)
      .is("actual_out_at", null)
      .neq("shift_id", shiftId)
      .order("actual_in_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (open) {
      const openShift = Array.isArray(open.shifts) ? open.shifts[0] : open.shifts;
      return {
        ok: false,
        message: `You're still checked in from ${openShift?.shift_date ?? "an earlier shift"} and never checked out. Check out of that shift, or regularise it, before checking in again.`,
      };
    }
  }

  const now = new Date();
  const error = att?.actual_in_at
    ? await record(user, shift.id, {
        actualIn: new Date(att.actual_in_at),
        actualOut: now,
        mode: "self",
        outPosition: position,
      })
    : await record(user, shift.id, {
        actualIn: now,
        actualOut: null,
        mode: "self",
        position: { ...position, locationId: nearest.id, within },
      });
  revalidatePath("/app/time-clock");
  revalidatePath("/app/my-schedule");
  revalidatePath("/app/timesheets", "layout");
  revalidatePath("/app");
  if (error) return { ok: false, message: `Could not save: ${error}` };
  return { ok: true, message: att?.actual_in_at ? "Checked out." : "Checked in." };
}
