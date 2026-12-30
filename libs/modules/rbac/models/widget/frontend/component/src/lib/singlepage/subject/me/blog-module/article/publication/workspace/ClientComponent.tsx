"use client";

import { DeleteArticle } from "../DeleteArticle";
import {
  publicationHref,
  type IPublicationSummary,
} from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { ChevronRight, FilePenLine, Newspaper, Plus } from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { localizedTitle, publicationText } from "../dictionary";
import { Scope, type IPublicationScope } from "../Scope";
import { variant, type IComponentProps } from "./interface";

const columns =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-3 px-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] md:gap-x-4";

interface IArticleRowProps {
  article: IPublicationSummary;
  language: string;
  subjectId: string;
  socialModuleProfileId: string;
}

const ArticleRow = memo(function ArticleRow({
  article,
  language,
  subjectId,
  socialModuleProfileId,
}: IArticleRowProps) {
  const text = publicationText(language);
  const title = localizedTitle(article.title, language) || article.slug;
  const isDraft = article.variant === "hidden";
  const Icon = isDraft ? FilePenLine : Newspaper;
  const isPaid = article.productIds
    ? article.productIds.length > 0
    : Boolean(article.productId);
  const articleAccess =
    article.visibility === "public"
      ? text.public
      : isPaid
        ? text.paid
        : text.private;
  return (
    <li
      data-module="blog"
      data-model="article"
      data-id={article.id}
      data-variant={variant}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] items-center pr-3"
    >
      <Link
        href={publicationHref({
          language,
          socialModuleProfileId,
          view: "edit",
          articleId: article.id,
        })}
        className={
          columns +
          " group gap-y-1.5 py-4 text-start text-sm transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        }
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground md:grid">
            <Icon aria-hidden size={20} />
          </span>
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
            {title}
          </span>
        </span>
        <time
          dateTime={article.updatedAt}
          className="col-start-1 row-start-2 text-xs text-muted-foreground tabular-nums md:col-start-2 md:row-start-1 md:text-sm"
        >
          <span className="sr-only">{text.articleDate} </span>
          {new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
            new Date(article.updatedAt),
          )}
        </time>
        <span
          className={
            "col-start-1 row-start-3 w-fit max-w-full rounded-full px-3 py-1 text-xs font-medium [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 " +
            (isDraft ? "bg-muted" : "bg-primary/25")
          }
        >
          {isDraft ? text.draft : text.published}
        </span>
        <span className="col-start-1 row-start-4 text-xs text-muted-foreground [overflow-wrap:anywhere] md:col-start-4 md:row-start-1 md:text-sm">
          {articleAccess}
        </span>
        <ChevronRight
          aria-hidden
          size={16}
          className="col-start-2 row-start-1 row-span-4 text-muted-foreground group-hover:text-foreground md:col-start-5 md:row-span-1 md:row-start-1"
        />
      </Link>
      <DeleteArticle
        language={language}
        title={title}
        articleId={article.id}
        subjectId={subjectId}
        socialModuleProfileId={socialModuleProfileId}
      />
    </li>
  );
});

function Articles({
  language,
  profile,
  subjectId,
  workspace,
}: IPublicationScope & { language: string }) {
  const text = publicationText(language);
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
      {workspace.articles.length ? (
        <>
          <div
            aria-hidden
            className="hidden border-b border-border bg-muted/40 py-3 pr-14 text-xs font-medium text-muted-foreground md:block"
          >
            <div className={columns}>
              <span>{text.article}</span>
              <span>{text.articleDate}</span>
              <span>{text.statusColumn}</span>
              <span>{text.accessColumn}</span>
            </div>
          </div>
          <ul
            aria-label={text.myPublications}
            className="divide-y divide-border"
          >
            {workspace.articles.map((article) => (
              <ArticleRow
                key={article.id}
                language={language}
                subjectId={subjectId}
                article={article}
                socialModuleProfileId={profile.id}
              />
            ))}
          </ul>
        </>
      ) : (
        <div className="grid justify-items-center gap-2 px-5 py-12 text-center">
          <Newspaper
            className="mb-2 size-7 text-muted-foreground"
            aria-hidden="true"
          />
          <h2 className="text-lg font-semibold">{text.noArticles}</h2>
          <p className="text-sm text-muted-foreground">
            {text.firstArticleHint}
          </p>
        </div>
      )}
    </div>
  );
}

export function ClientComponent({
  language,
  socialModuleProfileId,
}: Pick<IComponentProps, "language" | "socialModuleProfileId">) {
  const text = publicationText(language);
  return (
    <section className="grid min-w-0 gap-6" aria-label={text.myPublications}>
      <Scope
        language={language}
        socialModuleProfileId={socialModuleProfileId}
        renderHeader={(profile) => (
          <header className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-4">
            <h1 className="min-w-0 wrap-anywhere text-3xl font-semibold leading-9 tracking-tight text-foreground">
              {text.myPublications}
            </h1>
            {profile && (
              <Link
                className={settingsFormStyles.primary}
                href={publicationHref({
                  language,
                  socialModuleProfileId: profile.id,
                  view: "new",
                })}
              >
                <Plus className="size-5" aria-hidden="true" />
                {text.newArticle}
              </Link>
            )}
          </header>
        )}
      >
        {(scope) => <Articles {...scope} language={language} />}
      </Scope>
    </section>
  );
}
