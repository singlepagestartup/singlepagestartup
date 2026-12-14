"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationHref,
  publicationProductLimit,
  publicationUpdateSchema,
  publicationWidgetSchema,
  type IPublicationDetail,
  type IPublicationUpdateInput,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import {
  Button,
  RadioGroup,
  RadioGroupItem,
  settingsFormStyles,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";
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
  type ISectionDraft,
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
const locales = ["ru", "en"] as const;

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

function hasSectionContent(widget: IPublicationWidgetInput) {
  return (
    Boolean(widget.placementId) ||
    [...Object.values(widget.title), ...Object.values(widget.description)].some(
      (value) => value.trim(),
    )
  );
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
  const initialProductIds =
    initial?.productIds ?? (initial?.productId ? [initial.productId] : []);
  const [detail, setDetail] = useState(initial);
  const [fields, setFields] = useState(() => initialFields(initial));
  const [widgets, setWidgets] = useState<ISectionDraft[]>(() =>
    initial?.visibility === "private"
      ? initial.privateWidgets
      : [emptyWidget(0)],
  );
  const [files, setFiles] = useState<ISelectedFile[]>([]);
  const [access, setAccess] = useState<TArticleAccess>(
    initial?.visibility === "private"
      ? initialProductIds.length
        ? "paid"
        : "private"
      : "public",
  );
  const [productIds, setProductIds] = useState(initialProductIds);
  const [locale, setLocale] = useState<TPublicationLocale>(() => {
    const preferred = language === "ru" ? "ru" : "en";
    const alternate = preferred === "ru" ? "en" : "ru";
    return initial?.title[alternate]?.trim() &&
      !initial.title[preferred]?.trim()
      ? alternate
      : preferred;
  });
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
    (widget) => !widget.removed && hasSectionContent(widget),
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

  const toggleProduct = useCallback((productId: string) => {
    setProductIds((current) => {
      if (current.includes(productId))
        return current.filter((id) => id !== productId);
      return current.length < publicationProductLimit
        ? [...current, productId]
        : current;
    });
  }, []);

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

  const changeWidget = useCallback(
    (
      sectionId: string | number,
      field: "description" | "title",
      value: string,
    ) => {
      setWidgets((current) =>
        current.map((entry) =>
          (entry.placementId ?? entry.orderIndex) === sectionId
            ? { ...entry, [field]: { ...entry[field], [locale]: value } }
            : entry,
        ),
      );
    },
    [locale],
  );

  const toggleRemoval = useCallback((sectionId: string | number) => {
    setSaved(false);
    setError(undefined);
    setWidgets((current) =>
      current.flatMap((entry): ISectionDraft[] => {
        if ((entry.placementId ?? entry.orderIndex) !== sectionId)
          return [entry];
        if (!hasSectionContent(entry)) return [];
        const { removed, ...section } = entry;
        return [removed ? section : { ...section, removed: true }];
      }),
    );
  }, []);

  function addWidget() {
    setSaved(false);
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

  function reportContentError(
    issue: { path: PropertyKey[]; params?: Record<string, unknown> },
    section?: number,
  ) {
    const [field, language] = issue.path;
    if (language !== "ru" && language !== "en") {
      report(section ? text.protectedFieldsInvalid : text.articleFieldsInvalid);
      return;
    }
    setLocale(language);
    const body =
      access === "public" ? text.publicBody : text.publicIntroduction;
    const fieldNames: Record<string, string> = {
      title: section ? text.blockTitle : text.title,
      subtitle: text.summary,
      description: section ? text.continuation : body,
    };
    const fieldName = fieldNames[String(field)] ?? "";
    const label = [
      language === "ru" ? text.russian : text.english,
      section ? `${text.protectedSection} ${section}` : text.publicSection,
      fieldName,
    ].join(" · ");
    const reasons: Record<string, string> = {
      required: text.missingTranslationField,
      "invalid-link": text.invalidLink,
      "too-long": field === "subtitle" ? text.summaryTooLong : text.textTooLong,
      "invalid-content":
        field === "title" ? text.invalidTitle : text.invalidFormat,
    };
    const message = reasons[String(issue.params?.reason)] ?? text.invalidFormat;
    report(`${label}. ${message}`);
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
    if (
      needsProduct &&
      !hasPendingProtectedContent &&
      !detail?.privateFiles.length
    ) {
      report(text.paidContentRequired);
      return;
    }
    if (needsProduct) {
      if (!productIds.length) {
        report(text.productRequired);
        return;
      }
      if (productIds.length > publicationProductLimit) {
        report(`${text.productLimit} ${publicationProductLimit}`);
        return;
      }
      const available = productQuery.data?.products;
      if (
        !available ||
        [401, 403, 404].includes(Number(statusOf(productQuery.error)))
      ) {
        report(
          productQuery.isPending ? text.productLoading : text.productLoadError,
        );
        return;
      }
      const availableIds = new Set(available.map(({ productId }) => productId));
      if (productIds.some((id) => !availableIds.has(id))) {
        report(text.unavailableProducts);
        return;
      }
    }
    // Only send explicitly removed placements. Another editor may have added
    // sections since this form was opened.
    const removedPlacementIds = widgets.flatMap((widget) =>
      widget.removed && widget.placementId ? [widget.placementId] : [],
    );
    const decoded = publicationUpdateSchema.safeParse({
      ...(removedPlacementIds.length ? { removedPlacementIds } : {}),
      ...fields,
      visibility: access === "public" ? "public" : "private",
      productIds: access === "paid" ? productIds : [],
    });
    if (!decoded.success) {
      reportContentError(decoded.error.issues[0]);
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
          reportContentError(
            parsed.error.issues[0],
            widgets.indexOf(widget) + 1,
          );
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
        setWidgets((current) => current.filter((entry) => !entry.removed));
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
          ({ placementId, orderIndex }) =>
            widget.placementId
              ? placementId === widget.placementId
              : orderIndex === widget.orderIndex,
        );
        if (placement) {
          setWidgets((current) =>
            current.map((entry) =>
              (entry.placementId ?? entry.orderIndex) ===
              (widget.placementId ?? widget.orderIndex)
                ? placement
                : entry,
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
            <div>
              <h3 className={settingsFormStyles.title}>{text.publicSection}</h3>
              <p className={settingsFormStyles.description}>
                {access === "public"
                  ? text.publicArticleHelp
                  : text.publicSectionHelp}
              </p>
            </div>
            <Tabs
              value={locale}
              onValueChange={(value) => setLocale(value === "ru" ? "ru" : "en")}
              className="min-w-0"
            >
              <TabsList
                aria-label={text.translation}
                className="h-auto max-w-full flex-wrap justify-start"
              >
                <TabsTrigger value="ru" disabled={locked}>
                  {text.russian}
                </TabsTrigger>
                <TabsTrigger value="en" disabled={locked}>
                  {text.english}
                </TabsTrigger>
              </TabsList>
              {locales.map((entry) => (
                <TabsContent
                  value={entry}
                  key={entry}
                  className="mt-4 grid min-w-0 gap-4"
                >
                  {locale === entry && (
                    <ContentFields
                      content={fields}
                      locale={entry}
                      language={language}
                      locked={locked}
                      bodyLabel={
                        access === "public"
                          ? text.publicBody
                          : text.publicIntroduction
                      }
                      onChange={changeField}
                    />
                  )}
                </TabsContent>
              ))}
            </Tabs>
          </section>
          <section
            aria-labelledby={accessGroup}
            className={settingsFormStyles.panel + " grid gap-3"}
          >
            <h3 id={accessGroup} className={settingsFormStyles.title}>
              {text.access}
            </h3>
            <RadioGroup
              aria-labelledby={accessGroup}
              value={access}
              disabled={locked}
              onValueChange={(value) => setAccess(value as TArticleAccess)}
            >
              {accessChoices.map((choice) => {
                const id = `${accessGroup}-${choice}`;
                const blocked = choice === "public" && publicAccessBlocked;
                return (
                  <label
                    key={choice}
                    className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm has-data-[state=checked]:border-primary/40 has-data-[state=checked]:bg-primary/5 has-disabled:cursor-not-allowed has-disabled:opacity-70"
                  >
                    <RadioGroupItem
                      className="mt-0.5"
                      value={choice}
                      disabled={blocked}
                      aria-labelledby={id}
                      aria-describedby={blocked ? accessHelp : id + "-help"}
                    />
                    <span className="grid gap-1">
                      <span id={id} className="font-semibold">
                        {text[choice]}
                      </span>
                      <span id={id + "-help"} className="text-muted-foreground">
                        {text[`${choice}Help`]}
                      </span>
                    </span>
                  </label>
                );
              })}
            </RadioGroup>
            {needsProduct && (
              <ProductChoice
                language={language}
                selected={productIds}
                query={productQuery}
                locked={locked}
                onToggle={toggleProduct}
              />
            )}
            {publicAccessBlocked && (
              <p id={accessHelp} className="text-sm text-muted-foreground">
                {hasSavedProtectedContent
                  ? text.existingProtected
                  : text.pendingProtected}
              </p>
            )}
          </section>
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
              onToggleRemoval={toggleRemoval}
            />
            <Attachments
              language={language}
              saved={detail?.privateFiles ?? []}
              selected={files}
              disabled={locked}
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
        <Button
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
        </Button>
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
