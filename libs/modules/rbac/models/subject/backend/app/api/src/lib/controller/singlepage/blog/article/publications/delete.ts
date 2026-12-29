import type { Context } from "hono";
import { z } from "zod";
import type { Service } from "../../../../../service";

import { Handler as ParentHandler } from "./index";
const deleteQuery = z.strictObject({
  // Hono's queries() retains duplicates, which a destructive command must reject.
  cascade: z.tuple([z.enum(["true", "false"])]).optional(),
});
export class Handler extends ParentHandler<
  Service["authorPublications"]["delete"]
> {
  execute(c: Context) {
    return this.respond(c, () => {
      z.null().parse(c.req.raw.body);
      const { cascade } = deleteQuery.parse(c.req.queries());
      const scope = this.articleScope(c);
      return this.operation(
        cascade?.[0] === "true" ? { ...scope, cascade: true } : scope,
      );
    });
  }
}
