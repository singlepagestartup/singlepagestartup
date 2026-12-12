function discoveryUrl(value: string) {
  // Match the configured authority and path before URL can normalize them.
  const match = /^https?:\/\/([^/@\s\\?#$]+)(\/[^\s\\?#$]*)?$/i.exec(value);
  const url = match ? URL.parse(value) : null;
  if (!match || !url || url.hostname.includes("$")) {
    return undefined;
  }
  return { url, authority: match[1], path: match[2] ?? "/" };
}

export function isLoopbackAuthority(authority: string) {
  return /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(authority);
}

export function matchesMcpDiscoveryOrigin(
  left: URL,
  right: URL,
  allowLoopbackAliases = false,
) {
  return (
    left.origin === right.origin ||
    (allowLoopbackAliases &&
      left.protocol === right.protocol &&
      left.port === right.port &&
      isLoopbackAuthority(left.host) &&
      isLoopbackAuthority(right.host))
  );
}

export function resolveMcpPublicEndpoint(
  mcpUrl: string | undefined,
  allowLoopback = false,
) {
  const endpoint = mcpUrl ? discoveryUrl(mcpUrl) : undefined;
  if (!endpoint) {
    return undefined;
  }

  const { url, authority, path } = endpoint;
  const local = allowLoopback && isLoopbackAuthority(authority);
  const validPath =
    path === "/mcp" || path === "/mcp/" || (local && path === "/");
  if (!validPath || (url.protocol !== "https:" && !local)) {
    return undefined;
  }

  url.pathname = "/mcp";
  return url;
}

export function resolveMcpDiscovery(
  hostUrl: string,
  mcpUrl: string | undefined,
) {
  const host = discoveryUrl(hostUrl);
  if (!host) {
    return undefined;
  }
  const local =
    process.env.NODE_ENV === "development" &&
    isLoopbackAuthority(host.authority) &&
    host.path === "/";
  if (host.url.protocol !== "https:" && !local) {
    return undefined;
  }

  const endpoint = resolveMcpPublicEndpoint(mcpUrl, local);
  return endpoint ? { host: host.url, endpoint } : undefined;
}
