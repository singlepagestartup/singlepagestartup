"use client";

import { LockKeyhole } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { ArticleSettings, DeleteAction } from "./ArticleOptions";
import { SeoFields, LanguageSwitch } from "../../../../shared/SeoFields";
import { Toolbar } from "./Toolbar";
import { publicationText } from "./labels";
import { hasBody, hasSection } from "./validation";
import { Blocks, SectionContent } from "./Blocks";
import {
  Component as EcommerceModuleProduct,
  accessProducts,
} from "../../../../ecommerce/product";
import { exampleArticle } from "./fixture";
import {
  variant,
  type IComponentProps,
  type ISection,
  type IText,
  type IPublication,
  type TLocale,
} from "./interface";

const blank = { title: "", summary: "" };
const emptyArticle: IPublication = {
  access: "public",
  published: true,
  draft: { en: blank, ru: blank },
  sections: [{ id: "start", kind: "text" }],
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
}: IComponentProps) {
  const en = language === "en";
  const article: IPublication =
    initial ?? (empty ? emptyArticle : exampleArticle);
  const products = accessProducts(language, additional);
  const text = publicationText(language);
  const [locale, setLocale] = useState<TLocale>(language);
  const [draft, setDraft] = useState(article.draft);
  const [sections, setSections] = useState(article.sections);
  const [access, setAccess] = useState(article.access);
  const [selected, setSelected] = useState(
    () =>
      article.selected?.map(({ id, label }) => ({
        id,
        label: products.find((item) => item.id === id)?.label ?? label,
      })) ?? [],
  );
  const [preview, setPreview] = useState(false);
  const [guest, setGuest] = useState(false);
  const [failedOnce, setFailedOnce] = useState(false);
  const [options, setOptions] = useState<
    Pick<IPublication, "seo" | "slug" | "coverId">
  >({ seo: article.seo, slug: article.slug, coverId: article.coverId });

  const surface = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(false);
  const [photoUrls] = useState(() => photos ?? new Map<string, string>());
  const cover = options.coverId ? photoUrls.get(options.coverId) : undefined;

  const title = draft[locale].title;
  const [error, setError] = useState("");
  const [published, setPublished] = useState(article.published);
  const [hasArticle, setHasArticle] = useState(!empty && article.published);
  const active = sections.filter(hasSection);
  const blocked = active.some((section) => section.protected);
  function changeSections(next: ISection[]) {
    setError("");
    setSaved(false);
    setSections(next);
    if (
      access === "public" &&
      next.some((entry) => entry.protected && !entry.removed)
    )
      setAccess("private");
  }
  function toggleAccess(id: string) {
    const next = sections.map((item) =>
      item.id === id ? { ...item, protected: !item.protected } : item,
    );
    changeSections(next);
    if (
      !next.some((entry) => entry.protected && hasSection(entry)) &&
      !next.find((entry) => entry.id === id)?.protected
    )
      setAccess("public");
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
    if (access === "public" && blocked)
      return invalid(text.pendingProtected, "[data-article-access]");
    if (access === "paid" && !blocked)
      return invalid(text.paidContentRequired, "[data-add-block]");
    if (access === "paid" && !selected.length)
      return invalid(
        text.productRequired,
        "[data-article-access]:checked, [data-article-access][data-state=checked]",
      );
    if (
      access === "paid" &&
      selected.some((item) => !products.some((option) => option.id === item.id))
    )
      return invalid(
        text.unavailableProducts,
        "[data-article-access][data-state=checked]",
      );
    if (publish) {
      for (const lang of [locale, locale === "ru" ? "en" : "ru"] as const) {
        const entry = draft[lang];
        const body = active.some(
          (section) =>
            section.kind === "text" && hasBody(section.body?.[lang] ?? ""),
        );
        if (!entry.title.trim() && !entry.summary.trim() && !body) continue;
        if (!entry.title.trim())
          return invalid(
            en
              ? "Enter a title for this translation."
              : "Введите заголовок перевода.",
            "textarea[name=title]",
            lang,
          );
        if (!body && !active.some((section) => section.media?.length))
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
    const kept = sections
      .filter((section) => !section.removed)
      .map((section) => ({
        ...section,
        placementId:
          section.protected && hasSection(section)
            ? (section.placementId ?? crypto.randomUUID())
            : undefined,
      }));
    setSections(kept);
    setError("");
    setHasArticle(publish);
    onSave?.({
      ...options,
      draft,
      access,
      published: publish,
      sections: kept,
      selected: access === "paid" ? selected : [],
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

  return (
    <div
      ref={surface}
      className="scroll-mt-24"
      data-module="blog"
      data-model="article"
      data-id={article.id}
      data-ds-block="blog.article.publication-editor"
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
          className="grid min-w-0 grid-cols-1 items-start max-lg:gap-8 lg:col-span-full lg:row-span-full lg:grid-cols-subgrid lg:grid-rows-subgrid"
        >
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
              {preview ? (
                active.map((section, index) =>
                  section.protected && guest ? (
                    <div
                      key={section.id}
                      className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5 text-sm"
                    >
                      <LockKeyhole
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      />
                      <p>
                        {access === "paid"
                          ? en
                            ? "Purchase a linked product to read this section."
                            : "Купите один из товаров, чтобы открыть этот раздел."
                          : en
                            ? "Only the author can read this section."
                            : "Раздел виден только автору."}
                      </p>
                    </div>
                  ) : (
                    <SectionContent
                      key={section.id}
                      language={locale}
                      locale={locale}
                      section={section}
                      position={index + 1}
                      resolveFile={resolvePhotoSrc}
                    />
                  ),
                )
              ) : (
                <Blocks
                  language={language}
                  sections={sections}
                  paid={access === "paid"}
                  onChange={changeSections}
                  onAccess={toggleAccess}
                  onFile={addPhoto}
                  resolveFile={resolvePhotoSrc}
                />
              )}
            </div>
          </div>
          <Toolbar
            language={language}
            published={published}
            hasArticle={hasArticle}
            saved={saved}
            access={access}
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
              if (
                value &&
                surface.current &&
                surface.current.getBoundingClientRect().top < 0
              ) {
                surface.current.scrollIntoView({ block: "start" });
              }
            }}
            onSave={() => save(published)}
            productChoice={
              <EcommerceModuleProduct
                variant="publication-select"
                products={products}
                language={language}
                selected={selected}
                onChange={(next) => {
                  setSelected(next);
                  setError("");
                  setSaved(false);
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
              <SeoFields
                pathPrefix="blog/articles"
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
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
