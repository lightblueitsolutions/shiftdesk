// The DSN only lets a client send events, so Sentry treats it as public.
// Shared LBIT names: SENTRY_DSN on the server, NEXT_PUBLIC_SENTRY_DSN in the browser.
// The built-in address stays as a fallback until both are set in the hosting settings.
const BUILT_IN_SENTRY_DSN =
  "https://465af810de76ed1088954f932409b13d@o4512356453318656.ingest.de.sentry.io/4512593922555984";
export const SENTRY_DSN =
  process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN || BUILT_IN_SENTRY_DSN;

// Baked in by next.config.ts from VERCEL_ENV: production | preview | development.
export const SENTRY_ENVIRONMENT =
  process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "development";

export const sentryBaseOptions = {
  dsn: SENTRY_DSN,
  environment: SENTRY_ENVIRONMENT,
  release: process.env.NEXT_PUBLIC_BUILD_VERSION,
  // Local dev errors would only be noise in the alert stream.
  enabled: SENTRY_ENVIRONMENT !== "development",
  tracesSampleRate: 0.1,
  // Request bodies and cookies carry pay figures and Supabase session tokens.
  dataCollection: {
    cookies: false,
    httpBodies: [],
  },
};
