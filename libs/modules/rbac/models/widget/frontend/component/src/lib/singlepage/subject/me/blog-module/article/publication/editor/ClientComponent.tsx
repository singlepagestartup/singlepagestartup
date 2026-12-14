"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationHref,
  publicationUpdateSchema,
  publicationWidgetSchema,
  type IPublicationDetail,
  type IPublicationUpdateInput,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState, type FormEvent } from "react";
import { localizedTitle, publicationText } from "../dictionary";
import { Scope, type IPublicationScope } from "../Scope";
import { Attachments, type ISelectedFile } from "./Attachments";
import {
  ContentFields,
  ProtectedFields,
  type IArticleFields,
  type TPublicationLocale,
} from "./Fields";
import { ProductChoice } from "./ProductChoice";
import type { IComponentProps } from "./interface";

type TArticleAccess = "public" | "private" | "paid";

interface ISubmission {
  requestId: string;
  metadata?: IPublicationUpdateInput;
  detail: IPublicationDetail | null;
  widgets: IPublicationWidgetInput[];
  files: (ISelectedFile & { orderIndex: number })[];
}

const accessChoices = ["public", "private", "paid"] as const;

function initialFields(article: IPublicationDetail | null): IArticleFields {
  return {
    title: article?.title ?? {},
    subtitle: article?.subtitle ?? {},
    description: article?.description ?? {},
  };
}

function emptyWidget(orderIndex: number): IPublicationWidgetInput {
  return { orderIndex, title: {}, description: {} };
}

function statusOf(error: unknown) {
  return error && typeof error === "object" && "status" in error
    ? error.status
    : undefined;
}

function Editor({
  language,
  subjectId,
  profile,
  workspace,
}: IPublicationScope & { language: string }) {
  const text = publicationText(language);
  const scope = { id: subjectId, socialModuleProfileId: profile.id };
  const page = { language, socialModuleProfileId: profile.id };
  const initial = workspace.article;
  const [detail, setDetail] = useState(initial);
  const [fields, setFields] = useState(() => initialFields(initial));
  const [widgets, setWidgets] = useState<IPublicationWidgetInput[]>(() =>
    initial?.privateWidgets.length ? initial.privateWidgets : [emptyWidget(0)],
  );
  const [files, setFiles] = useState<ISelectedFile[]>([]);
  const [access, setAccess] = useState<TArticleAccess>(
    initial?.visibility === "private"
      ? initial.productId
        ? "paid"
        : "private"
      : "public",
  );
  const [productId, setProductId] = useState(initial?.productId ?? "");
  const [locale, setLocale] = useState<TPublicationLocale>(
    language === "ru" ? "ru" : "en",
  );
  const [pending, setPending] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const attempt = useRef<ISubmission | undefined>(undefined);
  const submitting = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const accessGroup = useId();
  const accessHelp = useId();
  const hasSavedProtectedContent = Boolean(
    detail && (detail.privateWidgets.length || detail.privateFiles.length),
  );
  const preparedWidgets = widgets.filter(
    (widget) =>
      widget.placementId ||
      [
        ...Object.values(widget.title),
        ...Object.values(widget.description),
      ].some((value) => value.trim()),
  );
  const hasPendingProtectedContent = Boolean(
    preparedWidgets.length || files.length,
  );
  const publicAccessBlocked =
    hasSavedProtectedContent || hasPendingProtectedContent;
  const router = useRouter();
  const needsProduct = access === "paid";
  const productQuery = api.publicationProducts({
    ...scope,
    enabled: needsProduct,
  });

  const removeFile = useCallback(
    (id: string) =>
      setFiles((current) => current.filter((entry) => entry.id !== id)),
    [],
  );
  const selectFiles = useCallback(
    (selected: ISelectedFile[]) =>
      setFiles((current) => [...current, ...selected]),
    [],
  );

  function changeField(field: keyof IArticleFields, value: string) {
    setFields((current) => ({
      ...current,
      [field]: { ...current[field], [locale]: value },
    }));
  }

  function changeWidget(
    orderIndex: number,
    field: "description" | "title",
    value: string,
  ) {
    setWidgets((current) =>
      current.map((entry) =>
        entry.orderIndex === orderIndex
          ? { ...entry, [field]: { ...entry[field], [locale]: value } }
          : entry,
      ),
    );
  }

  function addWidget() {
    setWidgets((current) => [
      ...current,
      emptyWidget(
        Math.max(-1, ...current.map(({ orderIndex }) => orderIndex)) + 1,
      ),
    ]);
  }

  function report(message: string) {
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  function prepareSubmission(): ISubmission | undefined {
    if (access === "public" && publicAccessBlocked) {
      report(
        hasSavedProtectedContent
          ? text.existingProtected
          : text.pendingProtected,
      );
      return;
    }
    if (needsProduct && !publicAccessBlocked) {
      report(text.paidContentRequired);
      return;
    }
    if (
      needsProduct &&
      ([401, 403, 404].includes(Number(statusOf(productQuery.error))) ||
        !productQuery.data?.products.some(
          (entry) => entry.productId === productId,
        ))
    ) {
      report(text.productRequired);
      return;
    }
    const decoded = publicationUpdateSchema.safeParse({
      ...fields,
      visibility: access === "public" ? "public" : "private",
      productId: access === "paid" ? productId : null,
    });
    if (!decoded.success) {
      report(text.articleFieldsInvalid);
      return;
    }
    const modified: IPublicationWidgetInput[] = [];
    if (access !== "public") {
      for (const widget of preparedWidgets) {
        const savedWidget = detail?.privateWidgets.find(
          (entry) => entry.placementId === widget.placementId,
        );
        const parsed = publicationWidgetSchema.safeParse(widget);
        if (!parsed.success) {
          report(text.protectedFieldsInvalid);
          return;
        }
        if (
          savedWidget &&
          (["en", "ru"] as const).every(
            (language) =>
              (savedWidget.title[language] ?? "") ===
                (parsed.data.title[language] ?? "") &&
              (savedWidget.description[language] ?? "") ===
                (parsed.data.description[language] ?? ""),
          )
        )
          continue;
        modified.push(parsed.data);
      }
    }
    const nextOrder =
      Math.max(
        -1,
        ...(detail?.privateFiles ?? []).map(({ orderIndex }) => orderIndex),
      ) + 1;
    return {
      requestId: crypto.randomUUID(),
      metadata: decoded.data,
      detail,
      widgets: modified,
      files:
        access === "public"
          ? []
          : files.map((entry, index) => ({
              ...entry,
              orderIndex: nextOrder + index,
            })),
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError(undefined);
    setSaved(false);
    const submission = attempt.current ?? prepareSubmission();
    if (!submission) return;
    attempt.current = submission;
    submitting.current = true;
    setPending(true);
    setLocked(true);
    try {
      if (submission.metadata) {
        submission.detail = submission.detail
          ? await api.updatePublication({
              ...scope,
              articleId: submission.detail.id,
              data: submission.metadata,
            })
          : await api.createPublication({
              ...scope,
              data: { ...submission.metadata, requestId: submission.requestId },
            });
        submission.metadata = undefined;
        setDetail(submission.detail);
      }
      const articleId = submission.detail?.id;
      if (!articleId) return;
      for (const widget of submission.widgets.slice()) {
        const updated = await api.savePublicationWidget({
          ...scope,
          articleId,
          data: widget,
        });
        submission.widgets.shift();
        submission.detail = updated;
        setDetail(updated);
        const placement = updated.privateWidgets.find(
          ({ orderIndex }) => orderIndex === widget.orderIndex,
        );
        if (placement) {
          setWidgets((current) =>
            current.map((entry) =>
              entry.orderIndex === placement.orderIndex ? placement : entry,
            ),
          );
        }
      }
      for (const { id, file, orderIndex } of submission.files.slice()) {
        const updated = await api.uploadPublicationFile({
          ...scope,
          articleId,
          data: { file, orderIndex },
        });
        submission.files.shift();
        submission.detail = updated;
        setDetail(updated);
        removeFile(id);
      }
      attempt.current = undefined;
      setLocked(false);
      setSaved(true);
      if (!initial)
        router.replace(publicationHref({ ...page, view: "edit", articleId }));
    } catch (cause) {
      const status = statusOf(cause);
      const rejected =
        typeof status === "number" &&
        status >= 400 &&
        status < 500 &&
        ![408, 425, 429].includes(status);
      if (rejected) {
        attempt.current = undefined;
        setLocked(false);
      }
      report(
        status === 413
          ? text.fileTooLarge
          : !submission.metadata
            ? text.partialError
            : rejected
              ? text.saveError
              : text.uncertainError,
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {text.profiles} ·{" "}
          <strong className="text-foreground">
            {localizedTitle(profile.title, language) || profile.id}
          </strong>
        </p>
        <Link
          href={publicationHref(page)}
          className={settingsFormStyles.secondary}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {text.myPublications}
        </Link>
      </div>
      <fieldset disabled={locked} className="grid gap-5 disabled:opacity-70">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)]">
          <section
            aria-label={text.publicSection}
            className={settingsFormStyles.panel + " grid gap-4"}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className={settingsFormStyles.title}>
                  {text.publicSection}
                </h3>
                <p className={settingsFormStyles.description}>
                  {access === "public"
                    ? text.publicArticleHelp
                    : text.publicSectionHelp}
                </p>
              </div>
              <label className={settingsFormStyles.label}>
                {text.translation}
                <select
                  className={settingsFormStyles.field}
                  value={locale}
                  onChange={(event) =>
                    setLocale(event.currentTarget.value === "ru" ? "ru" : "en")
                  }
                >
                  <option value="ru">{text.russian}</option>
                  <option value="en">{text.english}</option>
                </select>
              </label>
            </div>
            <ContentFields
              content={fields}
              locale={locale}
              language={language}
              locked={locked}
              bodyLabel={
                access === "public" ? text.publicBody : text.publicIntroduction
              }
              onChange={changeField}
            />
          </section>
          <fieldset className={settingsFormStyles.panel + " grid gap-3"}>
            <legend className="sr-only">{text.access}</legend>
            <h3 className={settingsFormStyles.title}>{text.access}</h3>
            {accessChoices.map((choice) => (
              <label
                key={choice}
                className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm has-checked:border-foreground/30 has-checked:bg-muted/50 has-disabled:cursor-not-allowed has-disabled:opacity-70"
              >
                <input
                  type="radio"
                  name={accessGroup}
                  className="mt-1 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  value={choice}
                  disabled={choice === "public" && publicAccessBlocked}
                  aria-describedby={
                    choice === "public" && publicAccessBlocked
                      ? accessHelp
                      : undefined
                  }
                  checked={access === choice}
                  onChange={() => setAccess(choice)}
                />
                <span className="grid gap-1">
                  <span className="font-semibold">{text[choice]}</span>
                  <span className="text-muted-foreground">
                    {
                      text[
                        (choice + "Help") as
                          "publicHelp" | "privateHelp" | "paidHelp"
                      ]
                    }
                  </span>
                </span>
              </label>
            ))}
            {needsProduct && (
              <ProductChoice
                language={language}
                subjectId={subjectId}
                socialModuleProfileId={profile.id}
                value={productId}
                query={productQuery}
                locked={locked}
                onChange={setProductId}
              />
            )}
            {publicAccessBlocked && (
              <p id={accessHelp} className="text-sm text-muted-foreground">
                {hasSavedProtectedContent
                  ? text.existingProtected
                  : text.pendingProtected}
              </p>
            )}
          </fieldset>
        </div>
        {access !== "public" && (
          <section
            aria-label={text.protectedSection}
            className={settingsFormStyles.panel + " grid gap-4 lg:max-w-4xl"}
          >
            <div>
              <h3 className={settingsFormStyles.title}>
                {text.protectedSection}
              </h3>
              <p className={settingsFormStyles.description}>
                {text.protectedHelp}
              </p>
            </div>
            <ProtectedFields
              language={language}
              locale={locale}
              locked={locked}
              widgets={widgets}
              onChange={changeWidget}
              onAdd={addWidget}
            />
            <Attachments
              language={language}
              saved={detail?.privateFiles ?? []}
              selected={files}
              onSelect={selectFiles}
              onRemove={removeFile}
            />
          </section>
        )}
      </fieldset>
      {error && (
        <p
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm">
          {text.saved}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {detail && (
          <Link
            className={settingsFormStyles.secondary}
            href={
              "/" +
              encodeURIComponent(language) +
              "/blog/articles/" +
              encodeURIComponent(detail.slug)
            }
          >
            {text.openArticle}
          </Link>
        )}
        <button
          type="submit"
          className={settingsFormStyles.primary}
          disabled={pending}
        >
          {pending
            ? text.saving
            : locked
              ? text.retry
              : detail
                ? text.save
                : text.publish}
        </button>
      </div>
    </form>
  );
}

export function ClientComponent({
  language,
  socialModuleProfileId,
  blogModuleArticleId,
}: Pick<
  IComponentProps,
  "language" | "socialModuleProfileId" | "blogModuleArticleId"
>) {
  return (
    <Scope
      language={language}
      socialModuleProfileId={socialModuleProfileId}
      articleId={blogModuleArticleId}
      view={blogModuleArticleId ? "edit" : "new"}
    >
      {(scope) => (
        <Editor
          {...scope}
          language={language}
          key={
            scope.subjectId +
            ":" +
            scope.profile.id +
            ":" +
            (blogModuleArticleId ?? "new")
          }
        />
      )}
    </Scope>
  );
}
