import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: !!process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.2 : 1,
  // Logs are on by default; also send server console warnings and errors
  // (e.g. "Could not prepare the Stream call") to Sentry Logs.
  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
    // Answers the browser SDK's /monitoring tunnel and forwards to Sentry (only for our DSN).
    Sentry.serveTunnelIntegration({ path: "/monitoring" }),
  ],
});
