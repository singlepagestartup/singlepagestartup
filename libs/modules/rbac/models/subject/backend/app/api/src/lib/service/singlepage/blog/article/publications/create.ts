import { isDeepStrictEqual } from "node:util";
import { route as articleRoute } from "@sps/blog/models/article/sdk/model";
import {
  publicationInlineMediaSources,
  type IPublicationCreateInput,
  type IPublicationInlineImageInput,
} from "@sps/rbac/models/subject/sdk/model";
import { route as authorRoute } from "@sps/social/relations/profiles-to-blog-module-articles/sdk/model";

import {
  filter,
  sameText,
  articleSeo,
  articleUnavailable,
  requestedProductIds,
  linkedProductIds,
} from "./utils";
import type { Service as Publications, IProfileScope } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(
    scope: IProfileScope,
    input: IPublicationCreateInput,
    inlineImages: IPublicationInlineImageInput[] = [],
  ) {
    const productIds = requestedProductIds(input) ?? [];
    if (input.visibility === "public" && productIds.length) {
      throw new Error(
        "Validation error. Only private publications can use access products",
      );
    }
    const slug = input.slug ?? `article-${input.requestId}`;
    return this.publications.subject.repository.withArticleFileLock(
      [`publication-request:${input.requestId}`, `publication-slug:${slug}`],
      async () => {
        await this.publications.lockProfile(scope);
        const [existing] = await this.publications.blog.article.find(
          filter({ slug }),
        );
        const fields = this.publications.articleFields(input);
        if (existing) {
          if (
            input.slug &&
            existing.metadata?.publicationRequestId !== input.requestId
          )
            throw new Error("Conflict error. Article slug is already in use");
          return this.publications.withArticleLock(
            { ...scope, articleId: existing.id },
            async () => {
              const [article, owned, access] = await Promise.all([
                this.publications.blog.article.findById({ id: existing.id }),
                this.publications.ownsManagedArticle({
                  ...scope,
                  articleId: existing.id,
                }),
                this.publications.accessProducts(existing.id),
              ]);
              if (
                !article ||
                !owned ||
                article.slug !== slug ||
                !sameText(articleSeo(article).title, input.seo?.title) ||
                !sameText(
                  articleSeo(article).description,
                  input.seo?.description,
                ) ||
                article.variant !== fields.variant ||
                !this.publications.isPublication(article) ||
                this.publications.visibility(article) !== input.visibility ||
                !isDeepStrictEqual(linkedProductIds(access), productIds) ||
                !sameText(article.title, fields.title) ||
                !sameText(article.subtitle, fields.subtitle)
              ) {
                throw new Error(
                  "Conflict error. Article creation request cannot be replayed",
                );
              }
              const resolved =
                await this.publications.publicationImages.resolve(
                  article.id,
                  input,
                  inlineImages,
                  "replay",
                );
              if (!sameText(article.description, resolved.description)) {
                throw new Error(
                  "Conflict error. Article creation request cannot be replayed",
                );
              }
              return this.publications.detail(scope, article);
            },
          );
        }
        const roles = await this.publications.requireRoles(
          scope,
          productIds,
          productIds,
        );
        const hasMedia =
          publicationInlineMediaSources(input.description).size > 0;
        const article = await this.publications.blog.article.create({
          data: {
            slug,
            ...fields,
            ...(input.slug && {
              metadata: {
                ...fields.metadata,
                publicationRequestId: input.requestId,
              },
            }),
            description: hasMedia ? {} : fields.description,
          },
        });
        const access = this.publications.subject.protectedContent;
        const readers = input.hidden
          ? [await access.personalRoleId(scope.subjectId)]
          : [];
        await access.issueRecordPermissions(
          [articleRoute + "/" + article.id],
          readers,
        );
        const resolved = await this.publications.publicationImages.resolve(
          article.id,
          input,
          inlineImages,
          "create",
        );
        const saved = hasMedia
          ? await this.publications.blog.article.update({
              id: article.id,
              data: { description: resolved.description },
            })
          : article;
        if (!saved) {
          return articleUnavailable();
        }
        await this.publications.subject.module.subjectsToBlogModuleArticles.create(
          {
            data: {
              subjectId: scope.subjectId,
              blogModuleArticleId: article.id,
              variant: "publication",
            },
          },
        );
        const author = await this.publications.authors.create({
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
        for (const [productId, roleId] of roles) {
          await this.publications.attachProduct(
            article.id,
            [],
            productId,
            roleId,
          );
        }
        await this.publications.publicationImages.apply(article.id, resolved);
        return this.publications.detail(scope, saved);
      },
      true,
    );
  }
}
