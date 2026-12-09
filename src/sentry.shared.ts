// The DSN only lets a client send events, so Sentry treats it as public.
export const SENTRY_DSN =
  "https://79cb17e4543a1565b1e0f80fab4750e0@o4512356453318656.ingest.de.sentry.io/4512356580720720";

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
