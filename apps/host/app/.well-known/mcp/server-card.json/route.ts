import {
  MCP_SERVER_CARD_MEDIA_TYPE,
  MCP_SERVER_INFO,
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

  return Response.json(
    {
      serverInfo: MCP_SERVER_INFO,
      transport: {
        type: "streamable-http",
        endpoint: discovery.endpoint.href,
      },
      capabilities: { tools: true, resources: true, prompts: true },
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=0, s-maxage=60",
        "Content-Type": MCP_SERVER_CARD_MEDIA_TYPE,
      },
    },
  );
}
