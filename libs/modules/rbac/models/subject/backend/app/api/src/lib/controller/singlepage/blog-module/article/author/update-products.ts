import { articleAccessProductsSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Context } from "hono";
import type { Service } from "../../../../../service";
import { Handler as ParentHandler } from "./index";
export class Handler extends ParentHandler<
  Service["authorArticles"]["updateProducts"]
> {
  execute(c: Context) {
    return this.respond(c, async () => {
      return this.operation(
        this.articleScope(c),
        await this.json(c, articleAccessProductsSchema),
      );
    });
  }
}
