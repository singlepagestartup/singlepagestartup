import { publicationCreateSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Context } from "hono";
import type { Service } from "../../../../../service";

import { Handler as ParentHandler } from "./index";
export class Handler extends ParentHandler<
  Service["authorPublications"]["create"]
> {
  execute(c: Context) {
    return this.respond(
      c,
      async () => {
        const { data, inlineImages } = await this.publication(
          c,
          publicationCreateSchema,
        );
        return this.operation(this.profileScope(c), data, inlineImages);
      },
      true,
    );
  }
}
