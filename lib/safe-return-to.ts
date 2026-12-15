const ORIGIN = "http://localhost";

/**
 * Returns `value` when it is a same-origin, relative path inside /dashboard,
 * otherwise undefined. Run any `?returnTo=` through it before navigating, so
 * the parameter can't become an open redirect.
 */
export function getSafeReturnTo(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/")) return undefined;
  // Backslashes and control characters never appear in our own links, and
  // browsers treat "/\host" like the protocol-relative "//host".
  if (value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value))
    return undefined;

  let url: URL;
  try {
    url = new URL(value, ORIGIN);
  } catch {
    return undefined;
  }
  if (url.origin !== ORIGIN) return undefined;
  // Checked after normalisation, so "/dashboard/../login" is rejected.
  if (url.pathname !== "/dashboard" && !url.pathname.startsWith("/dashboard/"))
    return undefined;

  return `${url.pathname}${url.search}${url.hash}`;
}
