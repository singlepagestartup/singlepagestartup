import { internationalization } from "@sps/shared-configuration";
import {
  AI_CATALOG_MEDIA_TYPE,
  AI_CATALOG_PATH,
  MCP_SERVER_CARD_PATH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  resolveMcpDiscovery,
} from "@sps/shared-utils";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === AI_CATALOG_PATH || pathname === MCP_SERVER_CARD_PATH) {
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
  const isFormerHomepage = pagePath.length === 1 && pagePath[0] === "framework";
  const destinationIsHomepage = pagePath.length === 0 || isFormerHomepage;
  const catalogLink =
    destinationIsHomepage &&
    resolveMcpDiscovery(
      NEXT_PUBLIC_HOST_SERVICE_URL,
      process.env.HOST_PUBLIC_MCP_URL,
    )
      ? `<${AI_CATALOG_PATH}>; rel="ai-catalog"; type="${AI_CATALOG_MEDIA_TYPE}"`
      : undefined;

  let response: NextResponse;
  if (!hasLanguagePrefix || isFormerHomepage) {
    const nextUrl = request.nextUrl.clone();
    const requestHost = request.headers.get("host");

    if (requestHost) {
      // Setting a host without a port retains the URL's existing port.
      nextUrl.port = "";
      nextUrl.host = requestHost;
    }

    if (isFormerHomepage) {
      const homeUrl = new URL(nextUrl.toString());
      homeUrl.pathname = `/${language}`;
      response = NextResponse.redirect(homeUrl, 308);
    } else {
      nextUrl.pathname = `/${language}${pathname}`;
      response = NextResponse.redirect(nextUrl, 308);
    }
  } else {
    response = NextResponse.next();
  }

  if (catalogLink) response.headers.append("Link", catalogLink);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next|images|_next/static|_next/image|sitemap|robots|api|favicon|healthz|google[a-zA-Z0-9]+\\.html).*)",
  ],
};
