import type { Context } from "hono";
import type { Service } from "../../../../../service";
import { Handler as ParentHandler, id } from "./index";
export class Handler extends ParentHandler<
  Service["authorPublications"]["findWidget"]
> {
  execute(c: Context) {
    return this.respond(c, async () => {
      return this.operation({
        ...this.articleScope(c),
        placementId: id.parse(c.req.param("placementId")),
      });
    });
  }
}
