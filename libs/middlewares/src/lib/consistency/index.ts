import type { Hono, Env } from "hono";
import type { WSEvents } from "hono/ws";
import { upgradeWebSocket } from "@hono/bun";
import type { ServerWebSocket } from "bun";
import { createConsistencyRuntime } from "@sps/shared-backend-api";
import { websocketManager, verifyJwt } from "@sps/backend-utils";
import {
  RBAC_JWT_SECRET,
  expandLegacyTopics,
  RBAC_DIAGNOSTICS_READ_PATH,
} from "@sps/shared-utils";
import { v4 as uuidv4 } from "uuid";
import { Middleware as RevalidationMiddleware } from "../revalidation";
import { Middleware as OperatorSecretMiddleware } from "../operator-secret";

export interface IMiddlewareOptions {
  revalidation: Pick<RevalidationMiddleware, "revalidateTags">;
  resolveSubjectId?: (accessToken: string) => Promise<string>;
  runtime?: ReturnType<typeof createConsistencyRuntime>;
}

export class Middleware {
  readonly runtime: ReturnType<typeof createConsistencyRuntime>;

  constructor(options: IMiddlewareOptions) {
    this.runtime =
      options.runtime ||
      createConsistencyRuntime({
        verifyAuthorization: async (authorization) => {
          if (!authorization) return;
          if (!RBAC_JWT_SECRET)
            throw new Error("JWT verification is not configured");
          const token = authorization.replace(/^Bearer\s+/i, "");
          const claims = await verifyJwt(token, RBAC_JWT_SECRET, {
            type: "access",
          });
          const subject = claims.subject as { id?: unknown } | undefined;
          const resolveSubjectId = options.resolveSubjectId;
          if (
            resolveSubjectId &&
            typeof subject?.id === "string" &&
            typeof claims.exp === "number"
          ) {
            const id = await resolveSubjectId(token);
            return {
              id,
              expiresAt: claims.exp * 1000,
              isCurrent: async () => (await resolveSubjectId(token)) === id,
            };
          }
          return undefined;
        },
        invalidateTags: (tags) => options.revalidation.revalidateTags(tags),
        publishLegacy: async (topics) => {
          const now = Date.now();
          websocketManager.broadcastMessage({
            slug: "revalidation",
            payload: "/api",
            topics: expandLegacyTopics(topics),
            createdAt: new Date(now).toISOString(),
            expiresAt: new Date(now + 60000).toISOString(),
          });
        },
      });
  }

  init() {
    return this.runtime.middleware({
      excludedRoutes: [
        { regexPath: RBAC_DIAGNOSTICS_READ_PATH, methods: ["GET", "HEAD"] },
      ],
    });
  }

  async start() {
    await this.runtime.store.assertCoverage();
    return this.runtime.start();
  }

  registerRoutes<Environment extends Env>(app: Hono<Environment>) {
    app.post("/api/consistency/check", async (c) => {
      const body = await c.req.json().catch(() => null);
      if (
        !body ||
        typeof body !== "object" ||
        !("refs" in body) ||
        !Array.isArray(body.refs) ||
        body.refs.length > 100 ||
        !body.refs.every(
          (ref: unknown) => typeof ref === "string" && ref.length < 128,
        )
      )
        return c.json({ error: "Validation error. Invalid refs" }, 400);
      const data = await this.runtime.check(
        body.refs,
        c.req.header("Authorization") || "",
      );

      return c.json({
        data,
      });
    });
    app.get(
      "/api/consistency/status",
      new OperatorSecretMiddleware().init(),
      async (c) => {
        const diagnostics = await this.runtime.store.diagnostics();

        return c.json({
          data: {
            ...diagnostics,
            ...this.runtime.metrics(),
          },
        });
      },
    );
    app.get(
      "/ws/revalidation",
      upgradeWebSocket((c): WSEvents<ServerWebSocket> => {
        const clientId = c.req.header("X-Client-ID") || uuidv4();
        let socket:
          { send: (message: string) => void; close: () => void } | undefined;
        return {
          onOpen: (_event, ws) => {
            websocketManager.addClient(clientId, ws);
            socket = {
              send: (message) => {
                const raw = ws.raw;
                if (!raw || raw.readyState !== 1 || raw.send(message) === 0) {
                  throw new Error("WebSocket write failed");
                }
              },
              close: () => ws.close(),
            };
          },
          onMessage: (event, ws) => {
            if (!socket) return;
            void this.runtime
              .receive(socket, String(event.data))
              .catch(() => ws.close(1008, "Invalid subscription"));
          },
          onClose: () => {
            websocketManager.removeClient(clientId);
            if (socket) this.runtime.disconnect(socket);
          },
        };
      }),
    );
  }
}
