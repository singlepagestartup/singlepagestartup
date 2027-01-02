import { articleCoverSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Context } from "hono";
import type { Service } from "../../../../../service";
import { Handler as ParentHandler } from "./index";
export class Handler extends ParentHandler<
  Service["authorArticles"]["updateCover"]
> {
  execute(c: Context) {
    return this.respond(c, async () => {
      const { data, inlineImages } = await this.articleBody(
        c,
        articleCoverSchema,
      );
      return this.operation(this.articleScope(c), data, inlineImages);
    });
  }
}
