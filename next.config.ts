import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "ik.imagekit.io" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  // Browser → Sentry requests go through /monitoring on our own domain so ad-blockers
  // don't drop them: `tunnel` in instrumentation-client.ts + serveTunnelIntegration on the server.
  // Source maps are uploaded only when SENTRY_AUTH_TOKEN is set (locally and on Vercel).
  sourcemaps: {
    upload: !!process.env.SENTRY_AUTH_TOKEN,
    injectDebugIds: !!process.env.SENTRY_AUTH_TOKEN,
  },
});
