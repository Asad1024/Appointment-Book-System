export function isAllowedCorsOrigin(origin: string, allowedOrigins: string[]) {
  if (allowedOrigins.includes(origin)) return true;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  return allowedOrigins.some((allowed) => {
    try {
      const parsedAllowed = new URL(allowed);
      return (
        parsedOrigin.protocol === parsedAllowed.protocol &&
        parsedOrigin.hostname.endsWith(`.${parsedAllowed.hostname}`)
      );
    } catch {
      return false;
    }
  });
}
