import { NextResponse, type NextRequest } from "next/server";
import { authDisabledInDev, getAuth } from "@/lib/auth/server";

/**
 * Optimistic route protection only: signed-out visitors are sent to sign-in.
 * Role checks (member / coach / admin) happen in each area's layout, and every
 * Server Action re-checks the session itself (see src/lib/dal.ts).
 *
 * Neon Auth already allows /api/auth and the signed-out /auth/* views.
 */
const PUBLIC_ROUTES = ["/", "/trainers", "/programs"];

let middleware: ((req: NextRequest) => Promise<Response>) | undefined;

export default async function proxy(req: NextRequest) {
  if (authDisabledInDev()) return NextResponse.next();
  middleware ??= getAuth().middleware({
    loginUrl: "/auth/sign-in",
    publicRoutes: PUBLIC_ROUTES,
  }) as (req: NextRequest) => Promise<Response>;
  return forwardRefreshedCookies(req, await middleware(req));
}

/**
 * Neon Auth's middleware refreshes the session cookies but only sends them to
 * the browser. The page rendered by this same request would still read the
 * old, expired ones, fetch the session again and try to set cookies during
 * render, which Next forbids ("Cookies can only be modified in a Server
 * Action or Route Handler", Sentry REPWISE-4). So when the request goes on to
 * render, hand the refreshed values to it as well.
 */
function forwardRefreshedCookies(req: NextRequest, res: Response): Response {
  const refreshed = res.headers.getSetCookie();
  if (!refreshed.length || !res.headers.get("x-middleware-next")) return res; // redirects keep their own cookies

  for (const line of refreshed) {
    const [pair, ...attrs] = line.split(";");
    const eq = pair.indexOf("=");
    if (eq < 1) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    const removed = !value || attrs.some((a) => /^\s*max-age=0\s*$/i.test(a));
    if (removed) req.cookies.delete(name);
    else req.cookies.set(name, safeDecode(value)); // Next re-encodes it in the header
  }

  const headers = new Headers(req.headers); // now carries the updated cookie header
  headers.set("x-neon-auth-middleware", "true"); // what Neon Auth's own "allow" response adds
  const next = NextResponse.next({ request: { headers } });
  for (const line of refreshed) next.headers.append("Set-Cookie", line);
  return next;
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export const config = {
  matcher: [
    // Everything except Next internals, the Sentry tunnel, and static files.
    "/((?!_next/static|_next/image|monitoring|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
