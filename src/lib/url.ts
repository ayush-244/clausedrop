/** Public base URL: APP_URL if configured, otherwise derived from the incoming request. */
export function baseUrlFrom(headers: Headers, fallbackUrl?: string): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (host) {
    const proto =
      headers.get("x-forwarded-proto")?.split(",")[0] ??
      (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return fallbackUrl ? new URL(fallbackUrl).origin : "http://localhost:3000";
}
