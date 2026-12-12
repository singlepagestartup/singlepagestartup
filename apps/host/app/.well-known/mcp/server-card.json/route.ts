import {
  MCP_SERVER_CARD_MEDIA_TYPE,
  MCP_SERVER_CARD_PATH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  matchesMcpDiscoveryOrigin,
  resolveMcpDiscovery,
} from "@sps/shared-utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const discovery = resolveMcpDiscovery(
    NEXT_PUBLIC_HOST_SERVICE_URL,
    process.env.HOST_PUBLIC_MCP_URL,
  );
  if (!discovery) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const { host, endpoint } = discovery;
  const allowLoopbackAliases = process.env.NODE_ENV === "development";
  if (matchesMcpDiscoveryOrigin(host, endpoint, allowLoopbackAliases)) {
    return unavailable();
  }

  try {
    const upstream = await fetch(new URL(MCP_SERVER_CARD_PATH, endpoint), {
      headers: { Accept: MCP_SERVER_CARD_MEDIA_TYPE },
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    const mediaType = upstream.headers.get("Content-Type")?.split(";", 1)[0];
    if (
      !upstream.ok ||
      mediaType?.trim().toLowerCase() !== MCP_SERVER_CARD_MEDIA_TYPE
    ) {
      return unavailable();
    }

    const card: unknown = await upstream.json();
    if (!isServerCard(card, endpoint, allowLoopbackAliases)) {
      return unavailable();
    }

    return Response.json(card, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=0, s-maxage=60",
        "Content-Type": MCP_SERVER_CARD_MEDIA_TYPE,
      },
    });
  } catch {
    return unavailable();
  }
}

function unavailable() {
  return new Response(null, {
    status: 502,
    headers: { "Cache-Control": "no-store" },
  });
}

function isServerCard(
  value: unknown,
  endpoint: URL,
  allowLoopbackAliases: boolean,
) {
  if (!isRecord(value)) {
    return false;
  }

  const { serverInfo, transport, capabilities } = value;
  return (
    isRecord(serverInfo) &&
    typeof serverInfo.name === "string" &&
    serverInfo.name.trim() !== "" &&
    typeof serverInfo.version === "string" &&
    serverInfo.version.trim() !== "" &&
    isRecord(transport) &&
    transport.type === "streamable-http" &&
    matchesEndpoint(transport.endpoint, endpoint, allowLoopbackAliases) &&
    isRecord(capabilities) &&
    Object.values(capabilities).every(
      (capability) => typeof capability === "boolean",
    )
  );
}

function matchesEndpoint(
  value: unknown,
  endpoint: URL,
  allowLoopbackAliases: boolean,
) {
  if (typeof value !== "string") {
    return false;
  }

  const reported = URL.parse(value);
  return (
    reported !== null &&
    value === `${reported.origin}${endpoint.pathname}` &&
    matchesMcpDiscoveryOrigin(reported, endpoint, allowLoopbackAliases)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
