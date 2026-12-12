import {
  API_CATALOG_LINK,
  API_CATALOG_MEDIA_TYPE,
  API_CATALOG_PATH,
  MCP_SERVER_CARD_MEDIA_TYPE,
  MCP_SERVER_CARD_PATH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  resolveMcpDiscovery,
} from "@sps/shared-utils";

export const dynamic = "force-dynamic";

export function GET() {
  return catalogResponse("GET");
}

export function HEAD() {
  return catalogResponse("HEAD");
}

function catalogResponse(method: "GET" | "HEAD") {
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

  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=0, s-maxage=60",
    "Content-Type": `${API_CATALOG_MEDIA_TYPE}; profile="https://www.rfc-editor.org/info/rfc9727"`,
    Link: API_CATALOG_LINK,
  };
  if (method === "HEAD") {
    return new Response(null, { headers });
  }

  const { host, endpoint } = discovery;
  return Response.json(
    {
      linkset: [
        {
          anchor: new URL(API_CATALOG_PATH, host).href,
          item: [{ href: endpoint.href }],
        },
        {
          anchor: endpoint.href,
          "service-desc": [
            {
              href: new URL(MCP_SERVER_CARD_PATH, endpoint).href,
              type: MCP_SERVER_CARD_MEDIA_TYPE,
            },
          ],
        },
      ],
    },
    { headers },
  );
}
