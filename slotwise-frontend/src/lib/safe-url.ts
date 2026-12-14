/**
 * Parse a URL that came from a query string or another untrusted source and
 * return it only if it is safe to navigate to or render as a link:
 * an absolute http(s) URL, or a same-site path. Anything else, such as
 * `javascript:` or `data:`, returns null.
 */
export function safeNavigableUrl(raw: string | null | undefined): URL | null {
  const value = raw?.trim();
  if (!value) return null;
  // Browsers treat "\" like "/", so "/\evil.com" would leave the site.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;
  const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  try {
    const url = new URL(value, base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url;
  } catch {
    return null;
  }
}

/** String form of {@link safeNavigableUrl}, for `href` attributes. */
export function safeHref(raw: string | null | undefined): string | null {
  return safeNavigableUrl(raw)?.toString() ?? null;
}
