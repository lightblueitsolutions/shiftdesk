import { redirect } from "next/navigation";

export const instant = false;

/** Doctors now live in the single People list; old links land on its doctor filter. */
export default async function DoctorsPage({ searchParams }: PageProps<"/app/doctors">) {
  const { category, saved } = await searchParams;
  const q = new URLSearchParams({ type: "doctor" });
  if (category === "permanent" || category === "on_call") q.set("ut", category);
  if (typeof saved === "string") q.set("saved", saved);
  redirect(`/app/users?${q.toString()}`);
}
