"use client";
import { useId, useState } from "react";
import { twMerge } from "tailwind-merge";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { variant, type IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  const ru = props.language === "ru";
  const hint = useId();
  const [submitted, setSubmitted] = useState(false);
  if (props.signedIn === false)
    return (
      <a
        data-module="rbac"
        data-model="subject"
        data-variant={variant}
        href="/rbac/subject/authentication/select-method"
        className={styles.primary}
      >
        {ru ? "Войти для публикации" : "Sign in to publish"}
      </a>
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (props.pending || props.error) return;
        const fields = event.currentTarget.querySelectorAll<
          HTMLInputElement | HTMLTextAreaElement
        >("[required]");
        for (const field of Array.from(fields)) {
          if (!field.value.trim()) {
            field.setCustomValidity(ru ? "Заполните поле." : "Enter a value.");
            field.reportValidity();
            return;
          }
        }
        setSubmitted(true);
      }}
      onInput={(event) => {
        const field = event.target;
        if (
          field instanceof HTMLInputElement ||
          field instanceof HTMLTextAreaElement
        )
          field.setCustomValidity("");
        setSubmitted(false);
      }}
      className="mx-auto w-full max-w-3xl space-y-6"
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
    >
      <p className="text-sm text-muted-foreground">
        {ru
          ? "Автор — ваш текущий профиль. Платная подписка для публикации не нужна."
          : "You publish under your current profile. A paid subscription is not required."}
      </p>
      <fieldset disabled={props.pending} className="min-w-0 space-y-5">
        <label className="grid gap-1.5 text-sm font-medium">
          <span>{ru ? "Заголовок" : "Title"} *</span>
          <input
            required
            name="title"
            maxLength={160}
            className={styles.field}
            placeholder={ru ? undefined : "Article title"}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          <span>{ru ? "Краткое описание" : "Summary"} *</span>
          <textarea
            required
            name="summary"
            maxLength={500}
            className={twMerge(styles.textarea, "min-h-24")}
            placeholder={ru ? undefined : "What will the reader learn?"}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          <span>{ru ? "Текст статьи" : "Article"} *</span>
          <textarea
            required
            name="body"
            className={twMerge(styles.textarea, ru ? "min-h-80" : "min-h-64")}
            aria-describedby={ru ? hint : undefined}
            placeholder={
              ru ? undefined : "Write your article. Code blocks are optional."
            }
          />
        </label>
        {ru && (
          <p id={hint} className="text-xs leading-5 text-muted-foreground">
            Абзацы разделяйте пустой строкой. Для заголовка используйте #, для
            кода — три обратных апострофа. Черновик хранится до ухода со
            страницы.
          </p>
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          <span>{ru ? "Категория" : "Category"}</span>
          <select name="category" className={styles.field}>
            <option value="">{ru ? "Без категории" : "No category"}</option>
            {ru ? (
              <>
                <option>Серверная часть</option>
                <option>Запуск проекта</option>
                <option>Интерфейсы</option>
                <option>Модули фреймворка</option>
              </>
            ) : (
              <>
                <option>Frontend</option>
                <option>Backend</option>
                <option>DevOps</option>
              </>
            )}
          </select>
        </label>
      </fieldset>
      {props.error ? (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-destructive p-4 text-sm"
        >
          <p>{props.error}</p>
          {props.rejected ? (
            <button
              type="button"
              onClick={props.onEditDraft}
              className={styles.secondary}
            >
              {ru ? "Изменить черновик" : "Edit draft"}
            </button>
          ) : null}
        </div>
      ) : submitted ? (
        <p role="status" className="rounded-xl bg-muted p-4 text-sm">
          {ru
            ? "Поля заполнены. В Studio статья остаётся в этом примере и не публикуется на сайте."
            : "The article is ready. This preview does not publish to the website."}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={props.pending}
          className={styles.primary}
        >
          {props.pending
            ? ru
              ? "Публикуем…"
              : "Publishing…"
            : ru
              ? "Опубликовать статью"
              : "Publish article"}
        </button>
        {props.secondaryAction}
      </div>
    </form>
  );
}
