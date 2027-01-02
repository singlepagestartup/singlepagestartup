import type { Context } from "hono";
import { articlePrivateFileFindSchema } from "@sps/rbac/models/subject/sdk/model";
import { articleFileError } from "./input";
import type { Service } from "../../../../../service/singlepage/blog-module/article/private-files/find";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context) {
    try {
      const { articleId } = articlePrivateFileFindSchema.parse(c.req.param());
      const data = await this.operation.execute(articleId);
      return c.json({ data });
    } catch (error) {
      articleFileError(error);
    }
  }
}
