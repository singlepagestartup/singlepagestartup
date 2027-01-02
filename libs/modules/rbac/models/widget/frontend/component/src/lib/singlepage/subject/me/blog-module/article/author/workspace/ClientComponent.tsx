"use client";

import { DeleteArticle } from "../DeleteArticle";
import {
  authorArticleHref,
  type IArticleSummary,
} from "@sps/rbac/models/subject/sdk/model";
import { Badge, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { ChevronRight, Newspaper, Plus } from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { localizedTitle, articleEditorText } from "../dictionary";
import { ProfilePicker, Scope, type IArticleAuthorScope } from "../Scope";
import { variant, type IComponentProps } from "./interface";

interface IArticleRowProps {
  article: IArticleSummary;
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
  const text = articleEditorText(language);
  const title = localizedTitle(article.title, language) || article.slug;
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
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
    >
      <Link
        href={authorArticleHref({
          language,
          socialModuleProfileId,
          view: "edit",
          articleId: article.id,
        })}
        className="group grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm hover:border-foreground/30 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid-cols-[auto_minmax(0,1fr)_10rem_8rem_auto]"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
          <Newspaper aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0 wrap-anywhere font-semibold">{title}</span>
        <Badge
          variant="outline"
          className="col-start-2 justify-self-start whitespace-normal text-muted-foreground sm:col-start-auto"
        >
          {article.variant === "hidden" ? text.draft : articleAccess}
        </Badge>
        <time
          dateTime={article.updatedAt}
          className="col-start-2 text-xs text-muted-foreground sm:col-start-auto sm:text-sm"
        >
          <span className="sr-only">{text.articleDate} </span>
          {new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
            new Date(article.updatedAt),
          )}
        </time>
        <ChevronRight
          className="col-start-3 row-start-1 size-4 text-muted-foreground group-hover:text-foreground sm:col-start-5"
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
}: IArticleAuthorScope & { language: string }) {
  const text = articleEditorText(language);
  const socialModuleProfileId = profile.id;
  return (
    <section
      className={settingsFormStyles.panel + " grid gap-5"}
      aria-label={text.myPublications}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ProfilePicker
          language={language}
          profiles={profiles}
          socialModuleProfileId={socialModuleProfileId}
        />
        <Link
          className={settingsFormStyles.primary + " ml-auto"}
          href={authorArticleHref({
            language,
            socialModuleProfileId,
            view: "new",
          })}
        >
          <Plus className="size-4" aria-hidden="true" />
          {text.newArticle}
        </Link>
      </div>
      {workspace.articles.length ? (
        <ul className="grid gap-2">
          {workspace.articles.map((article) => (
            <ArticleRow
              key={article.id}
              language={language}
              subjectId={subjectId}
              article={article}
              socialModuleProfileId={socialModuleProfileId}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{text.noArticles}</p>
      )}
    </section>
  );
}

export function ClientComponent({
  language,
  socialModuleProfileId,
}: Pick<IComponentProps, "language" | "socialModuleProfileId">) {
  return (
    <Scope language={language} socialModuleProfileId={socialModuleProfileId}>
      {(scope) => <Articles {...scope} language={language} />}
    </Scope>
  );
}
