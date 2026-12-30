"use client";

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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select/primitives";
import {
  ChevronRight,
  FilePenLine,
  Newspaper,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import {
  Component as Editor,
  type IPublication,
} from "../subject-me-blog-module-publication-editor";
import { articles, authors, type IArticle } from "./fixtures";
import { variant, type IComponentProps } from "./interface";

export function Component({
  empty,
  create: startNew,
  language = "ru",
}: IComponentProps) {
  const authorField = useId();
  const create = useRef<HTMLButtonElement>(null);
  const en = language === "en";
  const [author, setAuthor] = useState(authors[0].id);
  const [items, setItems] = useState<IArticle[]>(empty ? [] : articles);
  const [editor, setEditor] = useState<string | undefined>(
    startNew ? "new" : undefined,
  );
  const [photos] = useState(() => new Map<string, string>());
  useEffect(
    () => () => {
      photos.forEach((url) => URL.revokeObjectURL(url));
      photos.clear();
    },
    [photos],
  );
  const current = items.find((item) => item.id === editor);
  const visible = items.filter((item) => item.author === author);
  const authorName = authors.find((item) => item.id === author)?.[language];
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
      author,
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
      {editor ? (
        <Editor
          variant="subject-me-blog-module-publication-editor"
          language={language}
          author={authorName}
          initial={current}
          empty={!current}
          photos={photos}
          onSave={save}
          onBack={() => setEditor(undefined)}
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
          <section className="min-w-0 rounded-2xl border border-border bg-card px-5">
            <div className="border-b border-border py-5">
              <div className={settingsFormStyles.label + " w-full sm:w-64"}>
                <label htmlFor={authorField}>
                  {en ? "Author profile" : "Профиль автора"}
                </label>
                <Select value={author} onValueChange={setAuthor}>
                  <SelectTrigger
                    id={authorField}
                    className={settingsFormStyles.field}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {authors.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item[language]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {visible.length === 0 ? (
              <div className="grid justify-items-center gap-2 py-10 text-center">
                <Newspaper
                  className="mb-2 size-7 text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="text-lg font-semibold">
                  {en
                    ? "No publications yet"
                    : "У этого профиля пока нет публикаций."}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {en
                    ? "Create your first article and save it as a draft."
                    : "Создайте первую статью и сохраните её как черновик."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {visible.map((article) => {
                  const Icon = article.published ? Newspaper : FilePenLine;
                  const title =
                    article.draft[language].title ||
                    article.draft[en ? "ru" : "en"].title;
                  return (
                    <li
                      key={article.id}
                      className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
                    >
                      <button
                        type="button"
                        className="group grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-5 text-left text-sm hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 md:grid-cols-[auto_minmax(0,1fr)_9rem_8rem_7rem_auto]"
                        onClick={() => setEditor(article.id)}
                      >
                        <span className="grid size-10 place-items-center rounded-xl bg-muted">
                          <Icon
                            aria-hidden="true"
                            className="size-5 text-muted-foreground"
                          />
                        </span>
                        <span className="font-semibold leading-6 [overflow-wrap:anywhere] group-hover:underline">
                          {title}
                        </span>
                        <span
                          className={
                            "col-start-2 justify-self-start rounded-full px-3 py-1 text-xs font-medium md:col-start-auto " +
                            (article.published
                              ? "bg-primary/25 text-foreground"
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
                        <span className="col-start-2 text-muted-foreground md:col-start-auto">
                          {access[article.access]}
                        </span>
                        <time
                          dateTime={article.date}
                          className="col-start-2 text-muted-foreground tabular-nums md:col-start-auto md:text-end"
                        >
                          {new Date(article.date).toLocaleDateString(
                            en ? "en-US" : "ru-RU",
                            {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              timeZone: "UTC",
                            },
                          )}
                        </time>
                        <ChevronRight
                          aria-hidden="true"
                          className="col-start-3 row-start-1 size-4 text-muted-foreground md:col-start-6"
                        />
                      </button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`${deleteLabel} · ${title}`}
                            className="size-11 rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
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
                              className="min-h-11 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
            )}
          </section>
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
