import { publicationUpdateSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Context } from "hono";
import type { Service } from "../../../../../service";

import { Handler as ParentHandler } from "./index";
export class Handler extends ParentHandler<
  Service["authorPublications"]["update"]
> {
  execute(c: Context) {
    return this.respond(c, async () => {
      const { data, inlineImages } = await this.publication(
        c,
        publicationUpdateSchema,
      );
      return this.operation(this.articleScope(c), data, inlineImages);
    });
  }
}
