"use client";

import { Button } from "@sps/shared-ui-shadcn/button";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
} from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import {
  ArrowLeft,
  ChevronDown,
  LockKeyholeOpen,
  Image,
  LayoutGrid,
  LockKeyhole,
  PanelsTopLeft,
  Plus,
  RectangleHorizontal,
  Shapes,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import {
  ArticleSettings,
  ArticleSeo,
  LanguageSwitch,
  DeleteAction,
  RemoveBlock,
} from "./ArticleOptions";
import { Toolbar } from "./Toolbar";
import { publicationText } from "./labels";
import { hasBody, hasSection } from "./validation";
import { RichField } from "./RichField";
import {
  variant,
  type IComponentProps,
  type IText,
  type ISection,
  type IPublication,
} from "./interface";

const defaultProducts = [
  { id: "design-practice", label: "Практика дизайна · Подписка" },
  { id: "editing-guide", label: "Руководство по редактуре · Разовая покупка" },
  { id: "studio-pass", label: "Абонемент студии · Подписка" },
] satisfies ISearchSelectOption[];

const availableBlocks = [
  { id: "text", label: "Текст", Icon: Type },
  { id: "slider", label: "Слайды", Icon: PanelsTopLeft },
  { id: "features", label: "Карточки", Icon: LayoutGrid },
  { id: "buttons", label: "Кнопки", Icon: RectangleHorizontal },
  { id: "media", label: "Фото, видео или файл", Icon: Image },
  { id: "logotype", label: "Логотип", Icon: Shapes },
] as const;

type TKind = (typeof availableBlocks)[number]["id"];
type TLocale = "ru" | "en";
type TAccess = IPublication["access"];

const blank = { title: "", summary: "", body: "" };
const article = {
  ru: {
    title: "Дизайн-система в работе",
    summary:
      "Как меняются договорённости в команде, когда ими начинают пользоваться каждый день.",
    body: "<p>Документация оживает, когда команда перестаёт считать её финальным артефактом. Вопрос, который мы задаём на каждой встрече: что нужно знать следующему человеку, чтобы принять решение?</p><blockquote><p>Хорошее правило помогает действовать, пока автор правила занят другой работой.</p></blockquote><p>Ниже — три приёма, с которых мы начали.</p>",
  },
  en: {
    title: "A design system in use",
    summary: "What happens when a team starts using its agreements every day.",
    body: "<p>Documentation comes alive when the team stops treating it as a final artifact.</p>",
  },
};

const initialSection: ISection = {
  ...blank,
  id: "initial",
  kind: "text",
  title: "Проверка перед выпуском",
  body: "<p>Перед публикацией мы читаем материал глазами нового участника команды. Затем записываем, какие решения ещё нужно принять и кто за них отвечает.</p>",
  items: [],
};

const field =
  "block w-full min-w-0 resize-none border-0 bg-transparent rounded-md p-0 text-foreground placeholder:text-muted-foreground/75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

export function Component({
  empty,
  language = "ru",
  initial,
  author,
  photos,
  products: additional = [],
  onSave,
  saveError,
  onDelete,
  onBack,
}: IComponentProps) {
  const en = language === "en";
  const blockNames = [
    "Text",
    "Slides",
    "Cards",
    "Buttons",
    "Photo, video or file",
    "Logo",
  ];
  const blockTypes = availableBlocks.map((item, index) =>
    en ? { ...item, label: blockNames[index] } : item,
  );
  const productLabels = [
    "Design practice · Subscription",
    "Editing guide · One-time purchase",
    "Studio pass · Subscription",
  ];
  const products = [
    ...defaultProducts.map((item, index) =>
      en ? { ...item, label: productLabels[index] } : item,
    ),
    ...additional,
  ];
  const text = publicationText(language);
  const [bodyLocale, setBodyLocale] = useState<TLocale>(language);
  const [bodyLocked, setBodyLocked] = useState(initial?.bodyLocked ?? false);
  const [bodyRemoved, setBodyRemoved] = useState(false);
  const [locale, setLocale] = useState<TLocale>(language);
  const [draft, setDraft] = useState<Record<TLocale, IText>>(
    initial?.draft ?? (empty ? { ru: blank, en: blank } : article),
  );
  const [sections, setSections] = useState<ISection[]>(
    initial?.sections ?? (empty || initial ? [] : [initialSection]),
  );
  const [access, setAccess] = useState<TAccess>(
    initial?.access ?? (empty ? "public" : "paid"),
  );
  const [selected, setSelected] = useState<ISearchSelectOption[]>(
    initial?.selected?.map(
      (item) => products.find((option) => option.id === item.id) ?? item,
    ) ?? (empty || initial ? [] : products.slice(0, 2)),
  );
  const [files, setFiles] = useState<{ id: string; name: string }[]>(
    initial?.files ?? [],
  );
  const [chooser, setChooser] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [guest, setGuest] = useState(false);
  const [failedOnce, setFailedOnce] = useState(false);
  const [options, setOptions] = useState<
    Pick<IPublication, "seo" | "slug" | "coverId">
  >({ seo: initial?.seo, slug: initial?.slug, coverId: initial?.coverId });

  const surface = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [photoUrls] = useState(() => photos ?? new Map<string, string>());
  const cover = options.coverId ? photoUrls.get(options.coverId) : undefined;

  const title = draft[locale].title;
  const [error, setError] = useState("");
  const [published, setPublished] = useState(initial?.published ?? true);
  const [hasArticle, setHasArticle] = useState(initial?.published ?? !empty);

  const protectedContent =
    (!bodyRemoved &&
      bodyLocked &&
      (hasBody(draft.ru.body) || hasBody(draft.en.body))) ||
    sections.some(
      (section) => section.protected !== false && hasSection(section),
    ) ||
    files.length > 0;
  const blocked =
    (!bodyRemoved && bodyLocked) ||
    sections.some(
      (section) => !section.removed && section.protected !== false,
    ) ||
    files.length > 0;
  function restrict(locked: boolean) {
    if (locked && access === "public") setAccess("private");
    setSaved(false);
    setError("");
  }
  function patchOptions(patch: Partial<typeof options>) {
    setOptions((previous) => ({ ...previous, ...patch }));
    setSaved(false);
    setError("");
  }

  function invalid(message: string, selector: string, invalidLocale?: TLocale) {
    setError(message);
    setSaved(false);
    setPreview(false);
    if (invalidLocale) {
      setLocale(invalidLocale);
      if (selector.includes("data-article-body")) setBodyLocale(invalidLocale);
    }
    requestAnimationFrame(() => {
      const root = surface.current;
      const target =
        root?.querySelector<HTMLElement>(selector) ??
        root?.querySelector<HTMLElement>('[role="alert"]');
      target?.focus();
    });
  }

  function save(publish: boolean) {
    if (!draft.en.title.trim() && !draft.ru.title.trim())
      return invalid(
        en ? "Enter an article title." : "Введите заголовок статьи.",
        "textarea[name=title]",
      );
    if (access === "paid" && !protectedContent)
      return invalid(
        en
          ? "Add protected content or an attachment."
          : "Добавьте закрытый материал или вложение.",
        "[data-add-block]",
      );
    if (
      access === "paid" &&
      (!selected.length ||
        selected.some(
          (item) => !products.some((option) => option.id === item.id),
        ))
    )
      return invalid(
        en
          ? "Choose an available product for paid access."
          : "Выберите доступный продукт для платного доступа.",
        "[data-article-access]",
      );
    if (publish) {
      for (const lang of [locale, locale === "ru" ? "en" : "ru"] as const) {
        const entry = draft[lang];
        const body = !bodyRemoved && hasBody(entry.body);
        if (!entry.title.trim() && !entry.summary.trim() && !body) continue;
        if (!entry.title.trim())
          return invalid(
            en
              ? "Enter a title for this translation."
              : "Введите заголовок перевода.",
            "textarea[name=title]",
            lang,
          );
        if (!body && !protectedContent && !sections.some(hasSection))
          return invalid(
            en
              ? "Add text or a photo before publishing."
              : "Перед публикацией добавьте текст или фото.",
            '[data-article-body] [contenteditable="true"]',
            lang,
          );
      }
    }
    if (
      options.slug &&
      (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(options.slug) ||
        options.slug.length > 160)
    )
      return invalid(
        en
          ? "Use letters a–z, digits, hyphens or underscores."
          : "В адресе используйте латинские буквы, цифры, дефис или подчёркивание.",
        "input[name=slug]",
      );
    if (saveError && !failedOnce) {
      setFailedOnce(true);
      return invalid(
        en
          ? "Could not save your article. Try again."
          : "Не удалось сохранить статью. Повторите попытку.",
        '[role="alert"]',
      );
    }
    const kept = sections.filter((section) => !section.removed);
    setSections(kept);
    setError("");
    setHasArticle(publish);
    const savedDraft = bodyRemoved
      ? { ru: { ...draft.ru, body: "" }, en: { ...draft.en, body: "" } }
      : draft;
    if (bodyRemoved) {
      setBodyRemoved(false);
      setBodyLocked(false);
      setDraft(savedDraft);
    }
    onSave?.({
      ...options,
      draft: savedDraft,
      bodyLocked: bodyLocked && !bodyRemoved,
      access,
      published: publish,
      sections: kept,
      selected: access === "paid" ? selected : [],
      files,
    });
    setSaved(true);
  }

  useEffect(() => {
    if (photos) return;
    const urls = photoUrls;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [photos, photoUrls]);

  function addPhoto(file: File) {
    const id = `draft:${crypto.randomUUID()}`;
    photoUrls.set(id, URL.createObjectURL(file));
    return id;
  }

  function resolvePhotoSrc(id: string) {
    return photoUrls.get(id);
  }

  function patchDraft(patch: Partial<IText>, target = locale) {
    setError("");
    setSaved(false);
    setDraft((current) => ({
      ...current,
      [target]: { ...current[target], ...patch },
    }));
  }

  function patchSection(id: string, patch: Partial<ISection>) {
    setSaved(false);
    setSections((current) =>
      current.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    );
  }

  function selectBlock(id: string, kind: TKind, after?: string) {
    if (id === "new" && kind === "text" && bodyRemoved) {
      setBodyRemoved(false);
      setBodyLocked(false);
      setDraft((previous) => ({
        ru: { ...previous.ru, body: "" },
        en: { ...previous.en, body: "" },
      }));
      setSaved(false);
    } else if (id === "new") {
      const section = {
        ...blank,
        id: crypto.randomUUID(),
        kind,
        protected: access !== "public",
        items: kind === "text" ? [] : [""],
      };
      setSections((current) => {
        const index = current.findIndex(({ id }) => id === after);
        const at = index < 0 ? current.length : index + 1;
        return [...current.slice(0, at), section, ...current.slice(at)];
      });
      setSaved(false);
    } else {
      const current = sections.find((section) => section.id === id);
      if (
        current?.kind !== kind &&
        (!current?.items.some(Boolean) ||
          window.confirm(
            en ? "Replace the block contents?" : "Заменить содержимое блока?",
          ))
      ) {
        patchSection(id, { kind, items: kind === "text" ? [] : [""] });
      }
    }
    setChooser(null);
  }

  function blockChooser(id: string) {
    return (
      chooser === id && (
        <div
          role="group"
          aria-label={en ? "Block type" : "Тип блока"}
          className="absolute start-0 top-full z-10 mt-2 grid w-64 max-w-[calc(100vw-4rem)] rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          {blockTypes
            .filter((item) => item.id !== "features")
            .map(({ Icon, id: kind, label }) => (
              <button
                type="button"
                key={kind}
                className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-muted active:bg-border focus-visible:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                onClick={() => selectBlock(id, kind)}
              >
                <Icon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                {label}
              </button>
            ))}
        </div>
      )
    );
  }

  return (
    <div
      ref={surface}
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
    >
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={
          empty && !saved
            ? en
              ? "New article"
              : "Новая статья"
            : en
              ? "Edit article"
              : "Редактирование статьи"
        }
      >
        <div
          data-slot="content-with-sidebar"
          className="grid min-w-0 grid-cols-1 items-start pb-20 max-lg:gap-8 lg:col-span-full lg:row-span-full lg:grid-cols-subgrid lg:grid-rows-subgrid"
        >
          <Toolbar
            language={language}
            published={published}
            hasArticle={hasArticle}
            saved={saved}
            access={access}
            hasPrivateAttachments={files.length > 0}
            publicAccessBlocked={blocked}
            onAccessChange={(value) => {
              setAccess(value);
              setSaved(false);
              setError("");
            }}
            onStatusChange={(value) => {
              setPublished(value);
              setSaved(false);
              setError("");
            }}
            preview={preview ? (guest ? "guest" : "reader") : null}
            onPreviewChange={(value) => {
              setPreview(Boolean(value));
              setGuest(value === "guest");
            }}
            onSave={() => save(published)}
            productChoice={
              <SearchMultiSelect
                label={en ? "Select products" : "Выбрать продукты"}
                searchLabel={en ? "Search products" : "Поиск продуктов"}
                language={language}
                selected={selected}
                onChange={(next) => {
                  setSelected(next);
                  setError("");
                  setSaved(false);
                }}
                usePage={({ offset, limit, search }) => {
                  const matches = products.filter(({ label }) =>
                    label
                      .toLocaleLowerCase()
                      .includes(search.toLocaleLowerCase()),
                  );
                  return {
                    items: matches.slice(offset, offset + limit),
                    total: matches.length,
                    loading: false,
                    error: false,
                    retry: () => {},
                  };
                }}
              />
            }
            settings={
              <ArticleSettings
                language={language}
                locale={locale}
                slug={options.slug ?? ""}
                onSlugChange={(slug) =>
                  patchOptions({ slug: slug.toLowerCase() })
                }
                locked={false}
              />
            }
            seoSettings={
              <ArticleSeo
                language={language}
                locale={locale}
                slug={options.slug ?? ""}
                locked={false}
                title={{ ru: draft.ru.title, en: draft.en.title }}
                subtitle={{ ru: draft.ru.summary, en: draft.en.summary }}
                seo={options.seo ?? {}}
                coverSrc={cover}
                onSeoChange={(seo) => patchOptions({ seo })}
                onCoverChange={(file) =>
                  patchOptions({ coverId: file ? addPhoto(file) : undefined })
                }
              />
            }
            deleteAction={
              onDelete && (
                <DeleteAction
                  en={en}
                  title={title || draft[en ? "ru" : "en"].title}
                  onDelete={onDelete}
                />
              )
            }
          />
          <div className="mx-auto w-full min-w-0 max-w-[54rem] lg:col-start-1 lg:row-start-2 lg:mx-0">
            <div className="mb-3">
              <LanguageSwitch
                language={language}
                label={preview ? text.previewLanguage : text.headingLanguage}
                locale={locale}
                onChange={setLocale}
                disabled={false}
              />
            </div>
            {error && (
              <p
                role="alert"
                tabIndex={-1}
                className="mb-4 scroll-mt-24 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            {preview ? (
              <article>
                {author && (
                  <p className="mb-4 text-sm text-muted-foreground">{author}</p>
                )}
                <h2 className="[overflow-wrap:anywhere] text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">
                  {title || (en ? "Article title" : "Заголовок статьи")}
                </h2>
                <p className="mt-4 text-xl text-muted-foreground">
                  {draft[locale].summary}
                </p>
                {!bodyRemoved &&
                  !(bodyLocked && guest) &&
                  draft[locale].body && (
                    <RichField
                      language={language}
                      key={locale}
                      label={en ? "Article body" : "Текст статьи"}
                      value={draft[locale].body}
                      resolvePhotoSrc={resolvePhotoSrc}
                    />
                  )}
              </article>
            ) : (
              <section
                aria-label={en ? "Article heading" : "Заголовок и описание"}
                className="space-y-5"
              >
                <textarea
                  name="title"
                  aria-label={en ? "Title" : "Заголовок"}
                  placeholder={en ? "Title" : "Заголовок"}
                  className={
                    field +
                    " scroll-mt-24 text-balance break-words text-3xl font-semibold leading-tight tracking-normal sm:text-4xl lg:text-5xl [field-sizing:content]"
                  }
                  rows={1}
                  lang={locale}
                  maxLength={160}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.preventDefault();
                  }}
                  value={title}
                  onChange={(event) =>
                    patchDraft({
                      title: event.currentTarget.value.replace(/[\r\n]/g, " "),
                    })
                  }
                />
                <textarea
                  aria-label={en ? "Summary" : "Краткое описание"}
                  placeholder={en ? "Summary" : "Краткое описание"}
                  className={
                    field +
                    " text-lg leading-8 text-muted-foreground [field-sizing:content]"
                  }
                  rows={1}
                  value={draft[locale].summary}
                  onChange={(event) =>
                    patchDraft({ summary: event.currentTarget.value })
                  }
                />
              </section>
            )}
            {cover && (
              <img
                className="mt-8 aspect-video w-full rounded-2xl object-cover"
                alt={text.cover}
                src={cover}
              />
            )}
            <div
              className={
                preview
                  ? "mt-8 grid min-w-0 gap-4"
                  : "mt-8 grid min-w-0 gap-4 rounded-3xl border border-border bg-card p-5 sm:p-8"
              }
            >
              {!preview &&
                (bodyRemoved ? (
                  <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                    {text.removedBlock.replace("{number}", "1")}
                    <Button
                      variant="ghost"
                      type="button"
                      className="w-auto gap-2"
                      onClick={() => {
                        setBodyRemoved(false);
                        if (bodyLocked) restrict(true);
                      }}
                    >
                      <Undo2 className="size-4" aria-hidden />
                      {text.restoreBlock}
                    </Button>
                  </div>
                ) : (
                  <fieldset
                    data-article-body
                    aria-label={text.publicBody}
                    className="group relative -my-1 grid min-h-9 min-w-0 items-center gap-2 border-y border-transparent py-2 pe-10 hover:border-foreground/30 focus-within:border-foreground/30 sm:pe-0"
                  >
                    <div
                      className={
                        "absolute end-0 top-0 bottom-0 z-10 flex w-9 flex-col items-center sm:-end-12 " +
                        (bodyLocked
                          ? "border-s-2 border-primary text-foreground"
                          : "text-muted-foreground")
                      }
                    >
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="sticky top-3 size-8 shrink-0 rounded-full bg-background"
                        aria-label={
                          (bodyLocked ? text.openBlock : text.lockBlock) + " 1"
                        }
                        aria-pressed={bodyLocked}
                        onClick={() => {
                          restrict(!bodyLocked);
                          setBodyLocked(!bodyLocked);
                        }}
                      >
                        {bodyLocked ? (
                          <LockKeyhole className="size-4" aria-hidden />
                        ) : (
                          <LockKeyholeOpen className="size-4" aria-hidden />
                        )}
                      </Button>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <LanguageSwitch
                        language={language}
                        label={text.blockLanguage.replace("{number}", "1")}
                        locale={bodyLocale}
                        onChange={setBodyLocale}
                        disabled={false}
                      />
                      <div className="ms-auto lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                        <RemoveBlock
                          language={language}
                          position={1}
                          toggle={() => {
                            setSaved(false);
                            setBodyRemoved(true);
                          }}
                        />
                      </div>
                    </div>
                    <RichField
                      language={language}
                      key={bodyLocale}
                      label={text.publicBody}
                      value={draft[bodyLocale].body}
                      onChange={(body) => patchDraft({ body }, bodyLocale)}
                      onInsertPhoto={addPhoto}
                      resolvePhotoSrc={resolvePhotoSrc}
                    />
                  </fieldset>
                ))}
              {access !== "public" && preview && guest && blocked && (
                <p className="flex items-center gap-2 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
                  <LockKeyhole aria-hidden className="size-4 shrink-0" />
                  {en
                    ? "The rest of this article requires access."
                    : "Чтобы читать дальше, получите доступ к статье."}
                </p>
              )}
              {sections.map((section, index) => {
                if (preview) {
                  return section.removed ||
                    (guest && section.protected !== false) ? null : (
                    <article key={section.id} className="space-y-3">
                      {section.title && (
                        <h2 className="text-2xl font-semibold">
                          {section.title}
                        </h2>
                      )}
                      {section.body && (
                        <RichField
                          language={language}
                          label={en ? "Continuation" : "Текст продолжения"}
                          value={section.body}
                          resolvePhotoSrc={resolvePhotoSrc}
                        />
                      )}
                      {section.items.filter(Boolean).map((item, index) => (
                        <p key={index}>{item}</p>
                      ))}
                    </article>
                  );
                }
                return section.removed ? (
                  <div
                    key={section.id}
                    className="flex flex-wrap items-center gap-3 border-b border-dashed border-border pb-3 text-sm text-muted-foreground"
                  >
                    {en
                      ? "The section will be removed when you save."
                      : "Раздел будет удалён при сохранении."}
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-auto gap-2"
                      onClick={() => {
                        restrict(section.protected !== false);
                        patchSection(section.id, { removed: false });
                      }}
                    >
                      <Undo2 className="size-4" aria-hidden="true" />{" "}
                      {text.restoreBlock}
                    </Button>
                  </div>
                ) : (
                  <section
                    key={section.id}
                    aria-label={(en ? "Section " : "Раздел ") + (index + 1)}
                    className="space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="relative">
                        <Button
                          type="button"
                          variant="ghost"
                          className="w-auto gap-2 px-2 text-muted-foreground"
                          aria-expanded={chooser === section.id}
                          onClick={() =>
                            setChooser(
                              chooser === section.id ? null : section.id,
                            )
                          }
                        >
                          {
                            blockTypes.find(({ id }) => id === section.kind)
                              ?.label
                          }
                          <ChevronDown className="size-3" aria-hidden="true" />
                        </Button>
                        {blockChooser(section.id)}
                      </div>
                      <div className="ms-auto flex items-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-full"
                          aria-pressed={section.protected !== false}
                          aria-label={
                            (section.protected === false
                              ? text.lockBlock
                              : text.openBlock) +
                            " " +
                            (index + 2)
                          }
                          onClick={() => {
                            restrict(section.protected === false);
                            patchSection(section.id, {
                              protected: section.protected === false,
                            });
                          }}
                        >
                          {section.protected !== false ? (
                            <LockKeyhole className="size-4" aria-hidden />
                          ) : (
                            <LockKeyholeOpen className="size-4" aria-hidden />
                          )}
                        </Button>
                        <RemoveBlock
                          language={language}
                          position={index + 2}
                          toggle={() =>
                            patchSection(section.id, { removed: true })
                          }
                        />
                      </div>
                    </div>
                    <input
                      aria-label={en ? "Section heading" : "Заголовок раздела"}
                      placeholder={en ? "Section heading" : "Заголовок раздела"}
                      className={field + " text-2xl font-semibold"}
                      value={section.title}
                      onChange={(event) =>
                        patchSection(section.id, {
                          title: event.currentTarget.value,
                        })
                      }
                    />
                    <RichField
                      language={language}
                      key={locale}
                      label={(en ? "Text " : "Текст ") + (index + 2)}
                      onInsertPhoto={addPhoto}
                      value={section.body}
                      resolvePhotoSrc={resolvePhotoSrc}
                      onChange={(body) => patchSection(section.id, { body })}
                      blockActions={blockTypes
                        .filter(({ id }) => id !== "text" && id !== "features")
                        .map(({ id, label, Icon }) => ({
                          Icon,
                          label,
                          run: () => selectBlock("new", id, section.id),
                        }))}
                    />
                    {section.kind !== "text" && (
                      <div className="grid gap-2 border-s-2 border-border ps-4">
                        {section.items.map((item, index) => (
                          <input
                            key={index}
                            aria-label={
                              (en ? "Item " : "Элемент ") + (index + 1)
                            }
                            placeholder={
                              section.kind === "slider"
                                ? en
                                  ? "Slide title"
                                  : "Заголовок слайда"
                                : en
                                  ? "Item title"
                                  : "Название элемента"
                            }
                            className={field + " border-b border-border py-2"}
                            value={item}
                            onChange={(event) =>
                              patchSection(section.id, {
                                items: section.items.map((value, i) =>
                                  i === index
                                    ? event.currentTarget.value
                                    : value,
                                ),
                              })
                            }
                          />
                        ))}
                        {section.kind !== "logotype" && (
                          <Button
                            type="button"
                            variant="ghost"
                            className="w-auto justify-self-start gap-2 px-2"
                            onClick={() =>
                              patchSection(section.id, {
                                items: [...section.items, ""],
                              })
                            }
                          >
                            <Plus className="size-4" aria-hidden="true" />{" "}
                            {section.kind === "slider"
                              ? en
                                ? "Add slide"
                                : "Добавить слайд"
                              : en
                                ? "Add item"
                                : "Добавить элемент"}
                          </Button>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}

              {!preview && (
                <div className="relative justify-self-center">
                  <Button
                    variant="outline"
                    type="button"
                    data-add-block
                    aria-label={text.addBlock}
                    title={text.addBlock}
                    className="size-8 rounded-full p-0 text-muted-foreground"
                    aria-expanded={chooser === "new"}
                    onClick={() => setChooser(chooser === "new" ? null : "new")}
                  >
                    <Plus className="size-4" aria-hidden />
                  </Button>
                  {blockChooser("new")}
                </div>
              )}
              {access !== "public" && !(preview && guest) && (
                <section
                  aria-label={en ? "Protected section" : "Закрытая часть"}
                >
                  {!preview && (
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-auto"
                        onClick={() => fileInput.current?.click()}
                      >
                        {en ? "Upload file" : "Загрузить файл"}
                      </Button>
                      <input
                        ref={fileInput}
                        type="file"
                        multiple
                        hidden
                        onChange={(event) => {
                          const queued = Array.from(
                            event.currentTarget.files ?? [],
                            ({ name }) => ({ id: crypto.randomUUID(), name }),
                          );
                          setFiles((current) => [...current, ...queued]);
                          setSaved(false);
                          event.currentTarget.value = "";
                        }}
                      />
                    </div>
                  )}
                  {files.length > 0 && (
                    <ul
                      aria-label={
                        en ? "Private attachments" : "Приватные вложения"
                      }
                      className="mt-4 space-y-2 text-sm"
                    >
                      {files.map(({ id, name }) => (
                        <li
                          key={id}
                          className="flex min-w-0 items-center gap-2"
                        >
                          <span className="min-w-0 break-all">{name}</span>
                          {!preview && (
                            <Button
                              type="button"
                              size="icon"
                              variant="destructive-ghost"
                              className="size-11 shrink-0 rounded-xl"
                              aria-label={
                                (en ? "Remove file " : "Удалить файл ") + name
                              }
                              onClick={() => {
                                setSaved(false);
                                setFiles((current) =>
                                  current.filter((file) => file.id !== id),
                                );
                              }}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
            <div
              className={
                empty && !saved
                  ? "sr-only focus-within:not-sr-only"
                  : "mt-8 flex items-center gap-3"
              }
            >
              {onBack ? (
                <Button
                  type="button"
                  onClick={onBack}
                  variant="ghost"
                  className="min-h-11 w-auto gap-2 rounded-xl px-0 hover:underline underline-offset-4"
                >
                  <ArrowLeft
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {en ? "My publications" : "Мои публикации"}
                </Button>
              ) : (
                <a
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-medium hover:underline"
                  target="_top"
                  href={
                    "/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-blog-module-publication-workspace--" +
                    (en ? "english" : "default")
                  }
                >
                  <ArrowLeft
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                  {en ? "My publications" : "Мои публикации"}
                </a>
              )}
            </div>
          </div>
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
