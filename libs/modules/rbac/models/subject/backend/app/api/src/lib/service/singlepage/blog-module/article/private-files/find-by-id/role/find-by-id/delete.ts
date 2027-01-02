import type { Service as ArticleFiles } from "../../../../../../../startup/blog-module/article/private-files/index";
export class Service {
  constructor(protected readonly files: ArticleFiles) {}
  async execute(articleId: string, fileId: string, roleId: string) {
    return this.files.withAccessLock(articleId, roleId, fileId, async () => {
      await this.files.setRole(articleId, fileId, roleId, false);
    });
  }
}
