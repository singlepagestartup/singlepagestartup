import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StreamableHTTPClientTransport,
  StreamableHTTPError,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { isIP } from "node:net";
import { z } from "zod";
import type { IMcpToolCallProps } from "../singlepagestartup-client";

export const EXA_MCP_SERVER_ID = "exa";
const endpoint = "https://mcp.exa.ai/mcp?tools=web_search_advanced_exa";
const toolName = "web_search_exa";
const remoteToolName = "web_search_advanced_exa";
const timeoutMs = 12_000;
const maxResponseBytes = 256 * 1024;
const maxQueryLength = 200;
const resultsPerQuery = 4;
const maximumRelatedQueries = 2;
const searchDepth = z.enum(["lookup", "research"]);
const exaFailureMessages = {
  tool_invalid_arguments:
    "The search terms did not meet the public search requirements.",
  tool_timeout: "Public web search timed out.",
  tool_provider_rejected: "The public search provider rejected the request.",
  tool_rate_limited: "The public search provider rate-limited the request.",
  tool_invalid_response:
    "The public search provider returned an unreadable response.",
  result_too_large:
    "The public search provider exceeded the response size limit.",
  tool_unavailable: "The public search provider could not be reached.",
  tool_access_changed:
    "Public search is no longer enabled for this assignment.",
};

export class ExaMcpError extends Error {
  constructor(readonly code: keyof typeof exaFailureMessages) {
    super(exaFailureMessages[code]);
  }
}
const searchLimits = {
  lookup: { results: 4, excerptCharacters: 1800 },
  research: { results: 8, excerptCharacters: 900 },
} satisfies Record<
  z.infer<typeof searchDepth>,
  { results: number; excerptCharacters: number }
>;

const credential =
  /(?:\beyJ[\w-]+(?:\.[\w-]+){1,2}|\bBearer\s+\S+|\b(?:sk[-_]|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|AIza)[\w-]+|\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b|\b[\da-f]{24,}\b)/iu;
const privateTerms =
  /(?:\b[\w.-]+@[\w.-]+\.[a-z]{2,}\b|\b\d{7,}\b|\b(?:password|secret|token|key|session|signature)\s*[:=])/iu;
const publicSearchQuery = z.string().trim().min(3).max(maxQueryLength);
const privateAddress =
  /(?:\b(?:https?|ftp|file):|\b[\w.-]+\.(?:localhost|local|internal|test|invalid)(?=\b|\/)|\b(?:localhost|intranet|internal)\.[\w.-]+|\b[\w.-]+\.[a-z]{2,}(?::\d+)?\/)/iu;

function containsPrivateSearchTerms(value: string) {
  return (
    credential.test(value) ||
    privateTerms.test(value) ||
    privateAddress.test(value)
  );
}

function normalizePublicQuery(value: string) {
  if (containsPrivateSearchTerms(value)) {
    throw new ExaMcpError("tool_invalid_arguments");
  }
  const query = value
    .replace(/\bsite:\s*([\w.-]+)(?=\s|$)/giu, (_, hostname: string) => {
      if (!safeSourceUrl(`https://${hostname}`)) {
        throw new ExaMcpError("tool_invalid_arguments");
      }
      return hostname;
    })
    .replace(/[«»]/gu, '"')
    .replace(/[–—]/gu, "-")
    .replace(/[:_;\/`]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  if (
    !publicSearchQuery.safeParse(query).success ||
    !/^[\p{L}\p{M}\p{N} .,'’“”"!?+()\-]+$/u.test(query) ||
    containsPrivateSearchTerms(query)
  ) {
    throw new ExaMcpError("tool_invalid_arguments");
  }
  return query;
}

export function sanitizePublicSearchInput(text: string) {
  return text
    .slice(0, 4000)
    .replace(new RegExp(credential.source, "giu"), "[redacted]")
    .replace(new RegExp(privateTerms.source, "giu"), "[redacted]")
    .replace(/\bhttps?:\/\/[^\s<>]+/giu, "[redacted URL]");
}

function safeSourceUrl(value: string) {
  if (
    !/^https?:\/\/[^\s<>\\`\[\](){}`|]+$/u.test(value) ||
    value.length > 1000
  ) {
    return false;
  }
  const url = URL.parse(value);
  return Boolean(
    url &&
    !url.username &&
    !url.password &&
    !isIP(url.hostname.replace(/^\[|\]$/gu, "")) &&
    /\.[a-z]{2,}\.?$/u.test(url.hostname) &&
    !/\.(?:localhost|local|internal|test|invalid|example)\.?$/u.test(
      url.hostname,
    ),
  );
}

export const exaSearchSources = z
  .array(
    z.object({
      title: z.string().min(1).max(240),
      url: z.string().refine(safeSourceUrl),
      excerpt: z.string().max(1800),
    }),
  )
  .max(searchLimits.research.results);

function readSources(text: string, depth: z.infer<typeof searchDepth>) {
  const search = z
    .object({
      results: z.array(z.unknown()),
    })
    .parse(JSON.parse(text));
  const searchResult = z.object({
    title: z.string().nullish(),
    url: z.string(),
    highlights: z.array(z.string()).nullish(),
    text: z.string().nullish(),
  });
  const limits = searchLimits[depth];
  const sources: z.infer<typeof exaSearchSources> = [];
  const urls = new Set<string>();
  for (const item of search.results.slice(0, resultsPerQuery)) {
    const result = searchResult.safeParse(item).data;
    if (!result || urls.has(result.url) || !safeSourceUrl(result.url)) {
      continue;
    }
    const excerpt = (result.highlights?.join("\n") || result.text || "").trim();
    if (!excerpt) {
      continue;
    }
    const parsed = exaSearchSources.element.safeParse({
      title: (result.title?.trim() || new URL(result.url).hostname).slice(
        0,
        240,
      ),
      url: result.url,
      excerpt: excerpt.slice(0, limits.excerptCharacters),
    });
    if (parsed.success) {
      urls.add(parsed.data.url);
      sources.push(parsed.data);
    }
  }
  return sources;
}

async function search(
  client: Client,
  query: string,
  depth: z.infer<typeof searchDepth>,
  deadline: AbortSignal,
) {
  const result = await client.callTool(
    {
      name: remoteToolName,
      arguments: {
        query,
        type: "auto",
        numResults: resultsPerQuery,
        enableHighlights: true,
        highlightsMaxCharacters: searchLimits[depth].excerptCharacters,
      },
    },
    undefined,
    { signal: deadline, timeout: timeoutMs },
  );
  const payload = z
    .object({
      isError: z.boolean().optional(),
      content: z.array(
        z.object({ type: z.string(), text: z.string().optional() }),
      ),
    })
    .safeParse(result).data;
  if (!payload) {
    throw new ExaMcpError("tool_invalid_response");
  }
  if (payload.isError) {
    throw new ExaMcpError("tool_provider_rejected");
  }
  const text = payload.content.find((part) => part.type === "text")?.text ?? "";
  try {
    return readSources(text, depth);
  } catch {
    throw new ExaMcpError("tool_invalid_response");
  }
}

export class ExaMcpSession {
  constructor(private readonly request: typeof fetch = fetch) {}

  async listTools() {
    return [
      {
        name: toolName,
        title: "Public web search",
        description:
          "Find current facts or primary sources on the public web. Send a concise public search query containing only the terms needed for the search.",
        inputSchema: {
          type: "object",
          properties: {
            query: { type: "string", maxLength: maxQueryLength },
            depth: {
              type: "string",
              enum: searchDepth.options,
              description:
                "Use lookup for a direct fact or documentation page. Use research for broader public-source coverage, such as a brand overview.",
            },
            relatedQueries: {
              type: "array",
              maxItems: maximumRelatedQueries,
              items: { type: "string", maxLength: maxQueryLength },
              description:
                "For research depth, include one or two distinct public queries from other angles, such as official information and independent coverage. Omit for a lookup.",
            },
          },
          required: ["query"],
          additionalProperties: false,
        },
      },
    ];
  }

  async callTool({ name, arguments: args }: IMcpToolCallProps) {
    const input = z
      .strictObject({
        query: publicSearchQuery,
        depth: searchDepth.nullish(),
        relatedQueries: z
          .array(z.string().trim().max(maxQueryLength))
          .max(maximumRelatedQueries)
          .nullish(),
      })
      .safeParse(args);
    if (name !== toolName || !input.success) {
      throw new ExaMcpError("tool_invalid_arguments");
    }
    const { query, depth: requestedDepth, relatedQueries } = input.data;
    const primaryQuery = normalizePublicQuery(query);
    const queries = new Map([[primaryQuery.toLowerCase(), primaryQuery]]);
    for (const term of (relatedQueries ?? []).filter(Boolean)) {
      const normalized = normalizePublicQuery(term);
      const key = normalized.toLowerCase();
      if (!queries.has(key)) {
        queries.set(key, normalized);
      }
    }
    const depth =
      requestedDepth === "research" && queries.size > 1 ? "research" : "lookup";
    const terms = depth === "research" ? [...queries.values()] : [primaryQuery];
    const limits = searchLimits[depth];
    const deadline = AbortSignal.timeout(timeoutMs);
    const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
      fetch: async (target, init) => {
        if (String(target) !== endpoint) {
          throw new Error("Exa MCP requested an unexpected destination");
        }
        const protocolHeaders = new Headers(init?.headers);
        const headers = new Headers();
        for (const name of [
          "accept",
          "content-type",
          "mcp-session-id",
          "mcp-protocol-version",
          "last-event-id",
        ]) {
          const value = protocolHeaders.get(name);
          if (value) {
            headers.set(name, value);
          }
        }
        const response = await this.request(endpoint, {
          ...init,
          headers,
          credentials: "omit",
          redirect: "error",
          signal: init?.signal
            ? AbortSignal.any([deadline, init.signal])
            : deadline,
        });
        if (!response.body) {
          return response;
        }
        let received = 0;
        const body = response.body.pipeThrough(
          new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
              received += chunk.byteLength;
              if (received > maxResponseBytes) {
                controller.error(new ExaMcpError("result_too_large"));
                return;
              }
              controller.enqueue(chunk);
            },
          }),
        );
        return new Response(body, response);
      },
    });
    const client = new Client({
      name: "sps-public-web-search",
      version: "1.0.0",
    });
    try {
      await client.connect(transport, { signal: deadline, timeout: timeoutMs });
      const outcomes = await Promise.allSettled(
        terms.map((term) => search(client, term, depth, deadline)),
      );
      const resultSets = outcomes.flatMap((outcome) =>
        outcome.status === "fulfilled" ? [outcome.value] : [],
      );
      if (!resultSets.length) {
        const failure = outcomes.find(
          (outcome) => outcome.status === "rejected",
        );
        throw failure?.reason;
      }
      const distinct = new Map<
        string,
        z.infer<typeof exaSearchSources.element>
      >();
      const ranked = [
        ...resultSets.flatMap((results) => results.slice(0, 1)),
        ...resultSets.flatMap((results) => results.slice(1)),
      ];
      for (const source of ranked) {
        if (!distinct.has(source.url)) {
          distinct.set(source.url, source);
        }
      }
      const sources = [...distinct.values()].slice(0, limits.results);
      return {
        isError: false,
        text: "",
        structuredContent: { count: sources.length, sources },
      };
    } catch (error) {
      if (
        deadline.aborted ||
        (error instanceof Error && error.name === "TimeoutError")
      ) {
        throw new ExaMcpError("tool_timeout");
      }
      if (error instanceof ExaMcpError) {
        throw error;
      }
      if (error instanceof StreamableHTTPError) {
        if (error.code === 429) {
          throw new ExaMcpError("tool_rate_limited");
        }
        if (error.code && error.code >= 400 && error.code < 500) {
          throw new ExaMcpError("tool_provider_rejected");
        }
      }
      throw new ExaMcpError("tool_unavailable");
    } finally {
      await transport.terminateSession().catch(() => undefined);
      await client.close().catch(() => undefined);
    }
  }

  async close() {}
}
