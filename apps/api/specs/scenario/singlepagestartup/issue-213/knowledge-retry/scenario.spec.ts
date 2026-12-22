import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { apiPair, ok, request } from "../api";

// The fixture owns the loopback gateway only when both APIs explicitly target it.
const gatewayPort = Number(process.env.SCENARIO_KNOWLEDGE_LLM_PORT);
const withGateway = gatewayPort ? describe : describe.skip;

withGateway("Knowledge indexing across API instances", () => {
  const [first, second] = apiPair();
  const sources = "/api/knowledge/sources";
  const operator = true;
  let outcome: number | "disconnect";
  let attempts: number;
  let content: string;
  const gateway = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (
      req.method === "GET" &&
      req.url === "/v1/models/local/default-embedding"
    ) {
      res.end(
        JSON.stringify({ id: "local/default-embedding", dimensions: 768 }),
      );
      return;
    }
    if (req.url !== "/v1/embeddings" || req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const part of req) body += part;
    const { input } = JSON.parse(body);
    if (input?.length !== 1 || input[0] !== content) {
      res.writeHead(400).end();
      return;
    }
    attempts++;
    if (outcome === "disconnect") {
      res.destroy();
      return;
    }
    if (outcome !== 200) {
      res.writeHead(outcome).end();
      return;
    }
    res.end(
      JSON.stringify({
        data: [{ index: 0, embedding: Array(768).fill(0.01) }],
      }),
    );
  });

  beforeAll(async () => {
    for (const api of [first, second]) {
      const { data } = await ok<{ data: unknown }>(api, {
        operator,
        path: "/api/knowledge/status",
      });
      expect(data).toMatchObject({
        embeddingProvider: "llm",
        embeddingUrl: "http://127.0.0.1:" + gatewayPort,
      });
    }
    await new Promise<void>((resolve, reject) => {
      gateway.once("error", reject);
      gateway.listen(gatewayPort, "127.0.0.1", resolve);
    });
  });
  afterAll(async () => {
    if (gateway.listening) {
      await new Promise<void>((resolve) => {
        gateway.close(() => resolve());
        gateway.closeAllConnections();
      });
    }
  });

  it.each([401, 429, "disconnect"] as const)(
    "retries only confirmed rejection after %s",
    async (failure) => {
      outcome = failure;
      attempts = 0;
      content = "Knowledge recovery " + randomUUID();
      const {
        data: { id },
      } = await ok<{ data: { id: string } }>(first, {
        operator,
        method: "POST",
        path: sources,
        data: { title: "Recovery fixture", slug: randomUUID(), content },
      });
      const path = sources + "/" + id;
      const reindex = (api: URL) =>
        request<{ data?: { indexed: number } }>(api, {
          operator,
          method: "POST",
          path: path + "/reindex",
        });
      try {
        expect((await reindex(first)).status).toBe(503);
        expect(attempts).toBe(1);
        outcome = 200;
        const result = await reindex(second);
        if (failure === "disconnect") {
          expect(result.status).toBe(503);
          expect(attempts).toBe(1);
          return;
        }
        expect(result).toMatchObject({
          status: 200,
          body: { data: { indexed: 1 } },
        });
        const { data } = await ok<{
          data: { contentHash: string; indexedContentHash: string };
        }>(first, { operator, path });
        expect(data.indexedContentHash).toBeTruthy();
        expect(data.indexedContentHash).toBe(data.contentHash);
        const repeated = await ok<{ data: { skipped: number } }>(first, {
          operator,
          method: "POST",
          path: "/api/knowledge/index",
          json: { sourceId: id },
        });
        expect(repeated.data.skipped).toBe(1);
        expect(attempts).toBe(2);
      } finally {
        await ok(first, { operator, method: "DELETE", path });
      }
    },
  );
});
