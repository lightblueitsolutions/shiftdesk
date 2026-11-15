/**
 * Placeholder root route.
 *
 * Phase 1 is the database and the auth plumbing — no screens yet. This exists
 * so the app builds and deploys; it is replaced by the real marketing page and
 * the `/sign-in` → `/app` split in Phase 2.
 */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary">
        ShiftDesk
      </h1>
      <p className="max-w-md text-muted-foreground">
        Duty rostering, attendance, leave and fee calculation for clinics and
        hospitals.
      </p>
    </main>
  );
}
