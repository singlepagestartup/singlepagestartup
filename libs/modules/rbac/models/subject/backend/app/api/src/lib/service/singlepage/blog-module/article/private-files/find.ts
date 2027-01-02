import type { Service as ArticleFiles } from "../../../../startup/blog-module/article/private-files/index";
export class Service {
  constructor(protected readonly files: ArticleFiles) {}
  async execute(articleId: string) {
    return this.files.list(articleId);
  }
}
