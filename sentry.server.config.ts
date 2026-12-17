import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: !!process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  // Free plan has 5M spans/month; 20% sampling in prod is plenty for a demo.
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.2 : 1,
  // Logs are on by default; also send server console warnings and errors
  // (e.g. "Could not prepare the Stream call") to Sentry Logs.
  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
    // Answers the browser SDK's /monitoring tunnel and forwards to Sentry (only for our DSN).
    Sentry.serveTunnelIntegration({ path: "/monitoring" }),
  ],
  // Drop the pg driver's sslmode deprecation notice, which Node prints on every
  // server start; it isn't an app problem and would drown out real errors.
  beforeSendLog(log) {
    const message = typeof log.message === "string" ? log.message : String(log.message);
    return message.includes("SECURITY WARNING: The SSL modes") ? null : log;
  },
});
