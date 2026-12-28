import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { z } from "zod";

export class Middleware {
  init(
    check: (
      actorId: string,
      storeId: string,
      ...ids: string[]
    ) => Promise<unknown>,
    ...keys: string[]
  ) {
    return createMiddleware(async (c, next) => {
      const actorId = c.get("signedInSubjectId") as string;
      const storeId = c.req.param("storeId");
      if (!actorId || !storeId || !z.uuid().safeParse(storeId).success) {
        throw new HTTPException(422, {
          message: "Validation error. Invalid workspace identity",
        });
      }
      const resources = keys.map((key) => {
        const id = c.req.param(key);
        const parsed =
          key === "stageId"
            ? z.string().trim().min(1).max(80).safeParse(id)
            : z.uuid().toLowerCase().safeParse(id);
        if (!parsed.success)
          throw new HTTPException(422, {
            message: "Validation error. Invalid workspace resource ID",
          });
        return parsed.data;
      });
      try {
        await check(actorId, storeId.toLowerCase(), ...resources);
      } catch (error) {
        const failure = getHttpErrorType(error);
        throw new HTTPException(failure.status, {
          message:
            failure.status >= 500
              ? "Workspace access unavailable"
              : failure.message,
        });
      }
      await next();
    });
  }
}
