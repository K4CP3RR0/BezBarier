export function getReturnPath(value: string | null): string {
  // Keep navigation on this site and prevent loops through the auth flow.
  if (!value?.startsWith("/") || /[\\\x00-\x20]/.test(value)) return "/mapa";

  const origin = "https://app.invalid";
  try {
    const url = new URL(value, origin);
    if (
      url.origin === origin &&
      !url.pathname.startsWith("//") &&
      !/^\/(?:onboarding|logowanie)(?:\/|$)/.test(decodeURIComponent(url.pathname))
    ) {
      return url.pathname + url.search + url.hash;
    }
  } catch {
    return "/mapa";
  }
  return "/mapa";
}
