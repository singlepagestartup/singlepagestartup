import type { Context } from "hono";
import { articlePrivateFileRoleDeleteSchema } from "@sps/rbac/models/subject/sdk/model";
import { articleFileError, checkEmptyArticleFileBody } from "../../../input";
import type { Service } from "../../../../../../../../service/singlepage/blog-module/article/private-files/find-by-id/role/find-by-id/delete";
export class Handler {
  constructor(protected readonly operation: Service) {}
  async execute(c: Context) {
    try {
      const { articleId, fileId, roleId } =
        articlePrivateFileRoleDeleteSchema.parse(c.req.param());
      checkEmptyArticleFileBody(c.req.raw.body);
      const data = await this.operation.execute(articleId, fileId, roleId);
      return c.json({ data });
    } catch (error) {
      articleFileError(error);
    }
  }
}
