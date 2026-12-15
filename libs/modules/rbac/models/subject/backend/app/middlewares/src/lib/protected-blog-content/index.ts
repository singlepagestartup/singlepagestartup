import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import {
  getHttpErrorType,
  rbacSecretMatches,
  readRbacSecret,
} from "@sps/backend-utils";
import { route as placements } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { route as widgets } from "@sps/website-builder/models/widget/sdk/model";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";

interface IOptions {
  subjectId(token: string): Promise<string | undefined>;
  placement(
    id: string,
    subjectId?: string,
    operator?: boolean,
  ): Promise<unknown>;
  widget(id: string, subjectId?: string, operator?: boolean): Promise<unknown>;
}

/**
 * Resolve protected rows before the shared response and permission caches.
 * Undefined means the regular CRUD scope owns the request. A refusal must
 * never fall through to a public template permission.
 */
export class Middleware {
  init(options: IOptions) {
    return createMiddleware(async (c, next) => {
      if (c.req.method !== "GET" && c.req.method !== "HEAD") return next();
      const path = c.req.path.replace(/\/$/, "");
      const separator = path.lastIndexOf("/");
      const collection = path.slice(0, separator);
      const read =
        collection === placements
          ? options.placement
          : collection === widgets
            ? options.widget
            : undefined;
      if (!read) return next();
      const id = path.slice(separator + 1);
      if (!UUID_VALUE_REGEX.test(id)) return next();
      const token = c.req
        .header("Authorization")
        ?.match(/^Bearer (\S+)$/i)?.[1];
      try {
        const operator = rbacSecretMatches(readRbacSecret(c));
        const subjectId =
          !operator && token
            ? await options.subjectId(token).catch(() => undefined)
            : undefined;
        const data = await read(id.toLowerCase(), subjectId, operator);
        if (data === undefined) return next();
        c.header("Cache-Control", "private, no-store");
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        return c.json({ data });
      } catch (error) {
        c.header("Cache-Control", "private, no-store");
        const { status, message } = getHttpErrorType(error);
        throw new HTTPException(status, {
          message: status >= 500 ? "Unable to read content" : message,
        });
      }
    });
  }
}
