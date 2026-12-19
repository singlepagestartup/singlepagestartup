import {
  NEXT_PUBLIC_HOST_SERVICE_URL,
  sitemapUrls,
  sitemapDocuments,
  sitemapIndex,
} from "@sps/shared-utils";
import { internationalization } from "@sps/shared-configuration";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";

export const dynamic = "force-dynamic";

let sitemapInProgress: Promise<string[]> | undefined;

async function buildDocuments() {
  const pages = await hostModulePageApi.urls({ indexableOnly: true });
  if (!pages) throw new Error("Page enumeration unavailable");

  const languages = internationalization.languages.map(({ code }) => code);
  return sitemapDocuments(
    sitemapUrls(pages, languages, NEXT_PUBLIC_HOST_SERVICE_URL),
  );
}

function partNotFound() {
  return new Response("Sitemap part not found", {
    status: 404,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

export async function GET(request: Request) {
  const part = new URL(request.url).searchParams.get("part");
  const partNumber = part === null ? null : Number(part);
  if (
    part !== null &&
    (!/^[1-9]\d*$/.test(part) || !Number.isSafeInteger(partNumber))
  ) {
    return partNotFound();
  }

  try {
    // Share only the current build. The next request must enumerate pages again.
    sitemapInProgress ??= buildDocuments().finally(() => {
      sitemapInProgress = undefined;
    });
    const documents = await sitemapInProgress;
    if (partNumber !== null && partNumber > documents.length) {
      return partNotFound();
    }
    const body =
      partNumber !== null
        ? documents[partNumber - 1]
        : documents.length === 1
          ? documents[0]
          : sitemapIndex(
              documents.map(
                (_, index) =>
                  new URL(
                    `/sitemap.xml?part=${index + 1}`,
                    NEXT_PUBLIC_HOST_SERVICE_URL,
                  ).href,
              ),
            );
    return new Response(body, {
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=60",
        "Content-Type": "application/xml; charset=utf-8",
      },
    });
  } catch {
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": "60",
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }
}
