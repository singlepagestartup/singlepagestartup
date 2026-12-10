import { internationalization } from "@sps/shared-configuration";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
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
      return NextResponse.redirect(homeUrl, 308);
    }

    nextUrl.pathname = `/${language}${pathname}`;
    return NextResponse.redirect(nextUrl, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|images|_next/static|_next/image|sitemap|robots|api|favicon|healthz|google[a-zA-Z0-9]+\\.html).*)",
  ],
};
