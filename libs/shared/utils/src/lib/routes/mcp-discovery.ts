function httpsUrl(value: string | undefined) {
  if (!value || !/^https:\/\//i.test(value) || /[\s\\?#]/.test(value)) {
    return undefined;
  }

  try {
    const url = new URL(value);
    return url.username || url.password ? undefined : url;
  } catch {
    return undefined;
  }
}

export function resolveMcpDiscovery(
  hostUrl: string,
  mcpUrl: string | undefined,
) {
  const endpoint = httpsUrl(mcpUrl);
  const host = httpsUrl(hostUrl);
  if (!host || !endpoint || !["/mcp", "/mcp/"].includes(endpoint.pathname)) {
    return undefined;
  }

  endpoint.pathname = "/mcp";
  return { host, endpoint };
}
