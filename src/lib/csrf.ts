/**
 * Verifies same-origin for state-changing Route Handler requests (CSRF guard).
 * Checks Origin (or Referer fallback) against Host / BETTER_AUTH_URL.
 */
export function verifySameOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const hostHeader =
    request.headers.get("x-forwarded-host") || request.headers.get("host");

  const sourceUrl = originHeader || refererHeader;
  if (!sourceUrl || !hostHeader) {
    return false;
  }

  try {
    const sourceOrigin = new URL(sourceUrl);
    if (sourceOrigin.host === hostHeader) {
      return true;
    }

    if (process.env.BETTER_AUTH_URL) {
      const configured = new URL(process.env.BETTER_AUTH_URL);
      return sourceOrigin.origin === configured.origin;
    }

    return false;
  } catch {
    return false;
  }
}
