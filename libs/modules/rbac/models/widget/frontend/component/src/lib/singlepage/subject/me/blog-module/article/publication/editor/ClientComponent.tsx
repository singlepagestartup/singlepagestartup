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
  type IPublicationWidget,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
import { Tabs, TabsContent } from "@sps/shared-ui-shadcn";
import {
  publicationMaterialFileIds,
  publicationMaterialInput,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { getRichTextEditorValue } from "@sps/shared-frontend-client-utils/rich-text";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import Link from "next/link";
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
  BlockFields,
  type IArticleFields,
  type ISectionDraft,
  type TPublicationLocale,
  type TSectionKind,
} from "./Fields";
import { replaceMaterialFile, fileBlockKind } from "./MaterialEditor";
import { Toolbar, type TArticleAccess } from "./Toolbar";
import { PublicationPreview } from "./PublicationPreview";
import { variant, type IComponentProps } from "./interface";

interface ISubmission {
  inlineImages: IPublicationInlineImageInput[];
  requestId: string;
  metadata?: IPublicationUpdateInput;
  detail: IPublicationDetail | null;
  widgets: { draftId: string; data: IPublicationWidgetInput }[];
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

function hasSectionContent(widget: IPublicationWidgetInput) {
  return (
    Boolean(widget.placementId) ||
    Boolean(widget.material) ||
    [...Object.values(widget.title), ...Object.values(widget.description)].some(
      (value) => value.trim(),
    )
  );
}

interface IBodyNode {
  type: string;
  content?: unknown[];
  attrs?: {
    src?: string;
    name?: string;
    alt?: string;
    photos?: string[];
    id?: string;
    orderIndex?: number;
  };
}

function documentNodes(value?: string): IBodyNode[] {
  return value ? (JSON.parse(getRichTextEditorValue(value)).content ?? []) : [];
}

// A translation owns its public blocks. A protected placement is shared by the translations.
function editorBlocks(article: IPublicationDetail | null): ISectionDraft[] {
  if (!article) return [newSection(0)];
  const saved = article.privateWidgets.map((widget) =>
    savedSection(widget, article.privateFiles),
  );
  const pending = new Map(saved.map((entry) => [entry.orderIndex, entry]));
  const positions = new Set(pending.keys());
  const blocks: ISectionDraft[] = [];
  for (const locale of locales) {
    let last = -1;
    for (const node of documentNodes(article.description[locale])) {
      const { type, attrs } = node;
      if (type === "protectedBlock") {
        const index = attrs?.orderIndex;
        const widget = saved.find((block) => block.orderIndex === index);
        if (!widget) continue;
        if (!pending.delete(widget.orderIndex)) {
          last = blocks.indexOf(widget);
          continue;
        }
        blocks.push(widget);
        last = blocks.length - 1;
        continue;
      }
      const block = newSection(nextPosition(positions));
      block.publicLocale = locale;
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
        block.alt = attrs.alt;
        block.downloadName = attrs.name;
      } else {
        block.description[locale] = JSON.stringify({
          type: "doc",
          content: [node],
        });
      }
      blocks.splice(++last, 0, block);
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
    const content: IBodyNode[] = [];
    for (const block of blocks) {
      if (block.protected) {
        // Never serialize the protected text, file names or IDs into the public body.
        if (title[locale]?.trim())
          content.push({
            type: "protectedBlock",
            attrs: { orderIndex: block.orderIndex },
          });
        continue;
      }
      if (block.publicLocale && block.publicLocale !== locale) continue;
      if (!block.material) {
        const nodes = documentNodes(block.description[locale]);
        // Pressing Enter before the slash menu leaves an empty insertion line.
        while (
          nodes.length > 1 &&
          nodes.at(-1)?.type === "paragraph" &&
          !nodes.at(-1)?.content?.length
        )
          nodes.pop();
        content.push(...nodes);
        continue;
      }
      if (block.material.kind === "slider") {
        content.push({
          type: "slider",
          attrs: {
            id: block.sliderId,
            photos: block.material.items.map((item) =>
              source(item.fileStorageModuleFileId),
            ),
          },
        });
        continue;
      }
      const id = block.material.items[0]?.fileStorageModuleFileId;
      if (!id) continue;
      const src = source(id);
      if (block.fileKind === "file") {
        const name =
          selected.find((entry) => entry.id === id)?.file.name ??
          block.downloadName;
        content.push({ type: "download", attrs: { src, name } });
      } else if (block.fileKind === "video")
        content.push({ type: "video", attrs: { src } });
      else
        content.push({ type: "image", attrs: { src, alt: block.alt ?? "" } });
    }
    if (content.length)
      description[locale] = JSON.stringify({ type: "doc", content });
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
    const content = documentNodes(description[locale]);
    for (const node of content) {
      if (
        node.type !== "protectedBlock" ||
        node.attrs?.orderIndex === undefined
      )
        continue;
      node.attrs.orderIndex =
        next.get(node.attrs.orderIndex) ?? node.attrs.orderIndex;
    }
    description[locale] = JSON.stringify({ type: "doc", content });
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
  const [fields, setFields] = useState(() => initialFields(initial));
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
    if (queuedFiles.some(({ id }) => !used.has(id)))
      setFiles((current) => current.filter(({ id }) => used.has(id)));
  }, [widgets, queuedFiles]);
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
    (sectionId: string, field: "description" | "title", value: string) => {
      setSaved(false);
      setWidgets((current) =>
        current.map((entry) =>
          entry.draftId === sectionId
            ? {
                ...entry,
                focusOnMount: false,
                [field]: { ...entry[field], [locale]: value },
              }
            : entry,
        ),
      );
    },
    [locale],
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
          publicLocale: kind === "text" ? undefined : locale,
        });
        return next;
      });
    },
    [selectFiles, locale],
  );

  const moveWidget = useCallback(
    (sectionId: string, direction: -1 | 1) => {
      setSaved(false);
      setWidgets((current) => {
        const active = current.filter(
          (entry) =>
            !entry.removed &&
            (entry.protected ||
              !entry.publicLocale ||
              entry.publicLocale === locale),
        );
        const index = active.findIndex((entry) => entry.draftId === sectionId);
        const adjacent = active[index + direction];
        if (index < 0 || !adjacent) return current;
        const next = current.slice();
        const from = current.indexOf(active[index]);
        const to = current.indexOf(adjacent);
        [next[from], next[to]] = [next[to], next[from]];
        return next;
      });
    },
    [locale],
  );

  const report = useCallback((message: string) => {
    setPreview(false);
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }, []);

  const changePhotoDescription = useCallback((id: string, alt: string) => {
    setWidgets((rows) =>
      rows.map((entry) => (entry.draftId === id ? { ...entry, alt } : entry)),
    );
    setSaved(false);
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
                  publicLocale: material ? locale : row.publicLocale,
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
      locale,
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
    setLocale(fieldLanguage);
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
    const metadata = {
      ...(removedPlacementIds.length ? { removedPlacementIds } : {}),
      ...fields,
      description: body,
      visibility: access === "public" ? "public" : "private",
      productIds: access === "paid" ? productIds : [],
    };
    const decoded = publicationUpdateSchema.safeParse(metadata);
    if (!decoded.success) {
      reportContentError(decoded.error.issues[0]);
      return;
    }
    // Keep removed files for undo. Upload only blocks still used in either translation.
    const sources = publicationInlineMediaSources(decoded.data.description);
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
          placementId: widget.placementId,
          orderIndex: widget.orderIndex,
          title: widget.title,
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
        modified.push({ draftId: widget.draftId, data: parsed.data });
      }
    }
    return {
      requestId: crypto.randomUUID(),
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
      for (const { draftId, data: widget } of submission.widgets.slice()) {
        const updated = await subjectApi.savePublicationWidget({
          ...scope,
          articleId,
          data: widget,
        });
        const placement = updated.privateWidgets.find(
          ({ placementId, orderIndex }) =>
            widget.placementId
              ? placementId === widget.placementId
              : orderIndex === widget.orderIndex,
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
      if (!submission.finalRequest && submission.orderedDraftIds.length) {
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
        if (reorder) {
          let position = 0;
          const article = submission.detail;
          if (!article) return;
          submission.finalRequest = {
            title: article.title,
            subtitle: article.subtitle,
            description: orderedBody(article, desired),
            visibility: article.visibility,
            orderedPlacementIds: current.map((id) =>
              ordered.has(id) ? desired[position++] : id,
            ),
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
      setWidgets(editorBlocks(submission.detail));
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
        <Toolbar
          language={language}
          profile={profile}
          workspaceHref={publicationHref(page)}
          access={access}
          hasPrivateAttachments={hasPrivateAttachments}
          publicAccessBlocked={publicAccessBlocked}
          productIds={productIds}
          productQuery={productQuery}
          hasDetail={Boolean(detail)}
          locked={locked || Boolean(changingId)}
          pending={pending || Boolean(changingId)}
          preview={preview}
          onAccessChange={(value) => {
            setSaved(false);
            setAccess(value);
          }}
          onToggleProduct={toggleProduct}
          onTogglePreview={() => setPreview(!preview)}
        />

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
              fields={{ ...fields, description: body }}
              resolvePhotoSrc={resolvePhotoSrc}
              widgets={preparedWidgets}
              saved={savedFiles}
              selected={queuedFiles}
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
                        onChange={changeField}
                      />
                    )}
                  </TabsContent>
                ))}
              </section>
              <div className="mt-5">
                <BlockFields
                  language={language}
                  locale={locale}
                  locked={locked || Boolean(changingId)}
                  widgets={widgets.filter(
                    (entry) =>
                      entry.protected ||
                      !entry.publicLocale ||
                      entry.publicLocale === locale,
                  )}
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
                  onPhotoDescription={changePhotoDescription}
                />
                {attachments.map((file) => (
                  <DraftFile
                    key={file.id}
                    id={file.id}
                    saved={attachments}
                    selected={emptySelectedFiles}
                    language={locale}
                    downloadOnly
                  />
                ))}
              </div>
            </fieldset>
            {detail && (
              <Link
                className="mt-8 inline-flex text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                href={`/${encodeURIComponent(language)}/blog/articles/${encodeURIComponent(detail.slug)}`}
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
