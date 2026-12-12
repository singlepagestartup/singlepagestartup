import {
  AGENT_SEARCH_MAX_QUERY_LENGTH,
  AGENT_SEARCH_PATH,
} from "@sps/shared-utils";

const maxMarkdownBytes = 32 * 1024;

interface ISearchError {
  status: "invalid-query" | "unavailable";
  message: string;
  retryAfterSeconds?: number;
}

interface ISearchSuccess {
  status: "ok";
  markdown: string;
  truncated: boolean;
}

export function createSiteSearchTool(origin: string, lifetime: AbortSignal) {
  return {
    name: "search_site",
    title: "Search this site",
    description: "Find public pages on this site by keyword or question.",
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Keywords or a question about this site's public pages.",
          minLength: 1,
          maxLength: AGENT_SEARCH_MAX_QUERY_LENGTH,
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
    outputSchema: {
      type: "object",
      oneOf: [
        {
          properties: {
            status: { const: "ok" },
            markdown: { type: "string", maxLength: maxMarkdownBytes },
            truncated: { type: "boolean" },
          },
          required: ["status", "markdown", "truncated"],
          additionalProperties: false,
        },
        {
          properties: {
            status: { enum: ["invalid-query", "unavailable"] },
            message: { type: "string" },
            retryAfterSeconds: { type: "integer", minimum: 0 },
          },
          required: ["status", "message"],
          additionalProperties: false,
        },
      ],
    },
    async execute(
      input: { query?: unknown },
      options?: { signal?: AbortSignal },
    ): Promise<ISearchSuccess | ISearchError> {
      const query = typeof input?.query === "string" ? input.query.trim() : "";
      if (
        query.length > AGENT_SEARCH_MAX_QUERY_LENGTH ||
        !/[\p{L}\p{N}]/u.test(query)
      ) {
        return invalidQuery();
      }

      const url = new URL(AGENT_SEARCH_PATH, origin);
      url.searchParams.set("q", query);
      const signal = AbortSignal.any([
        lifetime,
        AbortSignal.timeout(5000),
        ...(options?.signal ? [options.signal] : []),
      ]);

      try {
        const response = await fetch(url, {
          method: "GET",
          credentials: "omit",
          mode: "same-origin",
          redirect: "error",
          referrerPolicy: "no-referrer",
          headers: { Accept: "text/markdown" },
          signal,
        });
        const mediaType = response.headers.get("Content-Type")?.split(";")[0];
        if (
          !response.ok ||
          !response.body ||
          mediaType?.trim().toLowerCase() !== "text/markdown"
        ) {
          void response.body?.cancel().catch(() => {});
          return response.status === 400
            ? invalidQuery()
            : unavailable(response.headers.get("Retry-After"));
        }

        return { status: "ok", ...(await readMarkdown(response.body)) };
      } catch {
        return unavailable(null);
      }
    },
  };
}

function invalidQuery(): ISearchError {
  return {
    status: "invalid-query",
    message: `Enter a keyword or question up to ${AGENT_SEARCH_MAX_QUERY_LENGTH} characters.`,
  };
}

function unavailable(retryAfter: string | null): ISearchError {
  const retryAfterSeconds =
    retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : NaN;
  return {
    status: "unavailable",
    message: "Public site search is temporarily unavailable. Try again later.",
    ...(Number.isSafeInteger(retryAfterSeconds) ? { retryAfterSeconds } : {}),
  };
}

async function readMarkdown(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let bytesLeft = maxMarkdownBytes;
  let markdown = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done)
        return { markdown: markdown + decoder.decode(), truncated: false };

      const chunk = value.subarray(0, bytesLeft);
      markdown += decoder.decode(chunk, { stream: true });
      if (value.length > bytesLeft) {
        void reader.cancel().catch(() => {});
        return { markdown, truncated: true };
      }
      bytesLeft -= value.length;
    }
  } finally {
    reader.releaseLock();
  }
}
