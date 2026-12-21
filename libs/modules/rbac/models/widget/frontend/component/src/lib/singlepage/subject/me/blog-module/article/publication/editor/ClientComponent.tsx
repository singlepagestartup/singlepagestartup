"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationHref,
  publicationInlineImageLimits,
  publicationInlineImageSources,
  publicationMaterialSchema,
  publicationProductLimit,
  publicationUpdateSchema,
  publicationWidgetSchema,
  type IPublicationDetail,
  type IPublicationFile,
  type IPublicationInlineImageInput,
  type IPublicationUpdateInput,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RadioGroup,
  RadioGroupItem,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";
import {
  publicationMaterialFileIds,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { ArrowLeft, ChevronDown, Eye, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { localizedTitle, publicationText } from "../dictionary";
import { Scope, type IPublicationScope } from "../Scope";
import { Attachments, type ISelectedFile } from "./Attachments";
import {
  ContentFields,
  ProtectedFields,
  type IArticleFields,
  type ISectionDraft,
  type TPublicationLocale,
  type TSectionKind,
} from "./Fields";
import { replaceMaterialFile } from "./MaterialEditor";
import { ProductChoice } from "./ProductChoice";
import { PublicationPreview } from "./PublicationPreview";
import { variant, type IComponentProps } from "./interface";

type TArticleAccess = "public" | "private" | "paid";

interface ISubmission {
  inlineImages: IPublicationInlineImageInput[];
  requestId: string;
  metadata?: IPublicationUpdateInput;
  detail: IPublicationDetail | null;
  widgets: IPublicationWidgetInput[];
  files: (ISelectedFile & { orderIndex: number })[];
}

const accessChoices = ["public", "private", "paid"] as const;
const locales = ["ru", "en"] as const;
const emptyFiles: IPublicationFile[] = [];

function initialFields(article: IPublicationDetail | null): IArticleFields {
  return {
    title: article?.title ?? {},
    subtitle: article?.subtitle ?? {},
    description: article?.description ?? {},
  };
}

function newMaterial(kind: TSectionKind): IPublicationMaterial | undefined {
  return kind === "text" ? undefined : { kind, items: [{}] };
}

function emptyWidget(
  orderIndex: number,
  kind: TSectionKind = "text",
): IPublicationWidgetInput {
  return {
    orderIndex,
    title: {},
    description: {},
    material: newMaterial(kind),
  };
}

function hasSectionContent(widget: IPublicationWidgetInput) {
  return (
    Boolean(widget.placementId) ||
    Boolean(widget.material) ||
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
  const [preview, setPreview] = useState(false);
  const draftPhotos = useRef(
    new Map<string, IPublicationInlineImageInput & { url: string }>(),
  );
  const [photoRevision, setPhotoRevision] = useState(0);
  const clearPhotos = useCallback(() => {
    for (const { url } of draftPhotos.current.values())
      URL.revokeObjectURL(url);
    draftPhotos.current.clear();
  }, []);
  useEffect(() => clearPhotos, [clearPhotos]);
  const resolvePhotoSrc = useCallback(
    (src: string) => draftPhotos.current.get(src)?.url,
    [],
  );
  const attempt = useRef<ISubmission | undefined>(undefined);
  const submitting = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const accessGroup = useId();
  const accessHelp = useId();
  const savedFiles = detail?.privateFiles ?? emptyFiles;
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
  const productQuery = subjectApi.publicationProducts({
    ...scope,
    enabled: needsProduct,
  });

  const toggleProduct = useCallback((productId: string) => {
    setSaved(false);
    setProductIds((current) => {
      if (current.includes(productId))
        return current.filter((id) => id !== productId);
      return current.length < publicationProductLimit
        ? [...current, productId]
        : current;
    });
  }, []);

  const selectFiles = useCallback((selected: ISelectedFile[]) => {
    setSaved(false);
    setFiles((current) => [...current, ...selected]);
  }, []);

  function changeField(field: keyof IArticleFields, value: string) {
    setSaved(false);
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
      setSaved(false);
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

  const changeMaterial = useCallback(
    (sectionId: string | number, value: IPublicationMaterial) => {
      setSaved(false);
      setWidgets((current) =>
        current.map((entry) =>
          (entry.placementId ?? entry.orderIndex) === sectionId
            ? { ...entry, material: value }
            : entry,
        ),
      );
    },
    [],
  );

  const changeKind = useCallback(
    (sectionId: string | number, kind: TSectionKind) => {
      setSaved(false);
      setWidgets((current) =>
        current.map((entry) =>
          (entry.placementId ?? entry.orderIndex) === sectionId
            ? { ...entry, material: newMaterial(kind) ?? null }
            : entry,
        ),
      );
    },
    [],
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

  function addWidget(kind: TSectionKind) {
    setSaved(false);
    setWidgets((current) => [
      ...current,
      emptyWidget(
        Math.max(-1, ...current.map(({ orderIndex }) => orderIndex)) + 1,
        kind,
      ),
    ]);
  }

  const report = useCallback((message: string) => {
    setPreview(false);
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }, []);

  const insertPhoto = useCallback(
    (file: File) => {
      if (submitting.current || locked) return;
      const { maxFileBytes } = publicationInlineImageLimits;
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        !file.size ||
        file.size > maxFileBytes
      ) {
        report(
          text.photoInvalid.replace(
            "{size}",
            String(maxFileBytes / 1024 / 1024),
          ),
        );
        return;
      }
      const id = crypto.randomUUID();
      const src = "draft:" + id;
      draftPhotos.current.set(src, {
        id,
        file,
        url: URL.createObjectURL(file),
      });
      setError(undefined);
      return src;
    },
    [locked, report, text.photoInvalid],
  );

  const removeFile = useCallback(
    (id: string) => {
      if (
        widgets.some(
          (widget) =>
            widget.material &&
            publicationMaterialFileIds(widget.material).has(id),
        )
      ) {
        report(text.materialFileInUse);
        return;
      }
      setSaved(false);
      setFiles((current) => current.filter((entry) => entry.id !== id));
    },
    [report, text.materialFileInUse, widgets],
  );

  function reportContentError(
    issue: { path: PropertyKey[]; params?: Record<string, unknown> },
    section?: number,
  ) {
    const [field] = issue.path;
    if (section && field === "material") {
      const [, , item, , button] = issue.path;
      const ru = language === "ru";
      const location = [
        `${text.protectedSection} ${section}`,
        typeof item === "number" &&
          (ru ? `элемент ${item + 1}` : `item ${item + 1}`),
        typeof button === "number" &&
          (ru ? `кнопка ${button + 1}` : `button ${button + 1}`),
      ]
        .filter(Boolean)
        .join(", ");
      const message = issue.path.includes("url")
        ? ru
          ? "Укажите адрес ссылки, например https://example.org."
          : "Enter a link URL such as https://example.org."
        : text.invalidMaterial;
      report(`${location}. ${message}`);
      return;
    }
    const fieldLanguage = issue.path[1];
    if (fieldLanguage !== "ru" && fieldLanguage !== "en") {
      report(section ? text.protectedFieldsInvalid : text.articleFieldsInvalid);
      return;
    }
    setLocale(fieldLanguage);
    const body =
      access === "public" ? text.publicBody : text.publicIntroduction;
    const fieldNames: Record<string, string> = {
      title: section ? text.blockTitle : text.title,
      subtitle: text.summary,
      description: section ? text.continuation : body,
    };
    const fieldName = fieldNames[String(field)] ?? "";
    const label = [
      fieldLanguage === "ru" ? text.russian : text.english,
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
    // Keep removed photos local for undo. Send only references still present in either translation.
    const sources = publicationInlineImageSources(fields.description);
    const inlineImages: IPublicationInlineImageInput[] = [];
    for (const src of sources) {
      if (!src.startsWith("draft:")) continue;
      const photo = draftPhotos.current.get(src);
      if (!photo) {
        report(text.photoMissing);
        return;
      }
      inlineImages.push({ id: photo.id, file: photo.file });
    }
    const { maxCount, maxTotalBytes } = publicationInlineImageLimits;
    if (
      sources.length > maxCount ||
      inlineImages.reduce((total, { file }) => total + file.size, 0) >
        maxTotalBytes
    ) {
      report(
        text.photoLimit
          .replace("{count}", String(maxCount))
          .replace("{size}", String(maxTotalBytes / 1024 / 1024)),
      );
      return;
    }
    if (!decoded.success) {
      reportContentError(decoded.error.issues[0]);
      return;
    }
    const modified: IPublicationWidgetInput[] = [];
    if (access !== "public") {
      const availableFiles = new Set([
        ...savedFiles.map(({ id }) => id),
        ...files.map(({ id }) => id),
      ]);
      for (const widget of preparedWidgets) {
        const section = widgets.indexOf(widget) + 1;
        const savedWidget = detail?.privateWidgets.find(
          (entry) => entry.placementId === widget.placementId,
        );
        const parsed = publicationWidgetSchema.safeParse(widget);
        if (!parsed.success) {
          reportContentError(parsed.error.issues[0], section);
          return;
        }
        if (
          parsed.data.material &&
          [...publicationMaterialFileIds(parsed.data.material)].some(
            (id) => !availableFiles.has(id),
          )
        ) {
          report(
            `${text.protectedSection} ${section}. ${text.materialFileUnavailable}`,
          );
          return;
        }
        if (
          savedWidget &&
          savedWidget.orderIndex === parsed.data.orderIndex &&
          (savedWidget.material === widget.material ||
            JSON.stringify(
              publicationMaterialSchema.safeParse(savedWidget.material).data ??
                null,
            ) === JSON.stringify(parsed.data.material ?? null)) &&
          (["en", "ru"] as const).every(
            (language) =>
              (savedWidget.title[language] ?? "") ===
                (parsed.data.title[language] ?? "") &&
              (savedWidget.description[language] ?? "") ===
                (parsed.data.description[language] ?? ""),
          )
        )
          continue;
        if (
          !parsed.data.material &&
          !parsed.data.description.en &&
          !parsed.data.description.ru
        ) {
          report(
            `${text.protectedSection} ${section}. ${text.protectedFieldsInvalid}`,
          );
          return;
        }
        modified.push(parsed.data);
      }
    }
    const nextOrder =
      Math.max(-1, ...savedFiles.map(({ orderIndex }) => orderIndex)) + 1;
    return {
      requestId: crypto.randomUUID(),
      metadata: decoded.data,
      inlineImages,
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
        const request = submission.inlineImages.length
          ? { ...scope, inlineImages: submission.inlineImages }
          : scope;
        submission.detail = submission.detail
          ? await subjectApi.updatePublication({
              ...request,
              articleId: submission.detail.id,
              data: submission.metadata,
            })
          : await subjectApi.createPublication({
              ...request,
              data: { ...submission.metadata, requestId: submission.requestId },
            });
        submission.metadata = undefined;
        setDetail(submission.detail);
        // Reset undo history when a draft URL or removed photo stops being valid.
        if (
          draftPhotos.current.size ||
          (detail &&
            publicationInlineImageSources(detail.description).length >
              publicationInlineImageSources(submission.detail.description)
                .length)
        ) {
          setFields(initialFields(submission.detail));
          setPhotoRevision((previous) => previous + 1);
          submission.inlineImages = [];
          clearPhotos();
        }
        setWidgets((current) => current.filter((entry) => !entry.removed));
      }
      const articleId = submission.detail?.id;
      if (!articleId) return;
      for (const { id, file, orderIndex } of submission.files.slice()) {
        const updated = await subjectApi.uploadPublicationFile({
          ...scope,
          articleId,
          data: { file, orderIndex },
        });
        const uploaded = updated.privateFiles.find(
          (entry) => entry.orderIndex === orderIndex,
        );
        if (!uploaded)
          throw new Error("Missing file in publication upload response");
        submission.widgets = submission.widgets.map((entry) => ({
          ...entry,
          material: replaceMaterialFile(entry.material, id, uploaded.id),
        }));
        setWidgets((current) =>
          current.map((entry) => ({
            ...entry,
            material: replaceMaterialFile(entry.material, id, uploaded.id),
          })),
        );
        submission.files.shift();
        submission.detail = updated;
        setDetail(updated);
        setFiles((current) => current.filter((entry) => entry.id !== id));
      }
      for (const widget of submission.widgets.slice()) {
        const updated = await subjectApi.savePublicationWidget({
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
    <Tabs
      value={locale}
      onValueChange={(value) => setLocale(value === "ru" ? "ru" : "en")}
      className="min-w-0"
    >
      <form
        data-module="blog"
        data-model={detail ? "article" : undefined}
        data-id={detail?.id}
        data-variant={variant}
        onSubmit={submit}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            event.target instanceof HTMLInputElement &&
            ["text", "url", "search", "email", "number"].includes(
              event.target.type,
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="w-auto gap-2 px-2"
            >
              <Link href={publicationHref(page)}>
                <ArrowLeft aria-hidden="true" className="size-4" />
                {text.myPublications}
              </Link>
            </Button>
            <span
              data-module="social"
              data-model="profile"
              data-id={profile.id}
              data-variant={variant}
              className="border-s border-border ps-3 text-sm text-muted-foreground"
            >
              {localizedTitle(profile.title, language) || profile.id}
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <TabsList aria-label={text.translation} className="h-10">
              <TabsTrigger value="ru" disabled={locked}>
                {text.russian}
              </TabsTrigger>
              <TabsTrigger value="en" disabled={locked}>
                {text.english}
              </TabsTrigger>
            </TabsList>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="w-60 max-w-full justify-between gap-2"
                  aria-label={text.access}
                  aria-describedby={accessGroup + "-value"}
                  disabled={locked}
                >
                  <LockKeyhole aria-hidden="true" className="size-4" />
                  <span id={accessGroup + "-value"}>{text[access]}</span>
                  <ChevronDown aria-hidden="true" className="size-3" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                aria-labelledby={accessGroup}
                sideOffset={8}
                collisionPadding={12}
                className="grid max-h-[var(--radix-popover-content-available-height)] w-96 max-w-[calc(100vw-1.5rem)] gap-4 overflow-y-auto overscroll-contain rounded-2xl"
              >
                <h3 id={accessGroup} className="text-sm font-semibold">
                  {text.access}
                </h3>
                <RadioGroup
                  aria-labelledby={accessGroup}
                  value={access}
                  disabled={locked}
                  onValueChange={(value) => {
                    setSaved(false);
                    setAccess(value as TArticleAccess);
                  }}
                >
                  {accessChoices.map((choice) => {
                    const id = `${accessGroup}-${choice}`;
                    const blocked = choice === "public" && publicAccessBlocked;
                    return (
                      <label
                        key={choice}
                        className="flex min-h-9 cursor-pointer items-start gap-3 rounded-lg px-1 py-1 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-70"
                      >
                        <RadioGroupItem
                          className="mt-1"
                          value={choice}
                          disabled={blocked}
                          aria-labelledby={id}
                          aria-describedby={blocked ? accessHelp : id + "-help"}
                        />
                        <span className="grid gap-1">
                          <span id={id} className="font-medium">
                            {text[choice]}
                          </span>
                          <span
                            id={id + "-help"}
                            className="text-muted-foreground"
                          >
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
              </PopoverContent>
            </Popover>
            <Button
              type="button"
              variant="outline"
              className="w-auto gap-2"
              aria-pressed={preview}
              disabled={locked}
              onClick={() => setPreview(!preview)}
            >
              <Eye aria-hidden="true" className="size-4" />
              {preview ? text.returnToEditor : text.previewArticle}
            </Button>
            <Button type="submit" className="w-auto" disabled={pending}>
              {pending
                ? text.saving
                : locked
                  ? text.retry
                  : detail
                    ? text.save
                    : text.publish}
            </Button>
          </div>
        </div>

        {saved && preview && (
          <p
            role="status"
            className="mx-auto mt-5 max-w-[46rem] text-sm text-muted-foreground"
          >
            {text.saved}
          </p>
        )}
        {preview ? (
          <div className="pt-8">
            <PublicationPreview
              author={localizedTitle(profile.title, language)}
              language={language}
              locale={locale}
              fields={fields}
              resolvePhotoSrc={resolvePhotoSrc}
              widgets={widgets}
              saved={savedFiles}
              selected={files}
              access={access}
            />
          </div>
        ) : (
          <div className="mx-auto min-w-0 max-w-[46rem] px-1 pb-20 pt-10 sm:px-8 sm:pt-14">
            {error && (
              <p
                ref={errorRef}
                tabIndex={-1}
                role="alert"
                className="mb-5 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            {saved && (
              <p role="status" className="mb-5 text-sm text-muted-foreground">
                {text.saved}
              </p>
            )}
            <fieldset disabled={locked} className="min-w-0 disabled:opacity-70">
              <section aria-label={text.publicSection}>
                {locales.map((entry) => (
                  <TabsContent
                    value={entry}
                    key={entry}
                    className="m-0 space-y-5"
                  >
                    {locale === entry && (
                      <ContentFields
                        content={fields}
                        locale={entry}
                        language={language}
                        locked={locked}
                        introduction={access !== "public"}
                        photoRevision={photoRevision}
                        onInsertPhoto={insertPhoto}
                        onPhotoError={report}
                        resolvePhotoSrc={resolvePhotoSrc}
                        onChange={changeField}
                      />
                    )}
                  </TabsContent>
                ))}
              </section>
              {access !== "public" && (
                <section aria-label={text.protectedSection} className="mt-10">
                  <div className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    <LockKeyhole aria-hidden="true" className="size-4" />
                    {text[access]}
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="grid gap-8 pt-8">
                    <ProtectedFields
                      language={language}
                      locale={locale}
                      locked={locked}
                      widgets={widgets}
                      saved={savedFiles}
                      selected={files}
                      onSelectFiles={selectFiles}
                      onChange={changeWidget}
                      onMaterialChange={changeMaterial}
                      onKindChange={changeKind}
                      onAdd={addWidget}
                      onToggleRemoval={toggleRemoval}
                    />
                    <Attachments
                      language={language}
                      saved={savedFiles}
                      selected={files}
                      disabled={locked}
                      onSelect={selectFiles}
                      onRemove={removeFile}
                    />
                  </div>
                </section>
              )}
            </fieldset>
            {detail && (
              <Link
                className="mt-8 inline-flex text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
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
          </div>
        )}
      </form>
    </Tabs>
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
