import { internationalization } from "@sps/shared-configuration";
import {
  AGENT_SEARCH_PATH,
  AI_CATALOG_MEDIA_TYPE,
  AI_CATALOG_PATH,
  API_CATALOG_LINK,
  API_CATALOG_PATH,
  INDEXNOW_KEY_PATTERN,
  isHostDocumentPath,
  MCP_SERVER_CARD_PATH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  resolveMcpDiscovery,
} from "@sps/shared-utils";
import { NextResponse, type NextRequest } from "next/server";

const navigationHeaders = [
  "RSC",
  "Next-Router-State-Tree",
  "Next-Router-Prefetch",
  "Next-Router-Segment-Prefetch",
];

const documentVary = ["Accept", "Purpose", "Sec-Purpose"];

function varyBy(headers: Headers, names: string[]) {
  const existing = new Set(
    (headers.get("Vary") ?? "").toLowerCase().split(/\s*,\s*/),
  );
  if (existing.has("*")) {
    return;
  }
  for (const name of names) {
    if (!existing.has(name.toLowerCase())) {
      headers.append("Vary", name);
    }
  }
}

function isNavigationRequest(request: NextRequest) {
  return (
    request.nextUrl.searchParams.has("_rsc") ||
    navigationHeaders.some((name) => request.headers.has(name)) ||
    ["Purpose", "Sec-Purpose"].some((name) =>
      /\bprefetch\b/i.test(request.headers.get(name) ?? ""),
    )
  );
}

function acceptsMarkdown(accept: string | null) {
  const types = (accept ?? "").split(",").map((range, position) => {
    const [mediaType, ...parameters] = range.trim().toLowerCase().split(";");
    const quality = parameters
      .map((part) => part.trim())
      .find((part) => /^q\s*=/.test(part));
    const value = quality?.replace(/^q\s*=/, "").trim();
    let weight = 1;
    if (value !== undefined) {
      weight = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(value)
        ? Number(value)
        : 0;
    }
    return { type: mediaType.trim(), position, weight };
  });
  const markdown = types.find(({ type }) => type === "text/markdown");
  if (!markdown?.weight) {
    return false;
  }
  const html = ["text/html", "text/*", "*/*"]
    .map((type) => types.find((entry) => entry.type === type))
    .find((entry) => entry !== undefined);
  return (
    !html ||
    markdown.weight > html.weight ||
    (markdown.weight === html.weight &&
      (html.type !== "text/html" || markdown.position < html.position))
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const key = process.env.INDEXNOW_KEY;
  if (
    (request.method === "GET" || request.method === "HEAD") &&
    key &&
    INDEXNOW_KEY_PATTERN.test(key) &&
    pathname === `/${key}.txt`
  ) {
    return new NextResponse(request.method === "HEAD" ? null : key, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
        ...(process.env.NEXT_DEPLOYMENT_ID && {
          "X-SPS-Deployment": process.env.NEXT_DEPLOYMENT_ID,
        }),
      },
    });
  }

  if (pathname === AGENT_SEARCH_PATH) {
    const { search } = await import("./app/.well-known/search");
    return search(request);
  }
  if (
    pathname === AI_CATALOG_PATH ||
    pathname === API_CATALOG_PATH ||
    pathname === MCP_SERVER_CARD_PATH ||
    pathname === "/.well-known/agent-skills" ||
    pathname.startsWith("/.well-known/agent-skills/")
  ) {
    return NextResponse.next();
  }

  const defaultLanguage = internationalization.defaultLanguage.code;

  const pathSegments = pathname.split("/").filter(Boolean);
  const hasLanguagePrefix =
    pathSegments.length > 0 &&
    internationalization.languages.some(
      (lang) => lang.code === pathSegments[0],
    );

  const language = hasLanguagePrefix ? pathSegments[0] : defaultLanguage;
  const pagePath = hasLanguagePrefix ? pathSegments.slice(1) : pathSegments;
  const publishDiscovery =
    pagePath.length === 0 &&
    resolveMcpDiscovery(
      NEXT_PUBLIC_HOST_SERVICE_URL,
      process.env.HOST_PUBLIC_MCP_URL,
    );

  const document =
    (request.method === "GET" || request.method === "HEAD") &&
    isHostDocumentPath(pagePath);
  let response: Response;
  if (!hasLanguagePrefix) {
    const nextUrl = request.nextUrl.clone();
    const requestHost = request.headers.get("host");

    if (requestHost) {
      // Setting a host without a port retains the URL's existing port.
      nextUrl.port = "";
      nextUrl.host = requestHost;
    }

    nextUrl.pathname = `/${language}${pathname}`;
    response = NextResponse.redirect(nextUrl, 308);
  } else if (
    document &&
    !isNavigationRequest(request) &&
    acceptsMarkdown(request.headers.get("Accept"))
  ) {
    const { markdownPage } =
      await import("./app/[language]/[[...url]]/markdown");
    response = await markdownPage(pathname, language, request.method);
    varyBy(response.headers, navigationHeaders);
  } else {
    response = NextResponse.next();
  }

  if (document) {
    varyBy(response.headers, documentVary);
  }

  if (publishDiscovery) {
    response.headers.append(
      "Link",
      `<${AI_CATALOG_PATH}>; rel="ai-catalog"; type="${AI_CATALOG_MEDIA_TYPE}"`,
    );
    response.headers.append("Link", API_CATALOG_LINK);
  }
  return response;
}

export const config = {
  matcher: [
    // Keys may start with a normally excluded prefix, e.g. "api".
    "/:key([A-Za-z0-9-]{8,128}).txt",
    "/((?!_next|images|_next/static|_next/image|sitemap|robots|api|favicon|healthz|google[a-zA-Z0-9]+\\.html).*)",
  ],
};
