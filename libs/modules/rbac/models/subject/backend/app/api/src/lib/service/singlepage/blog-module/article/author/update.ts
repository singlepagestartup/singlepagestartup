import {
  parseArticleContent,
  type IArticleUpdateInput,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  Service as AuthorArticles,
  IArticleScope,
  TArticleChanges,
} from "./index";
import { filter } from "./utils";

export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(scope: IArticleScope, input: IArticleUpdateInput) {
    const update = () =>
      this.articles.withArticleLock(scope, async () => {
        const article = await this.articles.managedArticle(scope);
        const wasHidden = article.variant === "hidden";
        const hidden =
          input.status === undefined ? wasHidden : input.status === "draft";
        const changes: TArticleChanges = {};
        if (input.title !== undefined) {
          changes.title = input.title;
          changes.adminTitle = input.title.en || input.title.ru;
        }
        if (input.subtitle !== undefined) changes.subtitle = input.subtitle;
        if (input.description !== undefined)
          changes.description = input.description;
        if (!hidden && (wasHidden || Object.keys(changes).length)) {
          parseArticleContent(
            {
              title: changes.title ?? article.title,
              subtitle: changes.subtitle ?? article.subtitle ?? {},
              description: changes.description ?? article.description,
            },
            true,
          );
        }
        if (input.slug !== undefined && input.slug !== article.slug) {
          const [existing] = await this.articles.blog.article.find(
            filter({ slug: input.slug }),
          );
          if (existing)
            throw new Error("Conflict error. Article slug is already in use");
          changes.slug = input.slug;
        }
        if (input.seo !== undefined) {
          const metadata = { ...article.metadata };
          const seo = { ...(metadata.seo as Record<string, unknown>) };
          for (const key of ["title", "description"] as const) {
            const values = { ...(seo[key] as Record<string, string>) };
            delete values.en;
            delete values.ru;
            Object.assign(values, input.seo[key]);
            if (Object.keys(values).length) seo[key] = values;
            else delete seo[key];
          }
          metadata.seo = seo;
          changes.metadata = metadata;
        }
        if (hidden !== wasHidden)
          return this.articles.readPermissions.changeStatus(
            scope,
            article,
            hidden,
            changes,
          );
        if (!Object.keys(changes).length)
          return this.articles.detail(scope, article);
        return this.articles.save(scope, changes);
      });
    if (input.slug === undefined) return update();
    return this.articles.subject.repository.withArticleFileLock(
      ["publication-slug:" + input.slug],
      update,
      true,
    );
  }
}
