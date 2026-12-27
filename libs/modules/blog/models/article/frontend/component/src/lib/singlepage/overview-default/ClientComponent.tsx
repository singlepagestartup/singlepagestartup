"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { cn } from "@sps/shared-frontend-client-utils";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import { publicPublicationDownloadId } from "@sps/file-storage/models/file/sdk/model";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { articleTitleStyle } from "@sps/ui-adapter/tiptap";
import { FilePreview } from "@sps/ui-adapter";
import type { IArticleHeading, IClientComponentProps } from "./interface";

// Do not retain headings or offers from a previous reader after a session change.
const publicHeadings = ":is(h2,h3,h4,h5):not([data-article-reader] *)";

export function Component(props: IClientComponentProps) {
  const draftId = useId();
  const anchorPrefix = props.articleId ?? draftId;
  const body = useRef<HTMLDivElement>(null);
  const [headings, setHeadings] = useState<IArticleHeading[]>([]);
  useEffect(() => {
    const root = body.current;
    if (!root) return;
    function readHeadings() {
      const entries = [...root!.querySelectorAll<HTMLElement>(publicHeadings)]
        .map((target, index) => ({
          id: target.id || `article-${anchorPrefix}-section-${index}`,
          title: target.textContent?.trim() ?? "",
          target,
        }))
        .filter((heading) => heading.title);
      setHeadings((current) =>
        current.length === entries.length &&
        current.every(
          (heading, index) =>
            heading.id === entries[index].id &&
            heading.target === entries[index].target &&
            heading.title === entries[index].title,
        )
          ? current
          : entries,
      );
    }
    readHeadings();
    const observer = new MutationObserver(readHeadings);
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [anchorPrefix, props.body, props.publicContent]);

  // On mobile the contents appear above the article and shift the fragment target.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const section = headings.find(
      ({ id }) => `#${encodeURIComponent(id)}` === hash,
    );
    section?.target.scrollIntoView({ block: "start" });
  }, [headings]);

  function prepareTarget({ id, target }: IArticleHeading) {
    // Let nested widgets hydrate before changing their DOM attributes.
    if (!target.id) target.id = id;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  }

  const ru = props.language === "ru";
  return (
    <article
      data-variant={props.variant}
      {...(props.articleId && {
        "data-module": "blog",
        "data-model": "article",
        "data-id": props.articleId,
      })}
      className={cn(
        "mx-auto grid w-full min-w-0 max-w-7xl gap-8 px-5 py-8 lg:gap-10 lg:px-8 lg:py-12",
        props.className,
      )}
    >
      <header className="min-w-0 max-w-4xl">
        {!props.preview && props.categories && (
          <nav
            aria-label={ru ? "Категории статьи" : "Article categories"}
            className="mb-6 empty:hidden"
          >
            {props.categories}
          </nav>
        )}
        <h1 className={articleTitleStyle}>{props.title}</h1>
        {props.subtitle && (
          <div className="mt-5 max-w-3xl">{props.subtitle}</div>
        )}
      </header>
      <div
        className={cn(
          "grid min-w-0 grid-cols-1 items-start gap-6 lg:gap-10",
          !props.preview &&
            (headings.length > 0 || props.authorCard) &&
            "lg:grid-cols-[minmax(0,1fr)_19.2rem]",
        )}
      >
        <div className="group/article-content contents min-w-0 lg:block lg:space-y-8 [&_a]:[overflow-wrap:anywhere]">
          {props.media}
          <div className="order-1 min-w-0 space-y-8">
            <div
              ref={body}
              className="min-w-0 space-y-8 [&_:is(h2,h3,h4,h5)]:scroll-mt-28"
            >
              {props.body && (
                <div className="min-w-0 rounded-3xl border border-border bg-card p-5 break-words sm:p-8 [&>div>:first-child]:mt-0 [&>div>:last-child]:mb-0 [&_pre]:max-w-full [&_pre]:overflow-x-auto">
                  {props.body}
                </div>
              )}
              {props.publicContent}
            </div>
            {props.content}
            {(props.author || props.dateLabel) && (
              <footer className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-border bg-card px-5 py-4 text-sm sm:px-8">
                {props.author}
                {props.dateLabel && (
                  <time
                    dateTime={props.dateTime}
                    className="text-xs text-muted-foreground"
                  >
                    {props.dateLabel}
                  </time>
                )}
              </footer>
            )}
            {props.commentsContent}
          </div>
        </div>
        {!props.preview && (headings.length > 0 || props.authorCard) && (
          <aside
            aria-label={ru ? "Материалы статьи" : "Article resources"}
            className="contents min-w-0 lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:space-y-6 lg:overflow-y-auto"
          >
            {headings.length > 0 && (
              <section className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold">
                  {ru ? "В этой статье" : "In this guide"}
                </h2>
                <nav
                  aria-label={ru ? "Содержание статьи" : "In this guide"}
                  className="mt-3 grid grid-cols-1 justify-items-start gap-2"
                >
                  {headings.map((heading) => (
                    <a
                      key={heading.id}
                      href={`#${encodeURIComponent(heading.id)}`}
                      onClick={() => prepareTarget(heading)}
                      className={`text-sm leading-6 text-muted-foreground underline underline-offset-4 [overflow-wrap:anywhere] hover:text-foreground ${focus}`}
                    >
                      {heading.title}
                    </a>
                  ))}
                </nav>
              </section>
            )}
            {props.authorCard && (
              <div className="order-2 min-w-0 empty:hidden">
                {props.authorCard}
              </div>
            )}
          </aside>
        )}
      </div>
      {props.navigation}
    </article>
  );
}
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

interface IPublicDownloadProps {
  language: string;
  src: string;
  name: string;
}

export function PublicDownload({ language, src, name }: IPublicDownloadProps) {
  const download = useCallback(
    (signal?: AbortSignal) =>
      fileStorageModuleFileApi.download({
        src: new URL(src, NEXT_PUBLIC_API_SERVICE_URL).href,
        signal,
      }),
    [src],
  );
  const id = publicPublicationDownloadId(src);
  if (!id) return null;
  return (
    <div
      data-module="file-storage"
      data-model="file"
      data-id={id}
      data-variant="publication-inline-download"
    >
      <FilePreview
        language={language}
        name={name}
        onDownload={download}
        availability="download-only"
        layout="row"
      />
    </div>
  );
}
