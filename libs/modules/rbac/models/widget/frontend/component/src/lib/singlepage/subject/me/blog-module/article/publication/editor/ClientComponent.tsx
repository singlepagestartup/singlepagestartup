"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationDivider,
  publicationHref,
  publicationInlineImageLimits,
  publicationSlugSchema,
  parseArticleContent,
  publicationUploadWithinLimits,
  samePublicationMaterial,
  publicationProductLimit,
  articleFieldsSchema,
  publicationWidgetSchema,
  type IPublicationDetail,
  type IPublicationFile,
  type IPublicationInlineImageInput,
  type IArticleContentInput,
  type IArticleUpdateInput,
  type IPublicationSeo,
  type IPublicationWidget,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import {
  publicationMaterialFileIds,
  publicationMaterialInput,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { readPublicationBlocks } from "@sps/shared-frontend-client-utils/rich-text";
import {
  publicPublicationImageId,
  publicPublicationVideoId,
  publicPublicationDownloadId,
} from "@sps/file-storage/models/file/sdk/model";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import { ArticleSettings, ArticleSeo } from "./ArticleSettings";
import { DeleteArticle } from "../DeleteArticle";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { localizedTitle, publicationText } from "../dictionary";
import { Scope, type IPublicationScope } from "../Scope";
import { DraftFile } from "./DraftFile";
import type { ISelectedFile } from "./DraftFile";
import {
  ContentFields,
  LanguageSwitch,
  BlockFields,
  type IArticleFields,
  type ISectionDraft,
  type TPublicationLocale,
  type TSectionKind,
} from "./Fields";
import { replaceMaterialFile, fileBlockKind } from "./MaterialEditor";
import { Toolbar, type TArticleAccess } from "./Toolbar";
import {
  PublicationPreview,
  type TPreviewAudience,
} from "./PublicationPreview";
import { variant, type IComponentProps } from "./interface";

interface ILegacyUpload {
  id: string;
  path: string;
  name: string;
  purpose: "download" | "material";
}
interface ISubmission {
  legacy: ILegacyUpload[];
  inlineImages: IPublicationInlineImageInput[];
  requestId: string;
  metadata?: IArticleContentInput;
  publishAfterSave: boolean;
  removedPlacementIds: string[];
  slug?: string;
  coverUploadId?: string | null;
  seo?: IPublicationSeo;
  productIds?: string[];
  detail: IPublicationDetail | null;
  widgets: {
    draftId: string;
    placementId?: string;
    data: IPublicationWidgetInput;
  }[];
  orderedDraftIds: string[];
  placementIds: Map<string, string>;
  files: ISelectedFile[];
}

const locales = ["ru", "en"] as const;
const emptySelectedFiles: ISelectedFile[] = [];
const emptyFiles: IPublicationFile[] = [];

// Older editor documents may contain inline media or placement markers.
// Keep their first text block as the teaser and reopen remaining blocks in order.
function hasTeaser(block?: ReturnType<typeof readPublicationBlocks>[number]) {
  return Boolean(
    block?.length &&
    ![
      "slider",
      "image",
      "video",
      "download",
      "protectedBlock",
      "horizontalRule",
    ].includes(block[0].type ?? ""),
  );
}
function teaser(value: string) {
  const [first] = readPublicationBlocks(value);
  return hasTeaser(first)
    ? JSON.stringify({ type: "doc", content: first })
    : "";
}
function initialFields(article: IPublicationDetail | null): IArticleFields {
  return {
    title: article?.title ?? {},
    subtitle: article?.subtitle ?? {},
    description: article
      ? Object.fromEntries(
          locales.map((locale) => [
            locale,
            teaser(article.description[locale]),
          ]),
        )
      : {},
  };
}

function savedSection(
  widget: IPublicationWidget,
  files: IPublicationFile[],
  draftId = widget.placementId,
): ISectionDraft {
  const fileId =
    widget.material?.kind === "media" &&
    widget.material.items[0]?.fileStorageModuleFileId;
  const file = fileId && files.find((entry) => entry.id === fileId);
  return {
    ...widget,
    draftId,
    protected: widget.visibility === "private",
    fileKind: file
      ? file.purpose === "download"
        ? "file"
        : fileBlockKind(file)
      : undefined,
  };
}

function newSection(
  orderIndex: number,
  kind: TSectionKind = "text",
  files: ISelectedFile[] = [],
): ISectionDraft {
  const section: ISectionDraft = {
    draftId: crypto.randomUUID(),
    orderIndex,
    title: {},
    description: {},
  };
  if (kind === "divider") {
    section.description = { ru: publicationDivider, en: publicationDivider };
  } else if (kind !== "text") {
    section.fileKind = kind === "slider" ? undefined : kind;
    section.material = {
      kind: kind === "slider" ? "slider" : "media",
      items: files.map(({ id }) => ({ fileStorageModuleFileId: id })),
    };
  }
  return section;
}

function nextPosition(occupied: Set<number>) {
  let index = Math.max(-1, ...occupied) + 1;
  if (index > 2147483647) {
    index = 0;
    while (occupied.has(index)) index++;
  }
  occupied.add(index);
  return index;
}

function hasSectionContent(widget: ISectionDraft) {
  return (
    Boolean(widget.placementId) ||
    Boolean(widget.material) ||
    [...Object.values(widget.title), ...Object.values(widget.description)].some(
      (value) => value.trim(),
    )
  );
}

// Merge translations into one sequence. Existing documents may have different
// numbers of paragraphs, so match editor blocks, never individual text nodes.
function editorBlocks(article: IPublicationDetail | null): ISectionDraft[] {
  if (!article) return [newSection(0)];
  const saved = article.widgets.map((widget) =>
    savedSection(widget, article.privateFiles),
  );
  const pending = new Map(saved.map((entry) => [entry.orderIndex, entry]));
  const positions = new Set(pending.keys());
  const blocks: ISectionDraft[] = [];
  const keys: string[] = [];
  for (const locale of locales) {
    let cursor = 0;
    const legacy = readPublicationBlocks(article.description[locale]);
    for (const content of legacy.slice(hasTeaser(legacy[0]) ? 1 : 0)) {
      const { type, attrs } = content[0] ?? {};
      if (type === "protectedBlock") {
        const widget = saved.find(
          (block) => block.orderIndex === attrs?.orderIndex,
        );
        if (!widget) continue;
        if (pending.delete(widget.orderIndex)) {
          blocks.splice(cursor, 0, widget);
          keys.splice(cursor, 0, "protected");
        }
        cursor = Math.max(cursor, blocks.indexOf(widget) + 1);
        continue;
      }
      const key =
        type === "slider"
          ? "slider:" + attrs?.id
          : attrs?.src
            ? type + ":" + attrs.src
            : type === "horizontalRule"
              ? "divider"
              : "text";
      let index = keys.indexOf(key, cursor);
      if (index < 0) {
        index = cursor;
        const block = newSection(
          nextPosition(positions),
          key === "divider" ? "divider" : "text",
        );
        if (type === "slider" && attrs?.photos) {
          block.sliderId = attrs.id;
          block.material = {
            kind: "slider",
            items: attrs.photos.map((fileStorageModuleFileId) => ({
              fileStorageModuleFileId,
            })),
          };
        } else if (
          (type === "image" || type === "video" || type === "download") &&
          attrs?.src
        ) {
          block.fileKind =
            type === "image" ? "photo" : type === "video" ? "video" : "file";
          block.material = {
            kind: "media",
            items: [{ fileStorageModuleFileId: attrs.src }],
          };
          block.downloadName = attrs.name;
        }
        keys.splice(index, 0, key);
        blocks.splice(index, 0, block);
      }
      const block = blocks[index];
      if (type === "image")
        block.caption = { ...block.caption, [locale]: attrs?.alt ?? "" };
      else if (key === "text" && content.length)
        block.description[locale] = JSON.stringify({ type: "doc", content });
      cursor = index + 1;
    }
  }
  blocks.push(...pending.values());
  return blocks.length ? blocks : [newSection(0)];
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
  const [hidden, setHidden] = useState(initial?.variant === "hidden");
  const [fields, setFields] = useState(() => initialFields(initial));
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [seo, setSeo] = useState<IPublicationSeo>(initial?.seo ?? {});
  const [coverUploadId, setCoverUploadId] = useState<string | null>();
  const [widgets, setWidgets] = useState(() => editorBlocks(initial));
  const [queuedFiles, setFiles] = useState<ISelectedFile[]>([]);
  const [access, setAccess] = useState<TArticleAccess>(
    initial?.visibility === "private"
      ? initialProductIds.length
        ? "paid"
        : "private"
      : "public",
  );
  const [productIds, setProductIds] = useState(initialProductIds);
  const [defaultLocale] = useState<TPublicationLocale>(() => {
    const preferred = language === "ru" ? "ru" : "en";
    const alternate = preferred === "ru" ? "en" : "ru";
    return initial?.title[alternate]?.trim() &&
      !initial.title[preferred]?.trim()
      ? alternate
      : preferred;
  });
  const [headingLocale, setHeadingLocale] = useState(defaultLocale);
  const [blockLocales, setBlockLocales] = useState<
    Partial<Record<string, TPublicationLocale>>
  >({});
  const [preview, setPreview] = useState<{
    audience: TPreviewAudience;
    locale: TPublicationLocale;
  } | null>(null);
  const locale = preview?.locale ?? headingLocale;
  const publishedLocale = detail?.title[locale]?.trim()
    ? locale
    : locale === "ru"
      ? "en"
      : "ru";
  const [pending, setPending] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const urls = useRef(new Map<File, string>());
  useEffect(() => {
    const current = urls.current;
    const retained = new Set(queuedFiles.map(({ file }) => file));
    for (const [file, url] of current) {
      if (!retained.has(file)) {
        URL.revokeObjectURL(url);
        current.delete(file);
      }
    }
  }, [queuedFiles]);
  useEffect(() => {
    const current = urls.current;
    return () => {
      for (const url of current.values()) URL.revokeObjectURL(url);
      current.clear();
    };
  }, []);
  const resolvePhotoSrc = useCallback(
    (src: string) => {
      const file = queuedFiles.find(
        (entry) => "draft:" + entry.id === src,
      )?.file;
      if (!file) return;
      if (!urls.current.has(file))
        urls.current.set(file, URL.createObjectURL(file));
      return urls.current.get(file);
    },
    [queuedFiles],
  );
  const coverSrc = coverUploadId
    ? resolvePhotoSrc("draft:" + coverUploadId)
    : coverUploadId === undefined && detail?.cover
      ? new URL(detail.cover, NEXT_PUBLIC_API_SERVICE_URL).href
      : undefined;
  const cover = coverSrc ? (
    <img
      src={coverSrc}
      alt={text.cover}
      className="block h-auto w-full rounded-2xl"
    />
  ) : undefined;
  const attempt = useRef<ISubmission | undefined>(undefined);
  const submitting = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const savedFiles = detail?.privateFiles ?? emptyFiles;
  // Keep the empty picker available for a replacement until the user saves.
  const sections = useMemo(
    () =>
      widgets.map((widget): ISectionDraft => {
        if (
          widget.removed ||
          widget.material?.kind !== "media" ||
          widget.material.items[0]?.fileStorageModuleFileId
        )
          return widget;
        const textOnly = { ...widget, material: null };
        return hasSectionContent({ ...textOnly, placementId: undefined })
          ? textOnly
          : { ...textOnly, removed: true };
      }),
    [widgets],
  );
  const active = useMemo(
    () =>
      sections.filter((widget) => !widget.removed && hasSectionContent(widget)),
    [sections],
  );
  const preparedWidgets = active;
  const files = useMemo(() => {
    const ids = new Set(
      preparedWidgets.flatMap(({ material }) =>
        material ? [...publicationMaterialFileIds(material)] : [],
      ),
    );
    return queuedFiles.filter(({ id }) => ids.has(id));
  }, [queuedFiles, preparedWidgets]);
  const attachments = useMemo(
    () =>
      savedFiles.filter(({ purpose }) => !purpose || purpose === "attachment"),
    [savedFiles],
  );
  const hasPendingProtectedContent = preparedWidgets.some(
    (widget) => widget.protected,
  );
  const hasPrivateAttachments = attachments.length > 0;
  const publicAccessBlocked =
    hasPrivateAttachments || hasPendingProtectedContent;
  useEffect(() => {
    if (!queuedFiles.length) return;
    const used = new Set(
      widgets.flatMap(({ material }) =>
        material ? [...publicationMaterialFileIds(material)] : [],
      ),
    );
    if (coverUploadId) used.add(coverUploadId);
    if (queuedFiles.some(({ id }) => !used.has(id)))
      setFiles((current) => current.filter(({ id }) => used.has(id)));
  }, [widgets, queuedFiles, coverUploadId]);
  const router = useRouter();
  const needsProduct = access === "paid";
  const productQuery =
    subjectApi.socialModuleProfileFindByIdBlogModuleArticleAccessProductFind({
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
      [field]: { ...current[field], [headingLocale]: value },
    }));
  }

  const changeBlockLocale = useCallback(
    (sectionId: string, value: TPublicationLocale) => {
      setBlockLocales((current) => ({ ...current, [sectionId]: value }));
    },
    [],
  );

  const changeWidget = useCallback(
    (
      sectionId: string,
      blockLocale: TPublicationLocale,
      field: "description" | "title",
      value: string,
    ) => {
      setSaved(false);
      setWidgets((current) =>
        current.map((entry) =>
          entry.draftId === sectionId
            ? {
                ...entry,
                focusOnMount: false,
                [field]: { ...entry[field], [blockLocale]: value },
              }
            : entry,
        ),
      );
    },
    [],
  );

  const changeMaterial = useCallback(
    (sectionId: string, value: IPublicationMaterial) => {
      setSaved(false);
      setWidgets((current) =>
        current.map((entry) =>
          entry.draftId === sectionId
            ? {
                ...entry,
                material: value,
                ...(entry.fileKind === "photo" &&
                  entry.caption && { caption: {} }),
              }
            : entry,
        ),
      );
    },
    [],
  );

  const toggleRemoval = useCallback((sectionId: string) => {
    setSaved(false);
    setError(undefined);
    setWidgets((current) =>
      current.flatMap((entry): ISectionDraft[] => {
        if (entry.draftId !== sectionId) return [entry];
        if (!hasSectionContent(entry)) return [];
        const { removed, ...section } = entry;
        return [removed ? section : { ...section, removed: true }];
      }),
    );
  }, []);

  const addWidget = useCallback(
    (kind: TSectionKind, after?: string, selected: ISelectedFile[] = []) => {
      setSaved(false);
      if (selected.length) selectFiles(selected);
      setWidgets((current) => {
        const index = after
          ? current.findIndex((entry) => entry.draftId === after)
          : current.length - 1;
        const anchor = current[index];
        // The untouched starter line is only a placeholder. Never replace a
        // saved section or a draft that contains text in the other language.
        const reuse =
          anchor &&
          !anchor.removed &&
          !hasSectionContent(anchor) &&
          (kind !== "text" || Boolean(after));
        const position = reuse
          ? anchor.orderIndex
          : nextPosition(new Set(current.map((entry) => entry.orderIndex)));
        const next = current.slice();
        next.splice(reuse ? index : index + 1, reuse ? 1 : 0, {
          ...newSection(position, kind, selected),
          focusOnMount: kind === "text",
          protected: Boolean(anchor?.protected),
        });
        return next;
      });
    },
    [selectFiles],
  );

  const moveWidget = useCallback((sectionId: string, direction: -1 | 1) => {
    setSaved(false);
    setWidgets((current) => {
      const active = current.filter((entry) => !entry.removed);
      const index = active.findIndex((entry) => entry.draftId === sectionId);
      const adjacent = active[index + direction];
      if (index < 0 || !adjacent) return current;
      const next = current.slice();
      const from = current.indexOf(active[index]);
      const to = current.indexOf(adjacent);
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  }, []);

  const report = useCallback((message: string) => {
    setPreview(null);
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }, []);

  const toggleAccess = useCallback(
    (sectionId: string) => {
      const block = widgets.find(({ draftId }) => draftId === sectionId);
      if (!block || locked) return;
      setError(undefined);
      setSaved(false);
      const protect = !block.protected;
      setWidgets((rows) =>
        rows.map((row) =>
          row.draftId === sectionId
            ? {
                ...row,
                protected: protect,
              }
            : row,
        ),
      );
      if (protect && access === "public") setAccess("private");
      if (
        !protect &&
        !attachments.length &&
        !widgets.some(
          (entry) =>
            entry.draftId !== sectionId &&
            entry.protected &&
            !entry.removed &&
            hasSectionContent(entry),
        )
      )
        setAccess("public");
    },
    [access, attachments.length, locked, widgets],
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
    if (
      !section &&
      field === "description" &&
      issue.params?.reason === "too-many-files"
    ) {
      report(
        text.mediaCount.replace(
          "{count}",
          String(publicationInlineImageLimits.maxCount),
        ),
      );
      return;
    }
    const fieldLanguage = issue.path[1];
    if (fieldLanguage !== "ru" && fieldLanguage !== "en") {
      report(section ? text.protectedFieldsInvalid : text.articleFieldsInvalid);
      return;
    }
    if (section) {
      changeBlockLocale(sections[section - 1].draftId, fieldLanguage);
    } else if (field === "title" || field === "subtitle") {
      setHeadingLocale(fieldLanguage);
    }
    const fieldNames: Record<string, string> = {
      title: section ? text.blockTitle : text.title,
      subtitle: text.summary,
      description: section ? text.blockText : text.publicBody,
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
    if (hidden && !fields.title.en?.trim() && !fields.title.ru?.trim()) {
      report(text.draftTitleRequired);
      return;
    }
    if (access === "public" && publicAccessBlocked) {
      report(
        hasPrivateAttachments ? text.existingProtected : text.pendingProtected,
      );
      return;
    }
    if (needsProduct && !hasPendingProtectedContent && !attachments.length) {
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
    const removedPlacementIds = sections.flatMap((widget) =>
      widget.removed && widget.placementId ? [widget.placementId] : [],
    );
    const requestedSlug = slug.trim().toLowerCase();
    if (detail && !requestedSlug) {
      report(text.slugInvalid);
      return;
    }
    if (
      requestedSlug &&
      !publicationSlugSchema.safeParse({ slug: requestedSlug }).success
    ) {
      report(text.slugInvalid);
      return;
    }
    const decoded = articleFieldsSchema.safeParse(fields);
    if (!decoded.success) {
      reportContentError(decoded.error.issues[0]);
      return;
    }
    if (!hidden) {
      try {
        parseArticleContent({ ...decoded.data });
      } catch {
        report(text.articleFieldsInvalid);
        return;
      }
    }
    const inlineImages: IPublicationInlineImageInput[] = [];
    if (coverUploadId) {
      const cover = queuedFiles.find((entry) => entry.id === coverUploadId);
      if (!cover) {
        report(text.mediaMissing);
        return;
      }
      inlineImages.push({ id: cover.id, file: cover.file, kind: "image" });
    }
    const { maxTotalBytes, maxMediaBytes } = publicationInlineImageLimits;
    if (!publicationUploadWithinLimits(inlineImages)) {
      report(
        text.mediaLimit
          .replace("{photos}", String(maxTotalBytes / 1024 / 1024))
          .replace("{size}", String(maxMediaBytes / 1024 / 1024)),
      );
      return;
    }
    const modified: ISubmission["widgets"] = [];
    const legacy: ILegacyUpload[] = [];
    {
      const availableFiles = new Set([
        ...savedFiles.map(({ id }) => id),
        ...files.map(({ id }) => id),
      ]);
      for (const widget of preparedWidgets) {
        const section = sections.indexOf(widget) + 1;
        const savedWidget = detail?.widgets.find(
          (entry) => entry.placementId === widget.placementId,
        );
        const materialUnchanged =
          savedWidget &&
          samePublicationMaterial(savedWidget.material, widget.material);
        let material = widget.material;
        if (material && !widget.placementId) {
          for (const path of publicationMaterialFileIds(material)) {
            if (
              !publicPublicationImageId(path) &&
              !publicPublicationVideoId(path) &&
              !publicPublicationDownloadId(path)
            )
              continue;
            const id = crypto.randomUUID();
            legacy.push({
              path,
              id,
              name: widget.downloadName ?? path.split("/").pop() ?? "file",
              purpose: widget.fileKind === "file" ? "download" : "material",
            });
            availableFiles.add(id);
            material = replaceMaterialFile(material, path, id);
          }
        }
        const parsed = publicationWidgetSchema.safeParse({
          visibility: widget.protected ? "private" : "public",
          orderIndex: widget.orderIndex,
          title: widget.title,
          ...(widget.fileKind === "photo" &&
            widget.material && { caption: widget.caption }),
          description: widget.description,
          material: materialUnchanged
            ? undefined
            : publicationMaterialInput(material),
        });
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
          savedWidget.visibility === parsed.data.visibility &&
          materialUnchanged &&
          (["en", "ru"] as const).every(
            (language) =>
              (savedWidget.caption?.[language] ?? "") ===
                (parsed.data.caption?.[language] ?? "") &&
              (savedWidget.title[language] ?? "") ===
                (parsed.data.title[language] ?? "") &&
              (savedWidget.description[language] ?? "") ===
                (parsed.data.description[language] ?? ""),
          )
        )
          continue;
        if (
          !widget.material &&
          !parsed.data.description.en &&
          !parsed.data.description.ru
        ) {
          report(
            `${text.protectedSection} ${section}. ${text.protectedFieldsInvalid}`,
          );
          return;
        }
        modified.push({
          draftId: widget.draftId,
          placementId: widget.placementId,
          data: parsed.data,
        });
      }
    }
    const requestedProducts = access === "paid" ? productIds : [];
    return {
      requestId: crypto.randomUUID(),
      publishAfterSave: !hidden && (!detail || detail.variant === "hidden"),
      slug:
        requestedSlug && requestedSlug !== detail?.slug
          ? requestedSlug
          : undefined,
      coverUploadId,
      seo:
        JSON.stringify(detail?.seo ?? {}) !== JSON.stringify(seo)
          ? seo
          : undefined,
      productIds:
        JSON.stringify([...(detail?.productIds ?? [])].sort()) !==
        JSON.stringify([...requestedProducts].sort())
          ? requestedProducts
          : undefined,
      removedPlacementIds,
      metadata: decoded.data,
      inlineImages,
      detail,
      widgets: modified,
      orderedDraftIds: preparedWidgets.map((widget) => widget.draftId),
      placementIds: new Map<string, string>(
        preparedWidgets.flatMap((widget) =>
          widget.placementId ? [[widget.draftId, widget.placementId]] : [],
        ),
      ),
      files: [...files],
      legacy,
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
      const accept = (saved: IPublicationDetail) => {
        submission.detail = saved;
        setDetail(saved);
      };
      // Resolve old public media before changing any article fields.
      for (const entry of submission.legacy.slice()) {
        const blob = await fileStorageModuleFileApi.download({
          src: new URL(entry.path, NEXT_PUBLIC_API_SERVICE_URL).href,
        });
        submission.files.push({
          id: entry.id,
          file: new File([blob], entry.name, { type: blob.type }),
          purpose: entry.purpose,
        });
        submission.legacy.shift();
      }
      if (!submission.detail && submission.metadata) {
        accept(
          await subjectApi.createArticle({
            ...scope,
            data: { ...submission.metadata, requestId: submission.requestId },
          }),
        );
        submission.metadata = undefined;
      }
      if (!submission.detail) return;
      const articleId = submission.detail.id;
      const target = { ...scope, articleId };
      const patch: IArticleUpdateInput = {};
      if (submission.metadata) {
        for (const key of ["title", "subtitle", "description"] as const) {
          const value = submission.metadata[key] ?? {};
          if (
            locales.some(
              (locale) =>
                (submission.detail?.[key][locale] ?? "") !==
                (value[locale] ?? ""),
            )
          )
            patch[key] = value;
        }
      }
      if (submission.slug) patch.slug = submission.slug;
      if (submission.seo) patch.seo = submission.seo;
      if (hidden && submission.detail.variant !== "hidden")
        patch.status = "draft";
      if (!submission.publishAfterSave && Object.keys(patch).length) {
        accept(await subjectApi.updateArticle({ ...target, data: patch }));
      }
      if (!submission.publishAfterSave) {
        submission.metadata = undefined;
        submission.slug = undefined;
        submission.seo = undefined;
      }
      if (submission.coverUploadId !== undefined) {
        accept(
          await subjectApi.updateArticleCover({
            ...target,
            data: { coverUploadId: submission.coverUploadId },
            inlineImages: submission.inlineImages,
          }),
        );
        submission.coverUploadId = undefined;
      }
      if (submission.productIds) {
        accept(
          await subjectApi.updateArticleAccessProducts({
            ...target,
            data: { productIds: submission.productIds },
          }),
        );
        submission.productIds = undefined;
      }
      for (const placementId of submission.removedPlacementIds.slice()) {
        accept(
          await subjectApi.deleteArticleWidget({ ...target, placementId }),
        );
        submission.removedPlacementIds.shift();
        setWidgets((rows) =>
          rows.filter((row) => row.placementId !== placementId),
        );
      }
      const filePositions = new Set(
        submission.detail.privateFiles.map(({ orderIndex }) => orderIndex),
      );
      for (const { id, file, purpose } of submission.files.slice()) {
        const orderIndex = nextPosition(filePositions);
        const updated = await subjectApi.uploadArticleFile({
          ...scope,
          articleId,
          data: { file, orderIndex, purpose: purpose ?? "material" },
        });
        const uploaded = updated.privateFiles.find(
          (entry) => entry.orderIndex === orderIndex,
        );
        if (!uploaded)
          throw new Error("Missing file in publication upload response");
        submission.widgets = submission.widgets.map((entry) => ({
          ...entry,
          data: {
            ...entry.data,
            material: replaceMaterialFile(entry.data.material, id, uploaded.id),
          },
        }));
        setWidgets((current) =>
          current.map((entry) => ({
            ...entry,
            material: replaceMaterialFile(entry.material, id, uploaded.id),
          })),
        );
        submission.files.shift();
        accept(updated);
        setFiles((current) => current.filter((entry) => entry.id !== id));
      }
      for (const { draftId, placementId, data } of submission.widgets.slice()) {
        const { visibility, orderIndex, ...content } = data;
        const previous = submission.detail.widgets.find(
          (row) => row.placementId === placementId,
        );
        if (
          placementId &&
          previous?.visibility !== visibility &&
          visibility === "private"
        )
          accept(
            await subjectApi.updateArticleWidgetVisibility({
              ...target,
              placementId,
              data: { visibility },
            }),
          );
        if (!placementId) {
          accept(await subjectApi.createArticleWidget({ ...target, data }));
        } else {
          if (
            !previous ||
            content.material !== undefined ||
            locales.some(
              (locale) =>
                (previous.title[locale] ?? "") !==
                  (content.title[locale] ?? "") ||
                (previous.description[locale] ?? "") !==
                  (content.description[locale] ?? "") ||
                (previous.caption?.[locale] ?? "") !==
                  (content.caption?.[locale] ?? ""),
            )
          )
            accept(
              await subjectApi.updateArticleWidget({
                ...target,
                placementId,
                data: content,
              }),
            );
          if (previous?.visibility !== visibility && visibility === "public")
            accept(
              await subjectApi.updateArticleWidgetVisibility({
                ...target,
                placementId,
                data: { visibility },
              }),
            );
        }
        const updated = submission.detail;
        const placement = updated.widgets.find((entry) =>
          placementId
            ? entry.placementId === placementId
            : entry.orderIndex === orderIndex,
        );
        if (!placement)
          throw new Error("Missing section in publication save response");
        submission.widgets.shift();
        submission.placementIds.set(draftId, placement.placementId);
        setWidgets((current) =>
          current.map((entry) =>
            entry.draftId === draftId
              ? savedSection(placement, updated.privateFiles, draftId)
              : entry,
          ),
        );
      }
      const desired = submission.orderedDraftIds.map((id) =>
        submission.placementIds.get(id),
      );
      const orderedPlacementIds = desired.filter((id): id is string =>
        Boolean(id),
      );
      const current = submission.detail.widgets;
      if (
        orderedPlacementIds.length !== desired.length ||
        current.length !== desired.length
      )
        throw new Error(
          "Publication sections changed. Reload the article before saving.",
        );
      if (
        current.some(
          (row, index) =>
            row.placementId !== desired[index] || row.orderIndex !== index,
        )
      )
        accept(
          await subjectApi.reorderArticleWidgets({
            ...target,
            data: { orderedPlacementIds },
          }),
        );
      if (submission.publishAfterSave)
        accept(
          await subjectApi.updateArticle({
            ...target,
            data: { ...patch, status: "published" },
          }),
        );
      attempt.current = undefined;
      setFields(initialFields(submission.detail));
      setHidden(submission.detail.variant === "hidden");
      setSlug(submission.detail.slug);
      setSeo(submission.detail.seo ?? {});
      setCoverUploadId(undefined);
      const savedBlocks = editorBlocks(submission.detail);
      const savedLocales: Partial<Record<string, TPublicationLocale>> = {};
      for (const block of savedBlocks) {
        const previous = active.find(
          (entry) =>
            submission.placementIds.get(entry.draftId) === block.placementId,
        );
        const selected = previous && blockLocales[previous.draftId];
        if (selected) savedLocales[block.draftId] = selected;
      }
      setBlockLocales(savedLocales);
      setWidgets(savedBlocks);
      setFiles([]);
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
        status === 409 &&
          submission.slug &&
          cause instanceof Error &&
          /slug|Entity already exists/i.test(cause.message)
          ? text.slugInUse
          : status === 413
            ? text.fileTooLarge
            : !submission.metadata ||
                (submission.publishAfterSave &&
                  submission.detail?.variant === "hidden")
              ? submission.detail?.variant === "hidden"
                ? text.partialDraftError
                : text.partialError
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
    <form
      data-slot="content-with-sidebar"
      className="grid min-w-0 grid-cols-1 items-start pb-20 max-lg:gap-8 lg:col-span-full lg:row-span-full lg:grid-cols-subgrid lg:grid-rows-subgrid"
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
      <Toolbar
        language={language}
        articleHref={
          detail && detail.variant !== "hidden"
            ? `/${publishedLocale}/blog/articles/${encodeURIComponent(detail.slug)}`
            : undefined
        }
        saved={saved}
        settings={
          <ArticleSettings
            language={language}
            locale={locale}
            slug={slug}
            locked={locked}
            onSlugChange={(value) => {
              setSaved(false);
              setSlug(value);
            }}
          />
        }
        deleteAction={
          detail && (
            <DeleteArticle
              language={language}
              title={localizedTitle(detail.title, locale) || detail.slug}
              articleId={detail.id}
              subjectId={subjectId}
              socialModuleProfileId={profile.id}
              disabled={locked}
              onDeleted={() => router.replace(publicationHref(page))}
            />
          )
        }
        seoSettings={
          <ArticleSeo
            language={language}
            locale={locale}
            slug={slug}
            title={fields.title}
            subtitle={fields.subtitle}
            seo={seo}
            coverSrc={coverSrc}
            locked={locked}
            onSeoChange={(value) => {
              setSaved(false);
              setSeo(value);
            }}
            onCoverChange={(file) => {
              setSaved(false);
              const id = file ? crypto.randomUUID() : null;
              setCoverUploadId(id);
              setFiles((current) => [
                ...current.filter((entry) => entry.id !== coverUploadId),
                ...(file && id ? [{ file, id }] : []),
              ]);
            }}
          />
        }
        access={access}
        hasPrivateAttachments={hasPrivateAttachments}
        publicAccessBlocked={publicAccessBlocked}
        productIds={productIds}
        productQuery={productQuery}
        hidden={hidden}
        onHiddenChange={(value) => {
          setSaved(false);
          setHidden(value);
        }}
        locked={locked}
        pending={pending}
        preview={preview?.audience ?? null}
        onAccessChange={(value) => {
          setSaved(false);
          setAccess(value);
        }}
        onToggleProduct={toggleProduct}
        onPreviewChange={(audience) =>
          setPreview(audience ? { audience, locale } : null)
        }
      />

      <div className="mx-auto w-full min-w-0 max-w-[54rem] lg:col-start-1 lg:row-start-2 lg:mx-0">
        <div className="mb-3">
          <LanguageSwitch
            language={language}
            label={preview ? text.previewLanguage : text.headingLanguage}
            locale={locale}
            onChange={(value) =>
              preview
                ? setPreview({ ...preview, locale: value })
                : setHeadingLocale(value)
            }
            disabled={locked}
          />
        </div>
        {preview ? (
          <PublicationPreview
            author={localizedTitle(profile.title, language)}
            audience={preview.audience}
            locale={locale}
            fields={fields}
            cover={cover}
            resolvePhotoSrc={resolvePhotoSrc}
            widgets={preparedWidgets}
            saved={savedFiles}
            selected={queuedFiles.filter((entry) => entry.id !== coverUploadId)}
            access={access}
          />
        ) : (
          <>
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
            <fieldset disabled={locked} className="min-w-0 disabled:opacity-70">
              <section aria-label={text.publicSection} className="space-y-5">
                <ContentFields
                  content={fields}
                  locale={headingLocale}
                  language={language}
                  locked={locked}
                  onChange={changeField}
                />
              </section>
              {cover && <div className="mt-8">{cover}</div>}
              <div className="mt-8 min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-8">
                <BlockFields
                  language={language}
                  defaultLocale={defaultLocale}
                  blockLocales={blockLocales}
                  onLocaleChange={changeBlockLocale}
                  locked={locked}
                  widgets={widgets}
                  saved={savedFiles}
                  selected={queuedFiles}
                  onSelectFiles={selectFiles}
                  onChange={changeWidget}
                  onMaterialChange={changeMaterial}
                  onAdd={addWidget}
                  onMove={moveWidget}
                  onToggleRemoval={toggleRemoval}
                  onToggleAccess={toggleAccess}
                  paid={needsProduct}
                />
                {attachments.map((file) => (
                  <DraftFile
                    key={file.id}
                    id={file.id}
                    saved={attachments}
                    selected={emptySelectedFiles}
                    language={language}
                    downloadOnly
                  />
                ))}
              </div>
            </fieldset>
          </>
        )}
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
