import type { IArticlePrivateFileCreate } from "@sps/rbac/models/subject/sdk/model";
import type { Service as ArticleFiles } from "../../../../startup/blog-module/article/private-files/index";
export class Service {
  constructor(protected readonly files: ArticleFiles) {}
  async execute(
    articleId: string,
    data: IArticlePrivateFileCreate,
    file: File,
  ) {
    return this.files.withAccessLock(
      articleId,
      data.roleId,
      undefined,
      async () => {
        const fileRecord = await this.files.createAttachment(
          articleId,
          file,
          data.orderIndex,
        );
        await this.files.setRole(articleId, fileRecord.id, data.roleId, true);
      },
    );
  }
}
