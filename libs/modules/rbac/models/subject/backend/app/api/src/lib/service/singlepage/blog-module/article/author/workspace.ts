import { type IArticleWorkspace } from "@sps/rbac/models/subject/sdk/model";

import {
  filter,
  localized,
  articleUnavailable,
  linkedProductIds,
  groupBy,
} from "./utils";
import type { Service as AuthorArticles } from "./index";
export class Service {
  constructor(protected readonly articles: AuthorArticles) {}
  async execute(props: {
    subjectId: string;
    profileId?: string;
    articleId?: string;
  }): Promise<IArticleWorkspace> {
    await this.articles.assertActor(props.subjectId);
    const profiles = (await this.articles.ownedProfiles(props.subjectId))
      .map(({ id, title }) => ({ id, title: localized(title) }))
      .sort(
        (a, b) =>
          (a.title.en || a.title.ru).localeCompare(b.title.en || b.title.ru) ||
          a.id.localeCompare(b.id),
      );
    if (!props.profileId) {
      return { profiles, articles: [], article: null };
    }
    if (!profiles.some(({ id }) => id === props.profileId)) {
      throw new Error("Not Found error. Author profile is unavailable");
    }
    const profileId = props.profileId;
    const ownership = this.articles.subject.module.subjectsToBlogModuleArticles;
    const owned = await ownership.find(
      filter({
        subjectId: props.subjectId,
        variant: "publication",
      }),
    );
    const articleIds = [
      ...new Set(owned.map((link) => link.blogModuleArticleId)),
    ];
    if (!articleIds.length) {
      if (props.articleId) {
        return articleUnavailable();
      }
      return { profiles, articles: [], article: null };
    }

    const [owners, authors, articles, products] = await Promise.all([
      ownership.find(filter({ blogModuleArticleId: articleIds })),
      this.articles.authors.find(filter({ blogModuleArticleId: articleIds })),
      this.articles.blog.article.find(filter({ id: articleIds })),
      this.articles.blog.articlesToEcommerceModuleProducts.find(
        filter({
          articleId: articleIds,
          variant: "access",
        }),
      ),
    ]);
    const ownersByArticle = groupBy(
      owners,
      (record) => record.blogModuleArticleId,
    );
    const authorsByArticle = groupBy(
      authors,
      (record) => record.blogModuleArticleId,
    );
    const productsByArticle = groupBy(products, (record) => record.articleId);
    const eligible = articles.filter((article) => {
      const owner = ownersByArticle.get(article.id);
      const author = authorsByArticle.get(article.id);
      return (
        this.articles.isAuthorArticle(article) &&
        owner?.length === 1 &&
        owner[0].subjectId === props.subjectId &&
        owner[0].variant === "publication" &&
        author?.length === 1 &&
        author[0].profileId === profileId &&
        author[0].variant === "default"
      );
    });
    const listing = eligible
      .map((article) =>
        this.articles.summary(
          article,
          linkedProductIds(productsByArticle.get(article.id) ?? []),
        ),
      )
      .sort(
        (a, b) =>
          b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
      );
    const selected = eligible.find(({ id }) => id === props.articleId);
    if (props.articleId && !selected) {
      return articleUnavailable();
    }
    return {
      profiles,
      articles: listing,
      article: selected
        ? await this.articles.detail(
            { subjectId: props.subjectId, profileId },
            selected,
          )
        : null,
    };
  }
}
