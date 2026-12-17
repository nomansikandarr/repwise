import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: !!process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  // Send events through our own origin (served by serveTunnelIntegration) so ad-blockers don't drop them.
  tunnel: "/monitoring",
  // Replays are recorded unmasked: page text, typed input and images appear as the user saw them.
  // Sentry still always masks password fields. Live camera video isn't captured as frames.
  integrations: [
    Sentry.replayIntegration({ maskAllText: false, maskAllInputs: false, blockAllMedia: false }),
  ],
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.2 : 1,
  // Session Replay: every session locally (to verify), 10% in production, and always
  // the sessions that hit an error.
  replaysSessionSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1,
  replaysOnErrorSampleRate: 1,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
