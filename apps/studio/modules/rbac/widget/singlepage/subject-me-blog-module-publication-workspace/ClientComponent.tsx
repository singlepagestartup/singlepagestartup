"use client";

import { TableEmptyState } from "@sps/shared-ui-shadcn/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@sps/shared-ui-shadcn/alert-dialog";
import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import {
  ChevronRight,
  FilePenLine,
  Newspaper,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import {
  Component as Editor,
  type IPublication,
} from "../subject-me-blog-module-publication-editor";
import { articles, author, longArticle, type IArticle } from "./fixtures";
import { variant, type IComponentProps } from "./interface";

const columns =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-3 px-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] md:gap-x-4";

export function Component({
  empty,
  longValues,
  create: startNew,
  articleId,
  accessState,
  settingsHref,
  saveError,
  language = "ru",
}: IComponentProps) {
  const create = useRef<HTMLButtonElement>(null);
  const en = language === "en";
  const [items, setItems] = useState<IArticle[]>(() =>
    empty ? [] : longValues ? [...articles, longArticle] : articles,
  );
  const [editor, setEditor] = useState<string | undefined>(
    startNew ? "new" : articleId,
  );
  const [photos] = useState(() => new Map<string, string>());
  useEffect(
    () => () => {
      photos.forEach((url) => URL.revokeObjectURL(url));
      photos.clear();
    },
    [photos],
  );
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const [unavailable, setUnavailable] = useState(accessState === "denied");
  const current = items.find((item) => item.id === editor);
  function back() {
    const selected = editor;
    setEditor(undefined);
    setUnavailable(false);
    requestAnimationFrame(() =>
      ((selected && rows.current.get(selected)) || create.current)?.focus(),
    );
  }
  const access = en
    ? {
        public: "Public article",
        private: "Private blocks",
        paid: "Paid blocks",
      }
    : {
        public: "Открытая статья",
        private: "Закрытые блоки",
        paid: "Платные блоки",
      };
  const deleteLabel = en ? "Delete article" : "Удалить статью";
  function save(value: IPublication) {
    const id = current?.id ?? crypto.randomUUID();
    const item = {
      ...value,
      id,
      date: new Date().toISOString().slice(0, 10),
    };
    setItems((previous) => [
      item,
      ...previous.filter((entry) => entry.id !== id),
    ]);
    setEditor(id);
  }

  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
      className="bg-muted text-foreground"
    >
      {accessState === "no-profile" ||
      unavailable ||
      (editor && editor !== "new" && !current) ? (
        <WebsiteBuilderModuleWidget
          variant="content-ecommerce-default"
          title={en ? "My publications" : "Мои публикации"}
        >
          <div className="grid gap-4 justify-items-start rounded-2xl border border-border bg-card p-5 text-sm">
            {accessState === "no-profile" ? (
              <>
                <p>
                  {en
                    ? "Set up a profile before creating an article."
                    : "Чтобы создать статью, настройте профиль."}
                </p>
                <a
                  className={settingsFormStyles.secondary}
                  href={settingsHref}
                  target="_top"
                >
                  {en ? "Profile settings" : "Настройки профиля"}
                </a>
              </>
            ) : (
              <>
                <p role="alert">
                  {en ? "This article is unavailable." : "Статья недоступна."}
                </p>
                <Button
                  type="button"
                  className={settingsFormStyles.secondary}
                  onClick={back}
                >
                  {en ? "Back to publications" : "К публикациям"}
                </Button>
              </>
            )}
          </div>
        </WebsiteBuilderModuleWidget>
      ) : editor ? (
        <Editor
          variant="subject-me-blog-module-publication-editor"
          language={language}
          author={author[language]}
          initial={current}
          empty={!current}
          photos={photos}
          onSave={save}
          saveError={saveError}
          onBack={back}
          onDelete={
            current
              ? () => {
                  setItems((previous) =>
                    previous.filter((item) => item.id !== current.id),
                  );
                  back();
                }
              : undefined
          }
        />
      ) : (
        <WebsiteBuilderModuleWidget
          variant="content-ecommerce-default"
          title={en ? "My publications" : "Мои публикации"}
          action={
            <Button
              type="button"
              ref={create}
              className={settingsFormStyles.primary}
              onClick={() => setEditor("new")}
            >
              <Plus aria-hidden="true" className="size-5" />
              {en ? "New article" : "Новая статья"}
            </Button>
          }
        >
          <section
            className={
              items.length
                ? "min-w-0 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground"
                : "min-w-0"
            }
          >
            {items.length === 0 ? (
              <TableEmptyState
                icon={<Newspaper />}
                title={en ? "No publications yet" : "Публикаций пока нет."}
                description={
                  en
                    ? "Create your first article and save it as a draft."
                    : "Создайте первую статью и сохраните её как черновик."
                }
              />
            ) : (
              <>
                <div
                  aria-hidden
                  className="hidden border-b border-border bg-muted/40 py-3 pr-14 text-xs font-medium text-muted-foreground md:block"
                >
                  <div className={columns}>
                    <span>{en ? "Article" : "Статья"}</span>
                    <span>{en ? "Updated" : "Изменена"}</span>
                    <span>{en ? "Status" : "Статус"}</span>
                    <span>{en ? "Access" : "Доступ"}</span>
                  </div>
                </div>
                <ul
                  aria-label={en ? "My publications" : "Мои публикации"}
                  className="divide-y divide-border"
                >
                  {items.map((article) => {
                    const Icon = article.published ? Newspaper : FilePenLine;
                    const title =
                      article.draft[language].title ||
                      article.draft[en ? "ru" : "en"].title;
                    return (
                      <li
                        key={article.id}
                        data-module="blog"
                        data-model="article"
                        data-variant={variant}
                        data-id={article.id}
                        className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] items-center pr-3"
                      >
                        <button
                          type="button"
                          className={
                            columns +
                            " group gap-y-1.5 py-4 text-start text-sm transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                          }
                          ref={(button) => {
                            if (button) rows.current.set(article.id, button);
                            else rows.current.delete(article.id);
                          }}
                          onClick={() => setEditor(article.id)}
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
                            dateTime={article.date}
                            className="col-start-1 row-start-2 text-xs text-muted-foreground tabular-nums md:col-start-2 md:row-start-1 md:text-sm"
                          >
                            <span className="sr-only">
                              {en ? "Updated " : "Изменена "}
                            </span>
                            {new Date(article.date).toLocaleDateString(
                              en ? "en-US" : "ru-RU",
                              { dateStyle: "medium", timeZone: "UTC" },
                            )}
                          </time>
                          <span
                            className={
                              "col-start-1 row-start-3 w-fit max-w-full rounded-full px-2.5 py-1 text-xs font-medium [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 " +
                              (article.published
                                ? "bg-primary/20 text-foreground/80"
                                : "bg-muted text-muted-foreground")
                            }
                          >
                            {article.published
                              ? en
                                ? "Published"
                                : "Опубликована"
                              : en
                                ? "Draft"
                                : "Черновик"}
                          </span>
                          <span className="col-start-1 row-start-4 text-xs text-muted-foreground [overflow-wrap:anywhere] md:col-start-4 md:row-start-1 md:text-sm">
                            {access[article.access]}
                          </span>
                          <ChevronRight
                            aria-hidden
                            size={16}
                            className="col-start-2 row-start-1 row-span-4 text-muted-foreground group-hover:text-foreground md:col-start-5 md:row-span-1 md:row-start-1"
                          />
                        </button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="destructive-ghost"
                              size="icon"
                              aria-label={`${deleteLabel} · ${title}`}
                              className="size-11 shrink-0 rounded-xl"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent
                            className={
                              settingsFormStyles.panel +
                              " w-[calc(100%_-_2rem)] sm:rounded-2xl"
                            }
                            overlayClassName="bg-black/40"
                          >
                            <AlertDialogHeader>
                              <AlertDialogTitle className="wrap-anywhere">
                                {en
                                  ? `Delete “${title}”?`
                                  : `Удалить статью «${title}»?`}
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                {en
                                  ? "The article and its private sections will disappear from this example."
                                  : "Статья и её закрытые разделы исчезнут из этого примера."}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="min-h-11 rounded-xl">
                                {en ? "Cancel" : "Отмена"}
                              </AlertDialogCancel>
                              <AlertDialogAction
                                className="min-h-11 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-90 active:brightness-85 focus-visible:ring-destructive"
                                onClick={() => {
                                  setItems((previous) =>
                                    previous.filter(
                                      (item) => item.id !== article.id,
                                    ),
                                  );
                                  requestAnimationFrame(() =>
                                    create.current?.focus(),
                                  );
                                }}
                              >
                                {deleteLabel}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
