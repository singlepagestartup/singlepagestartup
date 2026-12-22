import {
  AGENT_SEARCH_MAX_QUERY_LENGTH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";
import { pageSearchTerms } from "@sps/host/models/page/sdk/model";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { escapeMarkdown } from "../../[language]/[[...url]]/markdown";

const queryMediaTypes = "text/plain, application/json";
const queryBodyLimit = 1024;
const maxConcurrentSearches = 4;
let searchesInProgress = 0;

function errorResponse(message: string, status: number, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "private, no-store");
  responseHeaders.set("Content-Type", "text/plain; charset=utf-8");
  responseHeaders.set("X-Robots-Tag", "noindex");
  return new Response(`${message}\n`, { status, headers: responseHeaders });
}

async function readQueryRequest(request: Request) {
  const type = request.headers
    .get("Content-Type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (type !== "text/plain" && type !== "application/json") {
    return errorResponse(
      "Send a plain-text query or a JSON object with a q field.",
      415,
      {
        "Accept-Query": queryMediaTypes,
      },
    );
  }
  if (!request.body) {
    return "";
  }

  let text = "";
  let bytes = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const reader = request.body.getReader();
  try {
    let part = await reader.read();
    while (!part.done) {
      bytes += part.value.byteLength;
      if (bytes > queryBodyLimit) {
        await reader.cancel();
        return errorResponse("Search query body exceeds 1024 bytes.", 413);
      }
      text += decoder.decode(part.value, { stream: true });
      part = await reader.read();
    }
    text += decoder.decode();
    if (type === "text/plain") {
      return text;
    }
    const value = JSON.parse(text);
    return typeof value?.q === "string" ? value.q : "";
  } catch {
    await reader.cancel().catch(() => undefined);
    return "";
  } finally {
    reader.releaseLock();
  }
}

async function findResults(q: string, requestSignal: AbortSignal) {
  if (searchesInProgress >= maxConcurrentSearches) {
    return undefined;
  }
  searchesInProgress += 1;
  try {
    const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(8_000)]);
    return await hostModulePageApi.search({ q, signal });
  } catch {
    return undefined;
  } finally {
    searchesInProgress -= 1;
  }
}

export async function search(request: Request) {
  const method = request.method;
  if (method !== "GET" && method !== "HEAD" && method !== "QUERY") {
    return errorResponse("Method not allowed.", 405, {
      Allow: "GET, HEAD, QUERY",
    });
  }

  let query: string;
  if (method === "QUERY") {
    const input = await readQueryRequest(request);
    if (typeof input !== "string") {
      return input;
    }
    query = input;
  } else {
    query = new URL(request.url).searchParams.get("q") ?? "";
  }
  query = query.trim().replace(/\s+/g, " ");
  if (
    query.length > AGENT_SEARCH_MAX_QUERY_LENGTH ||
    !pageSearchTerms(query).length
  ) {
    return errorResponse(
      `Enter a query of up to ${AGENT_SEARCH_MAX_QUERY_LENGTH} characters.`,
      400,
    );
  }

  const results = await findResults(query, request.signal);
  if (!results) {
    return errorResponse("Search temporarily unavailable.", 503, {
      "Retry-After": "30",
    });
  }

  const lines = [`# Search results for: "${escapeMarkdown(query)}"`];
  if (results.partial) {
    lines.push(
      "Results cover part of the site. More pages may be available later.",
    );
  }
  if (results.hits.length === 0) {
    lines.push("No matching public pages.");
  }
  for (const { title, pathname, snippet } of results.hits) {
    const url = new URL(pathname, new URL(NEXT_PUBLIC_HOST_SERVICE_URL).origin)
      .href;
    lines.push(
      `## [${escapeMarkdown(title)}](<${url}>)`,
      escapeMarkdown(snippet),
    );
  }

  return new Response(method === "HEAD" ? null : `${lines.join("\n\n")}\n`, {
    headers: {
      "Accept-Query": queryMediaTypes,
      "Cache-Control": "private, no-store",
      "Content-Type": "text/markdown; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
