import {
  AI_CATALOG_MEDIA_TYPE,
  MCP_SERVER_CARD_MEDIA_TYPE,
  MCP_SERVER_CARD_PATH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  resolveMcpDiscovery,
} from "@sps/shared-utils";

export const dynamic = "force-dynamic";

export function GET() {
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
  return Response.json(
    {
      specVersion: "0.9",
      host: { displayName: host.hostname, identifier: host.hostname },
      entries: [
        {
          identifier: `urn:air:${host.hostname}:server:mcp`,
          displayName: `${host.hostname} MCP`,
          type: MCP_SERVER_CARD_MEDIA_TYPE,
          url: new URL(MCP_SERVER_CARD_PATH, endpoint).href,
        },
      ],
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=0, s-maxage=60",
        "Content-Type": AI_CATALOG_MEDIA_TYPE,
      },
    },
  );
}
