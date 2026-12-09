import * as Sentry from "@sentry/nextjs";

import { sentryBaseOptions } from "./sentry.shared";

// No Session Replay: it records the screen, which shows doctor and pay data.
Sentry.init(sentryBaseOptions);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
