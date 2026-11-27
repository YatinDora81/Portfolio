export function isCrossSiteFetch(secFetchSite: string | null): boolean {
  return secFetchSite === "cross-site";
}

export function isAllowedOrigin(origin: string | null, siteUrl: string, requestHost: string | null): boolean {
  if (!origin) return true;

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }

  const allowedHosts = new Set([new URL(siteUrl).host, requestHost ?? ""]);
  return allowedHosts.has(originHost);
}
