import { ArticleCover } from "../cover/Component";
import { ArticleRelatedDefault } from "../related-default/Component";
import { frameworkArticlePreviews } from "../card/Component";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as SharedIcon } from "../../../../shared/icon";
import { Contents } from "./ClientComponent";
import type { IComponentProps, ArticleOverviewDefaultProps } from "./interface";
export type { ArticleOverviewDefaultProps } from "./interface";

export const defaultArticleOverviewDefaultProps = {
  ...frameworkArticlePreviews[0],
  tags: [] as string[],
  relatedArticles: frameworkArticlePreviews.slice(1, 4),
} satisfies ArticleOverviewDefaultProps;

export function ArticleOverviewDefault(props: IComponentProps = {}) {
  const article = { ...defaultArticleOverviewDefaultProps, ...props };
  const cover = article.media?.[0];
  const related = article.relatedArticles.filter(
    (item) => item.id !== article.id,
  );
  const hasSidebar =
    article.outline.length > 0 || article.tagsCard || related.length > 0;
  return (
    <article
      className="mx-auto grid min-w-0 w-full max-w-7xl gap-8 px-5 py-8 lg:gap-10 lg:px-8 lg:py-12"
      data-ds-block="blog.article.overview-default"
      data-ds-imports="blog.article.cover blog.article.related-default website-builder.widget.content-rich"
      data-ds-layer="singlepage"
      data-module="blog"
      data-model="article"
      data-id={article.id}
      data-variant="overview-default"
    >
      <header className="min-w-0 max-w-4xl">
        {article.breadcrumb ?? (
          <p className="text-sm text-muted-foreground">{article.category}</p>
        )}
        <h1 className="mt-5 text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
          {article.title}
        </h1>
        {article.excerpt && (
          <p className="mt-4 max-w-3xl text-lg leading-8 text-muted-foreground">
            {article.excerpt}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          {article.author ?? (
            <span className="font-medium">{article.authorName}</span>
          )}
          {article.date && (
            <time
              dateTime={article.createdAt}
              className="text-muted-foreground"
            >
              {article.date}
            </time>
          )}
          {article.readTime && (
            <p className="inline-flex items-center gap-2 text-muted-foreground">
              <SharedIcon variant="phosphor" name="clock" />
              {article.readTime}
            </p>
          )}
        </div>
      </header>
      <div
        className={
          hasSidebar
            ? "grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10"
            : "min-w-0"
        }
      >
        <div className="contents min-w-0 lg:block lg:space-y-8">
          <div className="order-1 min-w-0 space-y-8">
            <div className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-8 [&_a]:[overflow-wrap:anywhere] [&_h2]:scroll-mt-24 [&_pre]:max-w-full">
              {article.coverImage && (
                <div className="mx-auto mb-8 w-full max-w-lg">
                  <ArticleCover
                    id={article.id}
                    fileId={cover?.id}
                    placementId={cover?.placementId}
                    coverImage={article.coverImage}
                    title={cover?.alt ?? article.title}
                  />
                </div>
              )}
              <WebsiteBuilderModuleWidget
                variant="content-rich"
                content={article.content}
              />
              {article.widgets}
            </div>
            {article.commentsContent}
          </div>
        </div>
        {hasSidebar && (
          <aside
            aria-label="Article resources"
            className="contents min-w-0 lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:space-y-6 lg:overflow-y-auto"
          >
            {article.outline.length > 0 && (
              <Contents sections={article.outline} />
            )}
            {article.tagsCard}
            {related.length > 0 && (
              <section className="order-2 min-w-0 rounded-2xl border border-border bg-card p-3">
                <h2 className="px-3 py-2 text-sm font-semibold">
                  Keep reading
                </h2>
                <div className="grid gap-1">
                  {related.map((item) => (
                    <ArticleRelatedDefault key={item.id} {...item} />
                  ))}
                </div>
              </section>
            )}
          </aside>
        )}
      </div>
      {article.navigation}
    </article>
  );
}
