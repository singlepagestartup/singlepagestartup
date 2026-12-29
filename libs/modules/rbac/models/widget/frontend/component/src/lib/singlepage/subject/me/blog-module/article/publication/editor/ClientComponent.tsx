"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationDivider,
  publicationHref,
  publicationInlineImageLimits,
  publicationInlineMediaSources,
  publicationUploadWithinLimits,
  samePublicationMaterial,
  publicationProductLimit,
  publicationUpdateSchema,
  publicationWidgetSchema,
  type IPublicationDetail,
  type IPublicationFile,
  type IPublicationInlineImageInput,
  type IPublicationUpdateInput,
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
import {
  type IRichTextNode,
  readEditorDocument,
  readPublicationBlocks,
  serializePublicationBlocks,
} from "@sps/shared-frontend-client-utils/rich-text";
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

interface ISubmission {
  inlineImages: IPublicationInlineImageInput[];
  requestId: string;
  metadata?: IPublicationUpdateInput;
  publishAfterSave?: boolean;
  detail: IPublicationDetail | null;
  widgets: {
    draftId: string;
    placementId?: string;
    data: IPublicationWidgetInput;
  }[];
  orderedDraftIds: string[];
  placementIds: Map<string, string>;
  finalRequest?: IPublicationUpdateInput;
  files: ISelectedFile[];
}

const locales = ["ru", "en"] as const;
const emptySelectedFiles: ISelectedFile[] = [];
const emptyFiles: IPublicationFile[] = [];

function initialFields(article: IPublicationDetail | null): IArticleFields {
  return {
    title: article?.title ?? {},
    subtitle: article?.subtitle ?? {},
    description: article?.description ?? {},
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
    protected: true,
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
  const saved = article.privateWidgets.map((widget) =>
    savedSection(widget, article.privateFiles),
  );
  const pending = new Map(saved.map((entry) => [entry.orderIndex, entry]));
  const positions = new Set(pending.keys());
  const blocks: ISectionDraft[] = [];
  const keys: string[] = [];
  for (const locale of locales) {
    let cursor = 0;
    for (const content of readPublicationBlocks(article.description[locale])) {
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

function articleBody(
  blocks: ISectionDraft[],
  title: IArticleFields["title"],
  selected: ISelectedFile[],
) {
  const description: IArticleFields["description"] = {};
  const source = (id?: string) =>
    id?.startsWith("/public/") ? id : "draft:" + id;
  for (const locale of locales) {
    if (
      !title[locale]?.trim() &&
      !blocks.some(
        (block) =>
          !block.protected &&
          ((block.description[locale] &&
            block.description[locale] !== publicationDivider) ||
            block.caption?.[locale]?.trim()),
      )
    )
      continue;
    const groups: IRichTextNode[][] = [];
    for (const block of blocks) {
      if (block.protected) {
        // Never serialize the protected text, file names or IDs into the public body.
        if (title[locale]?.trim())
          groups.push([
            {
              type: "protectedBlock",
              attrs: { orderIndex: block.orderIndex },
            },
          ]);
        continue;
      }
      if (!block.material) {
        const nodes = readEditorDocument(block.description[locale]).content;
        groups.push(nodes ?? []);
        continue;
      }
      if (block.material.kind === "slider") {
        groups.push([
          {
            type: "slider",
            attrs: {
              id: block.sliderId,
              photos: block.material.items.map((item) =>
                source(item.fileStorageModuleFileId),
              ),
            },
          },
        ]);
        continue;
      }
      const id = block.material.items[0]?.fileStorageModuleFileId;
      if (!id) continue;
      const src = source(id);
      if (block.fileKind === "file") {
        const name =
          selected.find((entry) => entry.id === id)?.file.name ??
          block.downloadName;
        groups.push([{ type: "download", attrs: { src, name } }]);
      } else if (block.fileKind === "video")
        groups.push([{ type: "video", attrs: { src } }]);
      else
        groups.push([
          { type: "image", attrs: { src, alt: block.caption?.[locale] ?? "" } },
        ]);
    }
    if (groups.length) description[locale] = serializePublicationBlocks(groups);
  }
  return description;
}

function orderedBody(
  article: IPublicationDetail,
  orderedPlacementIds: string[],
) {
  const next = new Map(
    article.privateWidgets.map((widget) => [
      widget.orderIndex,
      orderedPlacementIds.indexOf(widget.placementId),
    ]),
  );
  const description = { ...article.description };
  for (const locale of locales) {
    if (!description[locale]?.includes('"protectedBlock"')) continue;
    const doc = readEditorDocument(description[locale]);
    for (const node of doc.content ?? []) {
      if (
        node.type !== "protectedBlock" ||
        node.attrs?.orderIndex === undefined
      )
        continue;
      node.attrs.orderIndex =
        next.get(node.attrs.orderIndex) ?? node.attrs.orderIndex;
    }
    description[locale] = JSON.stringify(doc);
  }
  return description;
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
  const hasContinuation = access !== "public";
  const [changingId, setChangingId] = useState<string>();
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
  const preparedWidgets = useMemo(
    () => active.filter((widget) => widget.protected),
    [active],
  );
  const body = useMemo(
    () => articleBody(active, fields.title, queuedFiles),
    [active, fields.title, queuedFiles],
  );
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
  const hasPendingProtectedContent = Boolean(preparedWidgets.length);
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
      field: "description" | "title" | "caption",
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
          entry.draftId === sectionId ? { ...entry, material: value } : entry,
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
    async (sectionId: string) => {
      const block = widgets.find(({ draftId }) => draftId === sectionId);
      if (!block || changingId || locked) return;
      setError(undefined);
      setSaved(false);
      const protect = !block.protected;
      const added: ISelectedFile[] = [];
      let material = block.material;
      try {
        setChangingId(sectionId);
        // Persisted files must change storage when their audience changes.
        // Local selections stay in memory until the author publishes.
        if (material) {
          const ids = [...publicationMaterialFileIds(material)].filter(
            (id) => !queuedFiles.some((entry) => entry.id === id),
          );
          const copies = await Promise.all(
            ids.map(async (id) => {
              const stored = savedFiles.find((file) => file.id === id);
              const blob = stored
                ? await subjectApi.privateMediaDownload({
                    target: ["files", id],
                  })
                : await fileStorageModuleFileApi.download({
                    src: new URL(id, NEXT_PUBLIC_API_SERVICE_URL).href,
                  });
              const name =
                stored?.name ??
                block.downloadName ??
                id.split("/").pop() ??
                "file";
              return { id, file: new File([blob], name, { type: blob.type }) };
            }),
          );
          for (const { id, file } of copies) {
            const nextId = crypto.randomUUID();
            added.push({
              id: nextId,
              file,
              purpose: block.fileKind === "file" ? "download" : "material",
            });
            material = replaceMaterialFile(material, id, nextId);
          }
        }
        if (added.length) selectFiles(added);
        setWidgets((rows) =>
          rows.map((row) =>
            row.draftId === sectionId
              ? {
                  ...row,
                  protected: protect,
                  material,
                  sliderId: undefined,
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
      } catch {
        report(text.mediaMissing);
      } finally {
        setChangingId(undefined);
      }
    },
    [
      access,
      attachments,
      changingId,
      locked,
      queuedFiles,
      report,
      savedFiles,
      selectFiles,
      text.mediaMissing,
      widgets,
    ],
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
      (widget.removed || !widget.protected) && widget.placementId
        ? [widget.placementId]
        : [],
    );
    const requestedSlug = slug.trim().toLowerCase();
    if (detail && !requestedSlug) {
      report(text.slugInvalid);
      return;
    }
    const metadata = {
      ...(requestedSlug &&
        requestedSlug !== detail?.slug && { slug: requestedSlug }),
      ...(coverUploadId !== undefined && { coverUploadId }),
      ...(Object.keys(seo).length && { seo }),
      ...(removedPlacementIds.length ? { removedPlacementIds } : {}),
      ...fields,
      description: body,
      // A stale edit of a public article must not republish a withdrawn draft.
      hidden: hidden || detail?.variant === "hidden" ? hidden : undefined,
      visibility: access === "public" ? "public" : "private",
      productIds: access === "paid" ? productIds : [],
    };
    const decoded = publicationUpdateSchema.safeParse(metadata);
    if (!decoded.success) {
      if (decoded.error.issues[0].path[0] === "slug") {
        report(text.slugInvalid);
        return;
      }
      reportContentError(decoded.error.issues[0]);
      return;
    }
    // Keep removed files for undo. Upload only blocks still used in either translation.
    const sources = publicationInlineMediaSources(decoded.data.description);
    if (coverUploadId) sources.set("draft:" + coverUploadId, "image");
    if (sources.size > publicationInlineImageLimits.maxCount) {
      report(
        text.tooManyPhotos.replace(
          "{count}",
          String(publicationInlineImageLimits.maxCount),
        ),
      );
      return;
    }
    const inlineImages: IPublicationInlineImageInput[] = [];
    for (const [src, kind] of sources) {
      if (!src.startsWith("draft:")) continue;
      const media = queuedFiles.find(({ id }) => "draft:" + id === src);
      if (!media) {
        report(text.mediaMissing);
        return;
      }
      if (
        !media.file.size ||
        media.file.size >
          (kind === "video"
            ? publicationInlineImageLimits.maxVideoBytes
            : publicationInlineImageLimits.maxFileBytes)
      ) {
        report(text.fileTooLarge);
        return;
      }
      inlineImages.push({ id: media.id, file: media.file, kind });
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
    if (hasContinuation) {
      const availableFiles = new Set([
        ...savedFiles.map(({ id }) => id),
        ...files.map(({ id }) => id),
      ]);
      for (const widget of preparedWidgets) {
        const section = sections.indexOf(widget) + 1;
        const savedWidget = detail?.privateWidgets.find(
          (entry) => entry.placementId === widget.placementId,
        );
        const materialUnchanged =
          savedWidget &&
          samePublicationMaterial(savedWidget.material, widget.material);
        const parsed = publicationWidgetSchema.safeParse({
          orderIndex: widget.orderIndex,
          title: widget.title,
          ...(widget.fileKind === "photo" &&
            widget.material && { caption: widget.caption }),
          description: widget.description,
          material: materialUnchanged
            ? undefined
            : publicationMaterialInput(widget.material),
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
          savedWidget.orderIndex === parsed.data.orderIndex &&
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
    // Keep an existing draft private until every pending upload and block is saved.
    const publishAfterSave =
      detail?.variant === "hidden" &&
      !hidden &&
      hasContinuation &&
      (modified.length > 0 || files.length > 0 || preparedWidgets.length > 1);
    return {
      requestId: crypto.randomUUID(),
      publishAfterSave,
      metadata: publishAfterSave
        ? { ...decoded.data, hidden: true }
        : decoded.data,
      inlineImages,
      detail,
      widgets: modified,
      orderedDraftIds: preparedWidgets.map((widget) => widget.draftId),
      placementIds: new Map<string, string>(
        preparedWidgets.flatMap((widget) =>
          widget.placementId ? [[widget.draftId, widget.placementId]] : [],
        ),
      ),
      files: hasContinuation ? [...files] : [],
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || changingId) return;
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
        submission.inlineImages = [];
      }
      if (!submission.detail) return;
      const articleId = submission.detail.id;
      const filePositions = new Set(
        submission.detail.privateFiles.map(({ orderIndex }) => orderIndex),
      );
      for (const { id, file, purpose } of submission.files.slice()) {
        const orderIndex = nextPosition(filePositions);
        const updated = await subjectApi.uploadPublicationFile({
          ...scope,
          articleId,
          data: { file, orderIndex, purpose: purpose ?? "attachment" },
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
        submission.detail = updated;
        setDetail(updated);
        setFiles((current) => current.filter((entry) => entry.id !== id));
      }
      for (const { draftId, placementId, data } of submission.widgets.slice()) {
        const request = { ...scope, articleId, data };
        const updated = placementId
          ? await subjectApi.updatePublicationWidget({
              ...request,
              placementId,
            })
          : await subjectApi.createPublicationWidget(request);
        const placement = updated.privateWidgets.find((entry) =>
          placementId
            ? entry.placementId === placementId
            : entry.orderIndex === data.orderIndex,
        );
        if (!placement)
          throw new Error("Missing section in publication save response");
        submission.widgets.shift();
        submission.detail = updated;
        setDetail(updated);
        submission.placementIds.set(draftId, placement.placementId);
        setWidgets((current) =>
          current.map((entry) =>
            entry.draftId === draftId
              ? savedSection(placement, updated.privateFiles, draftId)
              : entry,
          ),
        );
      }
      if (
        !submission.finalRequest &&
        (submission.orderedDraftIds.length || submission.publishAfterSave)
      ) {
        const desired = submission.orderedDraftIds.flatMap((draftId) => {
          const placementId = submission.placementIds.get(draftId);
          return placementId ? [placementId] : [];
        });
        const current = (submission.detail?.privateWidgets ?? [])
          .slice()
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map(({ placementId }) => placementId);
        const ordered = new Set(desired);
        const existing = current.filter((id) => ordered.has(id));
        const reorder =
          desired.length === submission.orderedDraftIds.length &&
          existing.length === desired.length &&
          existing.some((id, index) => id !== desired[index]);
        if (reorder || submission.publishAfterSave) {
          let position = 0;
          const article = submission.detail;
          submission.finalRequest = {
            title: article.title,
            subtitle: article.subtitle,
            description: reorder
              ? orderedBody(article, desired)
              : article.description,
            visibility: article.visibility,
            hidden: submission.publishAfterSave
              ? false
              : article.variant === "hidden" || undefined,
            orderedPlacementIds: reorder
              ? current.map((id) =>
                  ordered.has(id) ? desired[position++] : id,
                )
              : undefined,
          };
        }
      }
      if (submission.finalRequest) {
        const updated = await subjectApi.updatePublication({
          ...scope,
          articleId,
          data: submission.finalRequest,
        });
        submission.detail = updated;
        submission.finalRequest = undefined;
        setDetail(updated);
        setWidgets((current) =>
          current.map((entry) => {
            const placement = updated.privateWidgets.find(
              ({ placementId }) => placementId === entry.placementId,
            );
            return placement
              ? savedSection(placement, updated.privateFiles, entry.draftId)
              : entry;
          }),
        );
      }
      attempt.current = undefined;
      setFields(initialFields(submission.detail));
      setHidden(submission.detail.variant === "hidden");
      setSlug(submission.detail.slug);
      setSeo(submission.detail.seo ?? {});
      setCoverUploadId(undefined);
      const savedBlocks = editorBlocks(submission.detail);
      // Public blocks receive fresh draft IDs when the saved document is read back.
      const publicBlocks = active.filter((block) => !block.protected);
      const savedLocales: Partial<Record<string, TPublicationLocale>> = {};
      let publicIndex = 0;
      for (const block of savedBlocks) {
        const previous = block.placementId
          ? active.find(
              (entry) =>
                submission.placementIds.get(entry.draftId) ===
                block.placementId,
            )
          : publicBlocks[publicIndex++];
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
          submission.metadata?.slug &&
          cause instanceof Error &&
          /slug|Entity already exists/i.test(cause.message)
          ? text.slugInUse
          : status === 413
            ? text.fileTooLarge
            : !submission.metadata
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
            locked={locked || Boolean(changingId)}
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
              disabled={locked || Boolean(changingId)}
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
            locked={locked || Boolean(changingId)}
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
        locked={locked || Boolean(changingId)}
        pending={pending || Boolean(changingId)}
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
            disabled={locked || Boolean(changingId)}
          />
        </div>
        {preview ? (
          <PublicationPreview
            author={localizedTitle(profile.title, language)}
            audience={preview.audience}
            locale={locale}
            fields={{ ...fields, description: body }}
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
                  locked={locked || Boolean(changingId)}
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
                  changingId={changingId}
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
