import { redirect } from "next/navigation";

/** /login is the address people type; sign-in lives at /sign-in. */
export default function LoginRedirect() {
  redirect("/sign-in");
}
