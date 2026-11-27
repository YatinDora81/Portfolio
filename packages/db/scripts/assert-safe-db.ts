const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function parseAllowedHosts(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  );
}

function extractHost(rawUrl: string, command: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    throw new Error(`${command}: a database URL is not a valid URL.`);
  }
}

export function assertSafeDatabase(command: string): void {
  const urls = [process.env.DATABASE_URL, process.env.DIRECT_URL].filter(
    (value): value is string => Boolean(value),
  );
  if (urls.length === 0) {
    throw new Error(`${command}: DATABASE_URL is not set.`);
  }

  const allowedHosts = parseAllowedHosts(process.env.DB_DESTRUCTIVE_ALLOWED_HOSTS);

  for (const rawUrl of urls) {
    const host = extractHost(rawUrl, command);
    if (LOCAL_HOSTS.has(host) || allowedHosts.has(host)) continue;
    throw new Error(
      `${command}: refusing to run against "${host}". This command can delete data. ` +
        "Use a local or dev database, or add the host to DB_DESTRUCTIVE_ALLOWED_HOSTS.",
    );
  }
}

if (import.meta.main) {
  try {
    assertSafeDatabase(process.argv[2] ?? "database command");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
