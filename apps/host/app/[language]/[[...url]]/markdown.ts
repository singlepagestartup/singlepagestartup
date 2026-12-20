import type { IPageContentBlock } from "@sps/host/models/page/sdk/model";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { isPublicMarkdownImageSource } from "@sps/shared-frontend-api";
import {
  AGENT_SEARCH_DOCUMENTATION,
  AGENT_SEARCH_INSTRUCTIONS,
  AGENT_SEARCH_PATH,
  getSeoCanonicalUrl,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  resolveSeoRoute,
} from "@sps/shared-utils";

export function escapeMarkdown(value: string) {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\`*_\[\]<>~|]/g, "\\$&")
    .replace(/^[#+=-]/, "\\$&")
    .replace(/^(\d{1,9})([.)])(?= )/, "$1\\$2");
}

function renderLink(
  href: string,
  text: string,
  canonical: string,
  prefix = "",
) {
  try {
    const url = new URL(href, canonical);
    if (
      !/^(?:https?|mailto|tel):$/.test(url.protocol) ||
      url.username ||
      url.password
    ) {
      return "";
    }
    const destination = url.href.replace(/[<>\\\s]/g, encodeURIComponent);
    return `${prefix}[${text}](<${destination}>)`;
  } catch {
    return "";
  }
}

function renderBlocks(blocks: IPageContentBlock[], canonical: string): string {
  return blocks
    .map((block) => {
      if (block.type === "list") {
        return block.items
          .flatMap((item, index) => {
            const content = renderBlocks(item, canonical);
            const marker = block.ordered ? `${index + 1}. ` : "- ";
            const indent = " ".repeat(marker.length);
            return content
              ? marker + content.replace(/\n(?=.)/g, `\n${indent}`)
              : [];
          })
          .join("\n");
      }

      if (block.type === "image") {
        return isPublicMarkdownImageSource(block.src)
          ? renderLink(block.src, escapeMarkdown(block.alt), canonical, "!")
          : "";
      }

      const text = escapeMarkdown(block.text);
      if (!text) {
        return "";
      }
      if (block.type === "heading") {
        return `${"#".repeat(block.level)} ${text}`;
      }
      if (block.type === "link") {
        return renderLink(block.href, text, canonical);
      }
      return text;
    })
    .filter(Boolean)
    .join("\n\n");
}

export async function markdownPage(
  pathname: string,
  language: string,
  method: string,
) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  const response = (body: string, status: number) =>
    new Response(method === "HEAD" ? null : body, { status, headers });

  try {
    const content = await hostModulePageApi.content({ url: pathname });
    if (content?.language === language) {
      const origin = NEXT_PUBLIC_HOST_SERVICE_URL;
      const canonical = getSeoCanonicalUrl({
        origin,
        pathname: resolveSeoRoute(pathname, [language], language).pathname,
        language,
      });
      const body = renderBlocks(content.blocks, canonical);
      if (body) {
        const chrome =
          content.chrome && renderBlocks(content.chrome, canonical);
        const searchEndpoint = new URL(
          `${AGENT_SEARCH_PATH}?q={query}`,
          origin,
        );
        const frontMatter = [
          "---",
          "agent:",
          `  instructions: ${JSON.stringify(AGENT_SEARCH_INSTRUCTIONS)}`,
          `  endpoint: ${JSON.stringify(searchEndpoint.href)}`,
          "  method: GET",
          `  documentation: ${JSON.stringify(AGENT_SEARCH_DOCUMENTATION)}`,
          "---",
        ].join("\n");
        headers.set("Content-Type", "text/markdown; charset=utf-8");
        headers.set("Content-Language", content.language);
        const document = chrome ? `${body}\n\n---\n\n${chrome}` : body;
        return response(`${frontMatter}\n\n${document}\n`, 200);
      }
    }
    headers.set("X-Robots-Tag", "noindex");
    return response("Page content not found\n", 404);
  } catch {
    headers.set("X-Robots-Tag", "noindex");
    headers.set("Retry-After", "60");
    return response("Page content temporarily unavailable\n", 503);
  }
}
