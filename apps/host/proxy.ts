import { internationalization } from "@sps/shared-configuration";
import {
  AI_CATALOG_MEDIA_TYPE,
  AI_CATALOG_PATH,
  API_CATALOG_LINK,
  API_CATALOG_PATH,
  MCP_SERVER_CARD_PATH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  resolveMcpDiscovery,
} from "@sps/shared-utils";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname === AI_CATALOG_PATH ||
    pathname === API_CATALOG_PATH ||
    pathname === MCP_SERVER_CARD_PATH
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

  let response: NextResponse;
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
  } else {
    response = NextResponse.next();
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
    "/((?!_next|images|_next/static|_next/image|sitemap|robots|api|favicon|healthz|google[a-zA-Z0-9]+\\.html).*)",
  ],
};
