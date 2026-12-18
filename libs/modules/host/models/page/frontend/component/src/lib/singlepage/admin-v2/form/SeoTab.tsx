"use client";

import { useContext, useEffect, useId, useRef, useState } from "react";
import { useController, useWatch, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { internationalization } from "@sps/shared-configuration";
import {
  entityMetadataSchema,
  resolveSeoRoute,
  type IEntityMetadata,
} from "@sps/shared-utils";
import { Button, Input, Textarea } from "@sps/shared-ui-shadcn";
import { getFilePreviewUrl } from "@sps/shared-frontend-client-utils";
import { api } from "@sps/host/models/page/sdk/client";
import { api as linksApi } from "@sps/host/relations/pages-to-metadata/sdk/client";
import { api as metadataApi } from "@sps/host/models/metadata/sdk/client";
import {
  insertSchema,
  variants,
  type IModel,
} from "@sps/host/models/page/sdk/model";
import { SeoCover } from "./SeoCover";
import { AdminFormTabActive } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";

interface ISeoTabProps {
  form: UseFormReturn<z.infer<typeof insertSchema>>;
  page?: IModel;
  language: string;
  indexingHref?: string;
  busy: boolean;
}

const languages = internationalization.languages;
const localeCodes = languages.map(({ code }) => code);
const selectClass =
  "h-10 w-full rounded-md border border-input bg-white px-3 text-sm";
const panelClass =
  "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const fieldClass = "grid min-w-0 gap-2 text-sm font-medium";
const hintClass = "text-sm font-normal text-muted-foreground";

export function SeoTab({
  form,
  page,
  language,
  indexingHref,
  busy,
}: ISeoTabProps) {
  const ru = language === "ru";
  const t = (en: string, russian: string) => (ru ? russian : en);
  const id = useId();
  const active = useContext(AdminFormTabActive);
  const { field } = useController({ control: form.control, name: "metadata" });
  const [pageTitle, pageDescription, variant, draftUrl] = useWatch({
    control: form.control,
    name: ["title", "description", "variant", "url"],
  });
  const lastValid = useRef<IEntityMetadata>(page?.metadata ?? {});
  if (field.value && typeof field.value === "object")
    lastValid.current = field.value;
  const metadata = lastValid.current;
  const [jsonText, setJsonText] = useState<string>();
  const [jsonError, setJsonError] = useState("");
  const [keywordInputs, setKeywordInputs] = useState<Record<string, string>>(
    {},
  );
  const [keywordError, setKeywordError] = useState(false);
  const [locale, setLocale] = useState(
    localeCodes.includes(language)
      ? language
      : internationalization.defaultLanguage.code,
  );
  const [examplePath, setExamplePath] = useState<string>();
  const dynamic = Boolean((page?.url ?? draftUrl)?.includes("["));
  const path = examplePath ?? (dynamic ? "" : (page?.url ?? draftUrl ?? "/"));
  const normalizedPath = resolveSeoRoute(path, localeCodes, locale).pathname;
  const previewUrl = `/${locale}${normalizedPath === "/" ? "" : normalizedPath}`;
  const validPath =
    path.startsWith("/") &&
    !/\[|\]|[?#]|\\/.test(path) &&
    !path.startsWith("//");
  const canPreview = Boolean(page?.id && validPath && !jsonError);

  const previewInput = {
    url: previewUrl,
    page: {
      id: page?.id ?? "",
      title: pageTitle ?? "",
      description: pageDescription ?? null,
      variant: variant ?? "default",
      metadata,
    },
  };
  const preview = api.previewSeo(previewInput);
  const requestKey = JSON.stringify(previewInput);
  const { refetch } = preview;
  const links = linksApi.find({
    params: {
      filters: {
        and: [{ column: "pageId", method: "eq", value: page?.id ?? "" }],
      },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
      limit: 2,
    },
    reactQueryOptions: { enabled: Boolean(page?.id) },
  });
  const link = links.data?.[0];
  const template = metadataApi.findById({
    id: link?.metadataId ?? "",
    reactQueryOptions: { enabled: Boolean(link?.metadataId) },
  });
  // Returning from Relations also refreshes the saved template and cover.
  useEffect(() => {
    if (!canPreview || !active) return;
    const timer = setTimeout(() => void refetch(), 500);
    return () => clearTimeout(timer);
  }, [
    active,
    canPreview,
    requestKey,
    refetch,
    link?.id,
    link?.updatedAt,
    template.data?.updatedAt,
  ]);
  const effective = canPreview ? preview.data?.metadata : undefined;
  const sources = canPreview ? preview.data?.sources : undefined;
  const activeTemplate = sources ? sources.metadata : template.data;
  const seo = metadata.seo;
  const requirePublicContent = Boolean(
    (metadata.indexing as { requirePublicContent?: boolean } | undefined)
      ?.requirePublicContent === true,
  );

  function acceptMetadata(next: unknown, raw?: string) {
    const validated = entityMetadataSchema.safeParse(next);
    if (validated.success) {
      setJsonError("");
      setJsonText(raw);
      field.onChange(validated.data);
      form.clearErrors("metadata");
    } else {
      invalidateMetadata(
        raw ?? JSON.stringify(next, null, 2),
        validated.error.issues[0]?.message,
      );
    }
    return validated.success;
  }

  function invalidateMetadata(raw: string, message?: string) {
    setJsonText(raw);
    setJsonError(
      message || t("Invalid metadata JSON", "Некорректный JSON метаданных"),
    );
    field.onChange(null);
    form.setError("metadata", {
      message: t(
        "Correct metadata JSON before saving",
        "Исправьте JSON метаданных перед сохранением",
      ),
    });
  }

  function updateSearch(name: "title" | "description", value: string) {
    const values = { ...seo?.[name] };
    if (value) values[locale] = value;
    else delete values[locale];
    acceptMetadata({ ...metadata, seo: { ...seo, [name]: values } });
  }

  function updateKeywords(value: string) {
    const inputs = { ...keywordInputs, [locale]: value };
    setKeywordInputs(inputs);
    const keywords = { ...seo?.keywords };
    for (const [code, input] of Object.entries(inputs)) {
      keywords[code] = [
        ...new Set(
          input
            .split(",")
            .map((word) => word.trim())
            .filter(Boolean),
        ),
      ];
    }
    setKeywordError(
      !acceptMetadata({ ...metadata, seo: { ...seo, keywords } }),
    );
  }

  function updateSocial(
    network: "openGraph" | "twitter",
    name: "title" | "description",
    value: string | null | undefined,
  ) {
    const values = { ...seo?.[network]?.[name] };
    if (value === undefined) delete values[locale];
    else values[locale] = value;
    acceptMetadata({
      ...metadata,
      seo: { ...seo, [network]: { ...seo?.[network], [name]: values } },
    });
  }

  function sourceLabel(source?: string) {
    if (source === "metadata")
      return t("Linked Metadata template", "Связанный шаблон Metadata");
    if (source === "page-seo") return t("Page SEO", "SEO страницы");
    if (source === "page-field")
      return t("Page details", "Основные поля страницы");
    if (source === "primary")
      return t("Site's primary Metadata", "Основной шаблон Metadata сайта");
    if (source === "environment")
      return t("Site defaults", "Настройки сайта по умолчанию");
    return undefined;
  }

  function localizedPrefix(value: string) {
    return localeCodes.find(
      (code) => value === `/${code}` || value.startsWith(`/${code}/`),
    );
  }

  const originalSearchTitle =
    pageTitle && !pageTitle.includes("[") ? pageTitle : "";
  const originalSearchDescription =
    pageDescription && !pageDescription.includes("[") ? pageDescription : "";
  const searchTitle =
    effective?.title ??
    (!page?.id ? seo?.title?.[locale] || originalSearchTitle : undefined);
  const searchDescription =
    effective?.description ??
    (!page?.id
      ? seo?.description?.[locale] || originalSearchDescription
      : undefined);

  return (
    <div className="space-y-5">
      <section className={panelClass}>
        <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)]">
          <div>
            <h3 className="text-lg font-semibold">
              {t("Search preview", "Как страница выглядит в поиске")}
            </h3>
            <p className={hintClass}>
              {t(
                "Preview the title and description for a specific URL and language.",
                "Посмотрите заголовок и описание для выбранного адреса и языка.",
              )}
            </p>
          </div>
          <label className={fieldClass}>
            {t("Content language", "Язык контента")}
            <select
              className={selectClass}
              value={locale}
              onChange={(event) => {
                const next = event.target.value;
                const prefix = localizedPrefix(path);
                if (prefix) {
                  setExamplePath(`/${next}${path.slice(prefix.length + 1)}`);
                }
                setLocale(next);
              }}
            >
              {languages.map(({ code, title }) => (
                <option key={code} value={code}>
                  {title} ({code})
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-end">
          <label className={`${fieldClass} flex-1`}>
            {t("Preview path", "Адрес для предпросмотра")}
            <Input
              value={path}
              placeholder={
                dynamic ? t("/your/actual/path", "/реальный/адрес") : "/"
              }
              onChange={(event) => {
                const value = event.target.value;
                setExamplePath(value);
                const prefix = localizedPrefix(value);
                if (prefix) setLocale(prefix);
              }}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            className="sm:w-auto sm:shrink-0"
            disabled={!canPreview || preview.isFetching}
            onClick={() => void refetch()}
          >
            {preview.isFetching
              ? t("Loading…", "Загрузка…")
              : t("Refresh preview", "Обновить")}
          </Button>
        </div>
        {dynamic && (
          <p className={hintClass}>
            {t(
              "Enter a concrete address that matches this URL mask. SEO settings and the cover apply to every address of this Page.",
              "Укажите конкретный адрес, соответствующий маске URL. Настройки SEO и обложка действуют на все адреса этой страницы.",
            )}
          </p>
        )}
        {!page?.id && (
          <p className={hintClass}>
            {t(
              "Save the page to see the resolved search and social previews.",
              "Сохраните страницу, чтобы увидеть итоговый вид в поиске и соцсетях.",
            )}
          </p>
        )}
        {page?.id && !validPath && path && (
          <p role="alert" className="text-sm text-destructive">
            {t(
              "Enter a path beginning with / without query parameters, # or masks.",
              "Укажите путь от / без параметров, # и масок.",
            )}
          </p>
        )}
        {canPreview && preview.error && (
          <p role="alert" className="break-words text-sm text-destructive">
            {t("Preview unavailable.", "Предпросмотр недоступен.")}{" "}
            {preview.error.message}
          </p>
        )}
        <div
          className="space-y-1 rounded-lg border bg-slate-50 p-4"
          aria-live="polite"
        >
          <p className="break-all text-xs text-slate-600">
            {effective?.alternates?.canonical ?? previewUrl}
          </p>
          <p className="line-clamp-2 break-words text-xl font-medium leading-snug text-blue-800">
            {searchTitle ||
              t("Search title will appear here", "Здесь появится заголовок")}
          </p>
          <p className="line-clamp-3 break-words text-sm leading-relaxed text-slate-700">
            {searchDescription ||
              t(
                "Search description will appear here",
                "Здесь появится описание",
              )}
          </p>
        </div>
        <fieldset disabled={busy || Boolean(jsonError)} className="space-y-4">
          {(["title", "description"] as const).map((name) => {
            const value = seo?.[name]?.[locale] ?? "";
            const pageSeoMask =
              sources?.[name] === "metadata" &&
              activeTemplate?.[name]?.trim() ===
                `[host.pages.metadata.seo.${name}]`;
            const currentSource = pageSeoMask
              ? t("Page SEO (via template)", "SEO страницы (через шаблон)")
              : sourceLabel(sources?.[name]);
            const label =
              name === "title"
                ? t("SEO title", "SEO-заголовок")
                : t("SEO description", "SEO-описание");
            const inputProps = {
              lang: locale,
              value,
              maxLength: name === "title" ? 500 : 2000,
              placeholder:
                name === "title" ? effective?.title : effective?.description,
              onChange: (
                event: React.ChangeEvent<
                  HTMLInputElement | HTMLTextAreaElement
                >,
              ) => updateSearch(name, event.target.value),
            };
            return (
              <label key={name} className={fieldClass}>
                <span className="flex flex-wrap justify-between gap-1">
                  {label}
                  <span className="text-xs font-normal text-muted-foreground">
                    {value.length} / {name === "title" ? "60" : "160"}{" "}
                    {t("recommended", "рекомендуемых")}
                  </span>
                </span>
                {name === "title" ? (
                  <Input {...inputProps} />
                ) : (
                  <Textarea rows={3} {...inputProps} />
                )}
                {currentSource && (
                  <span className={hintClass}>
                    {t("Current source", "Текущий источник")} · {currentSource}
                  </span>
                )}
                {sources?.[name] === "metadata" &&
                  !pageSeoMask &&
                  value &&
                  value !== effective?.[name] && (
                    <span className="text-xs font-normal text-amber-800">
                      {t(
                        "The linked template takes precedence. Check its mask under Advanced.",
                        "Связанный шаблон имеет приоритет. Проверьте его маску в дополнительных настройках.",
                      )}
                    </span>
                  )}
              </label>
            );
          })}
        </fieldset>
        <p className={hintClass}>
          {t(
            "Leaving a field empty uses the configured fallbacks. Search engines can choose different text.",
            "Для пустых полей используются настроенные значения по умолчанию. Поисковик может показать другой текст.",
          )}
        </p>
      </section>

      <section className={panelClass}>
        <h3 className="text-lg font-semibold">
          {t("Social sharing", "Социальные сети")}
        </h3>
        <SeoCover
          pageId={page?.id}
          language={language}
          locale={locale}
          busy={busy}
          previewImage={effective?.openGraph?.images?.[0]}
          source={sources?.cover?.kind}
          onChanged={() => {
            if (canPreview) void refetch();
          }}
        />
        <fieldset disabled={busy || Boolean(jsonError)} className="space-y-4">
          <p className={hintClass}>
            {t(
              "The default mode uses the text defined in the template. Choose Inherit search text to always use the SEO value.",
              "По умолчанию используется заданный в шаблоне текст. Выберите «Как в поиске», чтобы всегда подставлять SEO-текст.",
            )}
          </p>
          {(["openGraph", "twitter"] as const).map((network) => {
            const result = effective?.[network];
            const image = result?.images?.[0];
            const imageSrc = image && getFilePreviewUrl(image.url);
            return (
              <div
                key={network}
                className="min-w-0 space-y-3 rounded-lg border p-3"
              >
                <h4 className="font-medium">
                  {network === "openGraph" ? "Open Graph" : "X / Twitter"}
                </h4>
                <div
                  className="flex min-w-0 items-start gap-3 rounded-md bg-slate-50 p-3"
                  aria-live="polite"
                >
                  {imageSrc && (
                    <img
                      className="h-16 w-20 shrink-0 rounded-md border bg-white object-contain sm:h-[72px] sm:w-[108px]"
                      src={imageSrc}
                      alt={image?.alt ?? ""}
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="line-clamp-2 break-words font-medium">
                      {result?.title ?? searchTitle ?? t("Title", "Заголовок")}
                    </p>
                    <p className="line-clamp-3 break-words text-sm text-muted-foreground">
                      {result?.description ?? searchDescription}
                    </p>
                  </div>
                </div>
                <details className="space-y-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    {t("Customize text", "Настроить текст")}
                  </summary>
                  {(["title", "description"] as const).map((name) => {
                    const value = seo?.[network]?.[name]?.[locale];
                    const mode =
                      value === undefined
                        ? "template"
                        : value === null
                          ? "search"
                          : "custom";
                    const fieldId = `${id}-${network}-${name}`;
                    const inputProps = {
                      id: fieldId,
                      value: typeof value === "string" ? value : "",
                      lang: locale,
                      maxLength: name === "title" ? 500 : 2000,
                      onChange: (
                        event: React.ChangeEvent<
                          HTMLInputElement | HTMLTextAreaElement
                        >,
                      ) => updateSocial(network, name, event.target.value),
                    };
                    return (
                      <div key={name} className="space-y-2">
                        <label className={fieldClass}>
                          {name === "title"
                            ? t("Title", "Заголовок")
                            : t("Description", "Описание")}
                          <select
                            className={selectClass}
                            value={mode}
                            onChange={(event) =>
                              updateSocial(
                                network,
                                name,
                                event.target.value === "template"
                                  ? undefined
                                  : event.target.value === "search"
                                    ? null
                                    : (result?.[name] ?? ""),
                              )
                            }
                          >
                            <option value="template">
                              {t(
                                "Use template / fallback",
                                "Из шаблона / по умолчанию",
                              )}
                            </option>
                            <option value="search">
                              {t("Inherit search text", "Как в поиске")}
                            </option>
                            <option value="custom">
                              {t("Custom text", "Свой текст")}
                            </option>
                          </select>
                        </label>
                        {mode === "custom" && (
                          <label className={fieldClass} htmlFor={fieldId}>
                            <span className="sr-only">
                              {name === "title"
                                ? t("Custom title", "Свой заголовок")
                                : t("Custom description", "Своё описание")}
                            </span>
                            {name === "title" ? (
                              <Input {...inputProps} />
                            ) : (
                              <Textarea {...inputProps} rows={3} />
                            )}
                          </label>
                        )}
                      </div>
                    );
                  })}
                </details>
              </div>
            );
          })}
        </fieldset>
      </section>

      <section className={panelClass}>
        <h3 className="text-lg font-semibold">{t("Indexing", "Индексация")}</h3>
        <fieldset disabled={busy || Boolean(jsonError)} className="space-y-3">
          <label className={fieldClass}>
            {t("Page visibility", "Видимость страницы")}
            <select
              className={selectClass}
              value={variant ?? "default"}
              onChange={(event) =>
                form.setValue("variant", event.target.value, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
            >
              {[...new Set([...(variant ? [variant] : []), ...variants])].map(
                (value) => (
                  <option key={value} value={value}>
                    {value === "default"
                      ? t(
                          "Public · allow indexing",
                          "Публичная · разрешить индексацию",
                        )
                      : value === "noindex"
                        ? t("Public · noindex", "Публичная · без индексации")
                        : value === "hidden"
                          ? t("Hidden · 404", "Скрытая · 404")
                          : value}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="flex items-start gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-input accent-slate-800"
              checked={requirePublicContent}
              onChange={(event) => {
                const previous =
                  metadata.indexing &&
                  typeof metadata.indexing === "object" &&
                  !Array.isArray(metadata.indexing)
                    ? metadata.indexing
                    : {};
                acceptMetadata({
                  ...metadata,
                  indexing: {
                    ...previous,
                    requirePublicContent: event.target.checked,
                  },
                });
              }}
            />
            <span>
              {t(
                "Require public content for indexing",
                "Индексировать только при наличии публичного контента",
              )}
              <span className="mt-1 block text-sm font-normal text-muted-foreground">
                {t(
                  "Only URLs and languages with a public Markdown body enter the sitemap and qualify for indexing.",
                  "В sitemap попадут только адреса и языки с публичным содержимым Markdown.",
                )}
              </span>
            </span>
          </label>
        </fieldset>
        <p className={hintClass}>
          {variant === "noindex"
            ? t(
                "The page remains accessible but is excluded from the sitemap.",
                "Страница доступна, но исключена из sitemap.",
              )
            : variant === "hidden" || variant === "draft"
              ? t(
                  "The page returns 404 and is excluded from the sitemap.",
                  "Страница возвращает 404 и исключена из sitemap.",
                )
              : t(
                  "Public pages can appear in the sitemap and search results.",
                  "Публичные страницы могут появляться в sitemap и в поиске.",
                )}
        </p>
        {effective?.robots && (
          <p className="text-sm font-medium">
            {t("Preview robots", "Robots для предпросмотра")} ·{" "}
            {effective.robots.index ? "index" : "noindex"},{" "}
            {effective.robots.follow ? "follow" : "nofollow"}
          </p>
        )}
        {indexingHref && (
          <a
            className="inline-block text-sm font-medium text-blue-700 underline underline-offset-4"
            href={indexingHref}
          >
            {t("Open IndexNow settings", "Открыть настройки IndexNow")}
          </a>
        )}
        <p className={hintClass}>
          {t(
            "Saving this page does not submit its URL to IndexNow.",
            "Сохранение страницы не отправляет её адрес в IndexNow.",
          )}
        </p>
      </section>

      <details className={panelClass}>
        <summary className="cursor-pointer text-lg font-semibold">
          {t("Advanced settings", "Дополнительные настройки")}
        </summary>
        <div className="space-y-3">
          <h4 className="font-medium">
            {t("Active Metadata template", "Активный шаблон Metadata")}
          </h4>
          {activeTemplate ? (
            <div className="space-y-2 rounded-md border bg-slate-50 p-3 text-sm">
              <p className="break-all font-mono text-xs">{activeTemplate.id}</p>
              {(
                [
                  "title",
                  "description",
                  "opengraphTitle",
                  "opengraphDescription",
                  "opengraphImage",
                  "twitterTitle",
                  "twitterDescription",
                  "twitterImage",
                ] as const
              ).map((name) => (
                <div key={name} className="space-y-1">
                  <p className="font-medium text-slate-600">{name}</p>
                  <p className="whitespace-pre-wrap break-words">
                    {activeTemplate[name] || "—"}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className={hintClass}>
              {links.isError || template.isError
                ? t(
                    "Could not load the linked template.",
                    "Не удалось загрузить связанный шаблон.",
                  )
                : links.isLoading || template.isLoading
                  ? t("Loading template…", "Загрузка шаблона…")
                  : t(
                      "No linked template. Site defaults can supply missing text.",
                      "Связанный шаблон отсутствует. Недостающий текст может подставляться из настроек сайта.",
                    )}
            </p>
          )}
          {(links.data?.length ?? 0) > 1 && (
            <p
              role="status"
              className="rounded-md bg-amber-50 p-3 text-sm text-amber-900"
            >
              {t(
                "Multiple Metadata records are linked. The first accessible template by orderIndex, then relation ID, takes precedence. Manage the links in Relations → Metadata.",
                "Связано несколько Metadata. Используется первый доступный шаблон по orderIndex, затем по ID связи. Управляйте связями во вкладке Связи → Metadata.",
              )}
            </p>
          )}
          <p className={hintClass}>
            {t(
              "Masks in the linked template are preserved. For localized page text it can refer to [host.pages.metadata.seo.title] or [host.pages.metadata.seo.description].",
              "Маски связанного шаблона сохраняются. Для локализованного текста страницы можно использовать [host.pages.metadata.seo.title] или [host.pages.metadata.seo.description].",
            )}
          </p>
          {canPreview && Boolean(preview.data?.diagnostics?.length) && (
            <ul className="list-disc space-y-1 break-words pl-5 text-sm text-amber-900">
              {preview.data?.diagnostics?.map((message, index) => (
                <li key={`${index}-${message}`}>{message}</li>
              ))}
            </ul>
          )}
        </div>
        <label className={fieldClass}>
          {t("Keywords", "Ключевые слова")} ({locale})
          <Input
            lang={locale}
            value={
              keywordInputs[locale] ?? seo?.keywords?.[locale]?.join(", ") ?? ""
            }
            disabled={busy || (Boolean(jsonError) && !keywordError)}
            onChange={(event) => updateKeywords(event.target.value)}
          />
          <span className={hintClass}>
            {t(
              "Separate keywords with commas. Up to 50 phrases of 120 characters each.",
              "Разделяйте ключевые слова запятыми. До 50 фраз по 120 символов.",
            )}
          </span>
        </label>
        <label className={fieldClass}>
          {t("All metadata (JSON)", "Все метаданные (JSON)")}
          <Textarea
            className="min-h-48 font-mono text-xs"
            rows={10}
            value={jsonText ?? JSON.stringify(metadata, null, 2)}
            disabled={busy}
            onChange={(event) => {
              const value = event.target.value;
              setKeywordInputs({});
              setKeywordError(false);
              try {
                acceptMetadata(JSON.parse(value), value);
              } catch (error) {
                invalidateMetadata(
                  value,
                  error instanceof Error ? error.message : undefined,
                );
              }
            }}
          />
        </label>
      </details>
      {jsonError && (
        <p className="break-words text-sm text-destructive" role="alert">
          {jsonError}
        </p>
      )}
    </div>
  );
}
