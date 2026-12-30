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
import { ProfilePicker, Scope, type IPublicationScope } from "../Scope";
import { variant, type IComponentProps } from "./interface";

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
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
    >
      <Link
        href={publicationHref({
          language,
          socialModuleProfileId,
          view: "edit",
          articleId: article.id,
        })}
        className="group grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-5 text-sm hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:grid-cols-[auto_minmax(0,1fr)_9rem_8rem_7rem_auto]"
      >
        <span className="grid size-10 place-items-center rounded-xl bg-muted">
          <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
        </span>
        <span className="min-w-0 wrap-anywhere font-semibold leading-6 group-hover:underline">
          {title}
        </span>
        <span
          className={
            "col-start-2 justify-self-start rounded-full px-3 py-1 text-xs font-medium md:col-start-auto " +
            (isDraft
              ? "bg-muted text-muted-foreground"
              : "bg-primary/25 text-foreground")
          }
        >
          {isDraft ? text.draft : text.published}
        </span>
        <span className="col-start-2 text-muted-foreground md:col-start-auto">
          {articleAccess}
        </span>
        <time
          dateTime={article.updatedAt}
          className="col-start-2 text-muted-foreground tabular-nums md:col-start-auto md:text-end"
        >
          <span className="sr-only">{text.articleDate} </span>
          {new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
            new Date(article.updatedAt),
          )}
        </time>
        <ChevronRight
          className="col-start-3 row-start-1 size-4 text-muted-foreground group-hover:text-foreground md:col-start-6"
          aria-hidden="true"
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
  profiles,
  subjectId,
  workspace,
}: IPublicationScope & { language: string }) {
  const text = publicationText(language);
  const multipleProfiles = profiles.length > 1;
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card px-5">
      {multipleProfiles && (
        <div className="border-b border-border py-5">
          <div className="w-full min-w-0 sm:w-64">
            <ProfilePicker
              language={language}
              profiles={profiles}
              socialModuleProfileId={profile.id}
            />
          </div>
        </div>
      )}
      {workspace.articles.length ? (
        <ul className="divide-y divide-border">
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
      ) : (
        <div className="grid justify-items-center gap-2 py-10 text-center">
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
