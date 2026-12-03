import type { Context } from "hono";
import { z } from "zod";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  connectionCommand,
  reservationConnectionCommand,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import type { Service } from "../../../service";

export class Handler {
  constructor(
    readonly service: Pick<
      Service,
      | "isAuthorizedService"
      | "authenticationMe"
      | "providerConnectionOperations"
    >,
  ) {}

  private async readRequest<T extends { storeId: string }>(
    c: Context,
    schema: z.ZodType<T>,
  ) {
    c.header("Cache-Control", "private, no-store");
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    const id = c.req.param("id");
    const storeId = c.req.param("storeId");
    const token = c.req.header("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (
      !id ||
      !storeId ||
      !token ||
      (await this.service.isAuthorizedService.getSubjectId(token)) !== id ||
      !(await this.service.authenticationMe({ subjectId: id }))?.authenticated
    ) {
      throw new HTTPException(401, {
        message: "A signed-in store owner is required",
      });
    }
    if (c.req.method === "GET") {
      const cursor = z.uuid().optional().safeParse(c.req.query("before"));
      if (!cursor.success) {
        throw new HTTPException(422, {
          message: "Invalid wallet history cursor",
        });
      }
      return {
        method: "GET" as const,
        id,
        storeId,
        before: cursor.data,
        associationsOnly: c.req.query("view") === "associations",
      };
    }
    const body = await c.req.json().catch(() => null);
    const parsed = schema.safeParse(body?.data);
    if (!parsed.success || parsed.data.storeId !== storeId) {
      throw new HTTPException(400, {
        message: "Invalid provider connection command",
      });
    }
    return { method: "POST" as const, id, command: parsed.data };
  }

  async execute(c: Context) {
    try {
      const request = await this.readRequest(
        c,
        z.union([reservationConnectionCommand, connectionCommand]),
      );
      const operations = this.service.providerConnectionOperations;
      if (!operations) {
        throw new Error(
          "Configuration error. Provider settings require the RBAC module",
        );
      }
      if (request.method === "GET") {
        if (request.associationsOnly) {
          const data = await operations.associations(
            request.id,
            request.storeId,
          );
          return c.json({ data });
        }
        const data = await operations.list(
          request.id,
          request.storeId,
          request.before,
        );
        return c.json({ data });
      }
      const result = await operations.change(request.id, request.command);
      const { id } = result;
      return c.json({ data: { id } });
    } catch (error) {
      throw this.httpError(error);
    }
  }

  private httpError(error: unknown) {
    if (error instanceof HTTPException) return error;
    const failure = getHttpErrorType(error);
    // Schema and driver errors may contain submitted credentials.
    return new HTTPException(failure.status, {
      message:
        failure.status >= 500
          ? "Provider connection unavailable"
          : "Provider operation rejected",
    });
  }
}
