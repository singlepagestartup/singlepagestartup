"use client";

import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import {
  CircleAlert,
  FileQuestion,
  LockKeyhole,
  Plus,
  UserRoundPlus,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import {
  Component as BlogModuleArticle,
  articles,
  author,
  type IArticle,
  type IPublication,
} from "../../../../blog/article";
import { variant, type IComponentProps } from "./interface";
import { useWorkspaceHistory } from "../../../useWorkspaceHistory";
import { WorkspaceNotice } from "../../../../shared/record-table";

export function Component({
  empty,
  create: startNew,
  articleId,
  accessState,
  state = "ready",
  signInHref = "/rbac/subject/authentication/select-method",
  settingsHref = "/rbac/subjects/settings",
  saveError,
  language = "ru",
}: IComponentProps) {
  const create = useRef<HTMLButtonElement>(null);
  const en = language === "en";
  const [recovered, setRecovered] = useState(false);
  const [items, setItems] = useState<IArticle[]>(() =>
    empty || accessState ? [] : articles,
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
  const current = items.find((item) => item.id === editor);
  function back() {
    const selected = editor;
    setEditor(undefined);
    requestAnimationFrame(() =>
      ((selected && rows.current.get(selected)) || create.current)?.focus(),
    );
  }
  const record = useWorkspaceHistory(editor, (id) => {
    if (id) setEditor(id);
    else back();
  });

  function openArticle(id: string) {
    record(id);
    setEditor(id);
  }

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
    if (!current) record(id, true);
    setEditor(id);
  }

  function blockingNotice() {
    if (accessState === "guest") {
      return (
        <WorkspaceNotice
          icon={LockKeyhole}
          title={
            en
              ? "Sign in to manage articles"
              : "Войдите, чтобы управлять статьями"
          }
          description={
            en
              ? "You can then edit your articles and continue working on drafts."
              : "После входа вы сможете редактировать статьи и продолжить работу над черновиками."
          }
          action={{ label: en ? "Sign in" : "Войти", href: signInHref }}
        />
      );
    }
    if (accessState === "no-profile") {
      return (
        <WorkspaceNotice
          icon={UserRoundPlus}
          title={en ? "Set up your author profile" : "Настройте профиль автора"}
          description={
            en
              ? "Set up your profile to start writing. Readers will see your name on each article."
              : "Настройте профиль, чтобы создать первую статью. Читатели увидят ваше имя в каждой публикации."
          }
          action={{
            label: en ? "Profile settings" : "Настройки профиля",
            href: settingsHref,
          }}
        />
      );
    }
    if (accessState === "denied") {
      return (
        <WorkspaceNotice
          role="alert"
          icon={LockKeyhole}
          title={en ? "This article is unavailable." : "Статья недоступна."}
          description={
            en
              ? "Only administrators can manage articles."
              : "Управлять статьями могут только администраторы."
          }
        />
      );
    }
    if (editor && editor !== "new" && !current) {
      return (
        <WorkspaceNotice
          role="alert"
          icon={FileQuestion}
          title={en ? "This article is unavailable." : "Статья недоступна."}
          description={
            en
              ? "The article may have been deleted, or you may no longer have permission to edit it."
              : "Возможно, статью удалили или у вас больше нет прав на редактирование."
          }
          action={{
            label: en ? "View articles" : "Открыть статьи",
            onClick: back,
          }}
        />
      );
    }
    if (state === "error" && !recovered) {
      return (
        <WorkspaceNotice
          role="alert"
          icon={CircleAlert}
          title={en ? "Couldn’t load articles" : "Не удалось загрузить статьи"}
          description={
            en
              ? "Check your internet connection and try again."
              : "Проверьте подключение к интернету и попробуйте ещё раз."
          }
          action={{
            label: en ? "Try again" : "Повторить",
            onClick: () => {
              setRecovered(true);
              requestAnimationFrame(() => create.current?.focus());
            },
          }}
        />
      );
    }
    return null;
  }

  const notice = blockingNotice();
  const loading = !notice && state === "loading";
  const ready = !notice && !loading;

  function listContent() {
    if (notice) return notice;
    return (
      <BlogModuleArticle
        variant="publication-list"
        items={items}
        loading={loading}
        language={language}
        rows={rows}
        onSelect={openArticle}
      />
    );
  }

  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
      className="bg-muted text-foreground"
    >
      {ready && editor ? (
        <BlogModuleArticle
          variant="publication-editor"
          language={language}
          author={author[language]}
          initial={current}
          empty={!current}
          photos={photos}
          onSave={save}
          saveError={saveError}
          onDelete={
            current
              ? () => {
                  setItems((previous) =>
                    previous.filter((item) => item.id !== current.id),
                  );
                  record(undefined, true);
                  back();
                }
              : undefined
          }
        />
      ) : (
        <WebsiteBuilderModuleWidget
          variant="content-ecommerce-default"
          title={en ? "Articles" : "Статьи"}
          action={
            ready ? (
              <Button
                type="button"
                ref={create}
                className={settingsFormStyles.primary}
                onClick={() => openArticle("new")}
              >
                <Plus aria-hidden="true" className="size-5" />
                {en ? "New article" : "Новая статья"}
              </Button>
            ) : loading ? (
              <Skeleton
                aria-hidden
                className="h-11 w-36 rounded-xl bg-foreground/10 motion-reduce:animate-none"
              />
            ) : undefined
          }
        >
          {listContent()}
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
