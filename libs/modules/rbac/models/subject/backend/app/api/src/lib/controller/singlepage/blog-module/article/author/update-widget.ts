import { articleWidgetUpdateSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Context } from "hono";
import type { Service } from "../../../../../service";

import { Handler as ParentHandler, id } from "./index";
export class Handler extends ParentHandler<
  Service["authorArticles"]["updateWidget"]
> {
  execute(c: Context) {
    return this.respond(c, async () =>
      this.operation(
        {
          ...this.articleScope(c),
          placementId: id.parse(c.req.param("placementId")),
        },
        await this.json(c, articleWidgetUpdateSchema),
      ),
    );
  }
}
