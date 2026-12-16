import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";

interface IOptions {
  allowCurrentSubject?: boolean;
  getSubjectId: (accessToken: string) => Promise<string | undefined>;
  isAuthenticated: (subjectId: string, current: boolean) => Promise<boolean>;
}

export class Middleware {
  init(options: IOptions) {
    return createMiddleware(async (c, next) => {
      c.header("Cache-Control", "private, no-store");
      const token = c.req
        .header("Authorization")
        ?.match(/^Bearer (\S+)$/i)?.[1];
      const expectedSubjectId = c.req.param("id");
      if (!token || !expectedSubjectId) {
        throw new HTTPException(401, {
          message: "Authentication error. Sign in to continue",
        });
      }

      const subjectId = await options
        .getSubjectId(token)
        .catch(() => undefined);
      const current =
        options.allowCurrentSubject === true && expectedSubjectId === "me";
      if (
        !subjectId ||
        (!current && subjectId !== expectedSubjectId) ||
        !(await options.isAuthenticated(subjectId, current))
      ) {
        throw new HTTPException(401, {
          message: "Authentication error. Sign in to continue",
        });
      }

      c.set("signedInSubjectId", subjectId);
      await next();
    });
  }
}
