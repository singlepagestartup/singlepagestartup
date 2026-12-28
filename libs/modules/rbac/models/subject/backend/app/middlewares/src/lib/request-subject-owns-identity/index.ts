import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import type { MiddlewareHandler } from "hono";
import type { Service as SubjectsToIdentitiesService } from "@sps/rbac/relations/subjects-to-identities/backend/app/api/src/lib/service";

export interface IMiddlewareGeneric {}

export class Middleware {
  constructor(
    private readonly getSubjectsToIdentities: () => Pick<
      SubjectsToIdentitiesService,
      "find"
    >,
  ) {}

  init(): MiddlewareHandler<any, any, {}> {
    return createMiddleware(async (c, next) => {
      try {
        const subjectId = c.req.param("uuid") ?? c.req.param("id");
        const identityId =
          c.req.param("identityUuid") ?? c.req.param("identityId");
        if (!subjectId || !identityId)
          throw new Error(
            "Validation error. Subject and Identity are required",
          );
        const links = await this.getSubjectsToIdentities().find({
          params: {
            limit: 2,
            filters: {
              and: [{ column: "identityId", method: "eq", value: identityId }],
            },
          },
        });
        if (
          !links.length ||
          links[0].subjectId !== subjectId ||
          links[0].variant !== "default"
        )
          throw new Error("Not Found error. No subjects to identities found");
        if (links.length !== 1)
          throw new Error(
            "Internal error. Multiple subjects to identities found",
          );
        return next();
      } catch (error) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }
    });
  }
}
