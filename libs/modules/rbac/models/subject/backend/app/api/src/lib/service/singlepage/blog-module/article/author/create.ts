import { route as articleRoute } from "@sps/blog/models/article/sdk/model";
import { type IAuthorArticleCreateInput } from "@sps/rbac/models/subject/sdk/model";
import { route as authorRoute } from "@sps/social/relations/profiles-to-blog-module-articles/sdk/model";

import { filter, sameText } from "./utils";
import type { Service as AuthorArticles, IProfileScope } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IProfileScope, input: IAuthorArticleCreateInput) {
    const slug = `article-${input.requestId}`;
    return this.articles.subject.repository.withArticleFileLock(
      [`publication-request:${input.requestId}`, `publication-slug:${slug}`],
      async () => {
        const service = this.articles.blog.article;
        const existing =
          (await service.findArticleRequest(input.requestId)) ??
          (await service.find(filter({ slug })))[0];
        const fields = this.articles.articleFields(input);
        if (existing) {
          return this.articles.withArticleLock(
            { ...scope, articleId: existing.id },
            async () => {
              const article = await this.articles.managedArticle({
                ...scope,
                articleId: existing.id,
              });
              if (
                (article.metadata?.publicationRequestId !== input.requestId &&
                  article.slug !== slug) ||
                article.variant !== "hidden" ||
                !sameText(article.title, fields.title) ||
                !sameText(article.subtitle, fields.subtitle) ||
                !sameText(article.description, fields.description)
              ) {
                throw new Error(
                  "Conflict error. Article creation request cannot be replayed",
                );
              }
              return this.articles.detail(scope, article);
            },
          );
        }
        await this.articles.lockProfile(scope);
        const article = await service.create({
          data: {
            slug,
            ...fields,
            variant: "hidden",
            metadata: {
              publicationVisibility: "public",
              publicationRequestId: input.requestId,
            },
          },
        });
        const access = this.articles.subject.protectedContent;
        await access.issueRecordPermissions(
          [articleRoute + "/" + article.id],
          [await access.personalRoleId(scope.subjectId)],
        );
        await this.articles.subject.module.subjectsToBlogModuleArticles.create({
          data: {
            subjectId: scope.subjectId,
            blogModuleArticleId: article.id,
            variant: "publication",
          },
        });
        const author = await this.articles.authors.create({
          data: {
            profileId: scope.profileId,
            blogModuleArticleId: article.id,
            variant: "default",
          },
        });
        await access.issueRecordPermissions(
          [authorRoute + "/" + author.id],
          [],
        );
        return this.articles.detail(scope, article);
      },
      true,
    );
  }
}
