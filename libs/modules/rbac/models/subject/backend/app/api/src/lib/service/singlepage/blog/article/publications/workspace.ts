import { type IPublicationWorkspace } from "@sps/rbac/models/subject/sdk/model";

import {
  filter,
  localized,
  articleUnavailable,
  linkedProductIds,
  groupBy,
} from "./utils";
import type { Service as Publications } from "./index";
export class Service {
  constructor(protected readonly publications: Publications) {}
  async execute(props: {
    subjectId: string;
    profileId?: string;
    articleId?: string;
  }): Promise<IPublicationWorkspace> {
    await this.publications.assertActor(props.subjectId);
    const profiles = (await this.publications.ownedProfiles(props.subjectId))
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
    const ownership =
      this.publications.subject.module.subjectsToBlogModuleArticles;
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
      this.publications.authors.find(
        filter({ blogModuleArticleId: articleIds }),
      ),
      this.publications.blog.article.find(filter({ id: articleIds })),
      this.publications.blog.articlesToEcommerceModuleProducts.find(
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
        this.publications.isPublication(article) &&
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
        this.publications.summary(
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
        ? await this.publications.detail(
            { subjectId: props.subjectId, profileId },
            selected,
          )
        : null,
    };
  }
}
