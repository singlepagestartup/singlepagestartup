"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useController, useWatch, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { internationalization } from "@sps/shared-configuration";
import {
  entityMetadataSchema,
  resolveSeoRoute,
  type IEntityMetadata,
} from "@sps/shared-utils";
import {
  Button,
  Checkbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@sps/shared-ui-shadcn";
import { getFilePreviewUrl } from "@sps/shared-frontend-client-utils";
import { api } from "@sps/host/models/page/sdk/client";
import {
  insertSchema,
  variants,
  type IModel,
  type IPageSeoSources,
  type ISeoCoverSource,
} from "@sps/host/models/page/sdk/model";
import { AdminFormTabActive } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";

interface ISeoTabProps {
  form: UseFormReturn<z.infer<typeof insertSchema>>;
  page?: IModel;
  language: string;
  busy: boolean;
}

const languages = internationalization.languages;
const localeCodes = languages.map(({ code }) => code);
const panelClass =
  "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
const fieldClass = "grid min-w-0 gap-2 text-sm font-medium";
const hintClass = "text-sm font-normal text-muted-foreground";
const socialModes = [
  { value: "template", label: "Template" },
  { value: "search", label: "Search text" },
  { value: "custom", label: "Custom" },
] as const;

function sourceLabel(
  sources: IPageSeoSources | undefined,
  name: "title" | "description",
) {
  switch (sources?.[name]) {
    case "metadata":
      return sources?.metadata?.[name]?.trim() ===
        `[host.pages.metadata.seo.${name}]`
        ? "Page SEO (via template)"
        : "Linked Metadata template";
    case "page-seo":
      return "Page SEO";
    case "page-field":
      return "Page details";
    case "primary":
      return "Site's primary Metadata";
    case "environment":
      return "Site defaults";
    default:
      return undefined;
  }
}

function localizedPrefix(value: string) {
  return localeCodes.find(
    (code) => value === `/${code}` || value.startsWith(`/${code}/`),
  );
}

function imageSourceLabel(source?: ISeoCoverSource) {
  if (!source) return undefined;
  if (source.kind === "page") return "Page image";
  if (source.kind === "primary-file" || source.kind === "primary-mask")
    return "Site image";
  return "Template image";
}

export function SeoTab({ form, page, language, busy }: ISeoTabProps) {
  const id = useId();
  const active = useContext(AdminFormTabActive);
  const [activation, setActivation] = useState({ active, revision: 0 });
  const revision = activation.revision + (active && !activation.active ? 1 : 0);
  if (activation.active !== active) setActivation({ active, revision });
  const activationKey = `${id}:${revision}`;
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
  const disabled = busy || Boolean(jsonError);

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
  const preview = api.previewSeo(previewInput, activationKey);
  const requestKey = JSON.stringify([activationKey, previewInput]);
  const { refetch } = preview;
  const [freshRequest, setFreshRequest] = useState<string>();
  const requestId = useRef(0);
  const previousRevision = useRef(revision);
  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setFreshRequest(undefined);
    const result = await refetch();
    if (requestId.current === id && result.isSuccess)
      setFreshRequest(requestKey);
  }, [refetch, requestKey]);

  useEffect(() => {
    const returning = active && previousRevision.current !== revision;
    previousRevision.current = revision;
    setFreshRequest(undefined);
    if (!canPreview || !active) return;

    // Cover/template changes from other tabs must be read again immediately.
    const timer = returning ? undefined : setTimeout(() => void refresh(), 500);
    if (returning) void refresh();
    return () => {
      clearTimeout(timer);
      requestId.current++;
    };
  }, [active, canPreview, refresh, revision]);

  const fresh =
    canPreview &&
    active &&
    freshRequest === requestKey &&
    !preview.error &&
    !preview.isFetching;
  const effective = fresh ? preview.data?.metadata : undefined;
  const sources = fresh ? preview.data?.sources : undefined;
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
    setJsonError(message || "Invalid metadata JSON");
    field.onChange(null);
    form.setError("metadata", {
      message: "Correct metadata JSON before saving",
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
          <h3 className="text-lg font-semibold">Search preview</h3>
          <div className={fieldClass}>
            <label htmlFor={`${id}-language`}>Content language</label>
            <Select
              value={locale}
              onValueChange={(next) => {
                const prefix = localizedPrefix(path);
                if (prefix)
                  setExamplePath(`/${next}${path.slice(prefix.length + 1)}`);
                setLocale(next);
              }}
            >
              <SelectTrigger id={`${id}-language`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {languages.map(({ code, title }) => (
                  <SelectItem key={code} value={code}>
                    {title} ({code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <label className={fieldClass}>
          Preview path
          <Input
            value={path}
            placeholder={dynamic ? "/your/actual/path" : "/"}
            onChange={(event) => {
              const value = event.target.value;
              setExamplePath(value);
              const prefix = localizedPrefix(value);
              if (prefix) setLocale(prefix);
            }}
          />
        </label>
        {dynamic && (
          <p className={hintClass}>
            Enter a matching address to preview this page. SEO settings apply to
            all addresses of the page.
          </p>
        )}
        {!page?.id && (
          <p className={hintClass}>
            Save the page to see the resolved search and social previews.
          </p>
        )}
        {page?.id && !validPath && path && (
          <p role="alert" className="text-sm text-destructive">
            Enter a path beginning with / without query parameters, # or masks.
          </p>
        )}
        {canPreview && preview.error && (
          <div
            className="flex flex-wrap items-center justify-between gap-2"
            role="alert"
          >
            <p className="text-sm text-destructive">Could not load preview.</p>
            <Button
              className="w-auto"
              size="sm"
              type="button"
              variant="outline"
              disabled={preview.isFetching}
              onClick={() => void refresh()}
            >
              Retry
            </Button>
          </div>
        )}
        <div
          className="space-y-1 rounded-lg border bg-slate-50 p-4"
          aria-live="polite"
        >
          <p className="break-all text-xs text-slate-600">
            {effective?.alternates?.canonical ?? previewUrl}
          </p>
          <p className="line-clamp-2 break-words text-xl font-medium leading-snug text-blue-800">
            {searchTitle || "Search title"}
          </p>
          <p className="line-clamp-3 break-words text-sm leading-relaxed text-slate-700">
            {searchDescription || "Search description"}
          </p>
          {canPreview && !fresh && !preview.error && (
            <p className="text-xs text-muted-foreground">Updating preview…</p>
          )}
        </div>
        <fieldset disabled={disabled} className="space-y-4">
          {(["title", "description"] as const).map((name) => {
            const value = seo?.[name]?.[locale] ?? "";
            const currentSource = sourceLabel(sources, name);
            const inputProps = {
              lang: locale,
              value,
              maxLength: name === "title" ? 500 : 2000,
              placeholder: effective?.[name],
              onChange: (
                event: React.ChangeEvent<
                  HTMLInputElement | HTMLTextAreaElement
                >,
              ) => updateSearch(name, event.target.value),
            };
            return (
              <label key={name} className={fieldClass}>
                <span className="flex flex-wrap justify-between gap-1">
                  {name === "title" ? "SEO title" : "SEO description"}
                  <span className="text-xs font-normal text-muted-foreground">
                    {value.length} / {name === "title" ? "60" : "160"}{" "}
                    recommended
                  </span>
                </span>
                {name === "title" ? (
                  <Input {...inputProps} />
                ) : (
                  <Textarea rows={3} {...inputProps} />
                )}
                {currentSource && (
                  <span className={hintClass}>
                    Current source · {currentSource}
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>
        <label className={fieldClass}>
          Keywords ({locale})
          <Input
            lang={locale}
            value={
              keywordInputs[locale] ?? seo?.keywords?.[locale]?.join(", ") ?? ""
            }
            disabled={busy || (Boolean(jsonError) && !keywordError)}
            onChange={(event) => updateKeywords(event.target.value)}
          />
          <span className={hintClass}>
            Separate keywords with commas. Up to 50 phrases of 120 characters
            each.
          </span>
        </label>
      </section>

      <section className={panelClass}>
        <h3 className="text-lg font-semibold">Social sharing</h3>
        <fieldset disabled={disabled} className="space-y-4">
          {(["openGraph", "twitter"] as const).map((network) => {
            const result = effective?.[network];
            const image = result?.images?.[0];
            const imageSrc = image && getFilePreviewUrl(image.url);
            const imageSource = imageSourceLabel(
              network === "openGraph" ? sources?.cover : sources?.twitterCover,
            );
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
                    <div className="w-20 shrink-0 space-y-1 sm:w-[108px]">
                      <img
                        className="h-16 w-full rounded-md border bg-white object-contain sm:h-[72px]"
                        src={imageSrc}
                        alt={image?.alt ?? ""}
                      />
                      {imageSource && (
                        <p className="text-xs text-muted-foreground">
                          {imageSource}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="line-clamp-2 break-words font-medium">
                      {result?.title ?? searchTitle ?? "Title"}
                    </p>
                    <p className="line-clamp-3 break-words text-sm text-muted-foreground">
                      {result?.description ?? searchDescription}
                    </p>
                  </div>
                </div>
                {(["title", "description"] as const).map((name) => {
                  const value = seo?.[network]?.[name]?.[locale];
                  const mode =
                    value === undefined
                      ? "template"
                      : value === null
                        ? "search"
                        : "custom";
                  const fieldId = `${id}-${network}-${name}`;
                  const label = name === "title" ? "Title" : "Description";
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
                    <div className="space-y-2" key={name}>
                      <p
                        className="text-sm font-medium"
                        id={`${fieldId}-label`}
                      >
                        {label}
                      </p>
                      <div
                        role="group"
                        aria-labelledby={`${fieldId}-label`}
                        className="flex flex-wrap gap-2"
                      >
                        {socialModes.map((option) => (
                          <Button
                            key={option.value}
                            className="w-auto shrink-0"
                            size="sm"
                            type="button"
                            variant={
                              mode === option.value ? "primary" : "outline"
                            }
                            aria-pressed={mode === option.value}
                            onClick={() => {
                              if (mode === option.value) return;
                              updateSocial(
                                network,
                                name,
                                option.value === "template"
                                  ? undefined
                                  : option.value === "search"
                                    ? null
                                    : typeof value === "string"
                                      ? value
                                      : (result?.[name] ?? ""),
                              );
                            }}
                          >
                            {option.label}
                          </Button>
                        ))}
                      </div>
                      {mode === "custom" && (
                        <label className={fieldClass} htmlFor={fieldId}>
                          <span className="sr-only">Custom {name}</span>
                          {name === "title" ? (
                            <Input {...inputProps} />
                          ) : (
                            <Textarea rows={3} {...inputProps} />
                          )}
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </fieldset>
      </section>

      <section className={panelClass}>
        <h3 className="text-lg font-semibold">Indexing</h3>
        <div className={fieldClass}>
          <label htmlFor={`${id}-visibility`}>Page visibility</label>
          <Select
            disabled={disabled}
            value={variant ?? "default"}
            onValueChange={(value) =>
              form.setValue("variant", value, {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          >
            <SelectTrigger id={`${id}-visibility`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([...(variant ? [variant] : []), ...variants])].map(
                (value) => (
                  <SelectItem key={value} value={value}>
                    {value === "default"
                      ? "Public · allow indexing"
                      : value === "noindex"
                        ? "Public · noindex"
                        : value === "hidden"
                          ? "Hidden · 404"
                          : value}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-start gap-3 text-sm">
          <Checkbox
            id={`${id}-public-content`}
            aria-describedby={`${id}-public-content-hint`}
            className="mt-0.5 h-5 w-5 border-2 border-slate-500 bg-white data-[state=checked]:border-primary"
            disabled={disabled}
            checked={requirePublicContent}
            onCheckedChange={(checked) => {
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
                  requirePublicContent: checked === true,
                },
              });
            }}
          />
          <div className="space-y-1">
            <label
              className="cursor-pointer font-medium"
              htmlFor={`${id}-public-content`}
            >
              Require public content for indexing
            </label>
            <p id={`${id}-public-content-hint`} className={hintClass}>
              Each URL and language must have Markdown content available without
              signing in to be indexable and included in the sitemap.
            </p>
          </div>
        </div>
        {effective?.robots && (
          <div className="rounded-md border bg-slate-50 p-3 text-sm font-medium">
            Robots preview · {effective.robots.index ? "index" : "noindex"},{" "}
            {effective.robots.follow ? "follow" : "nofollow"}
          </div>
        )}
      </section>

      <section className={panelClass}>
        <label className={fieldClass}>
          All metadata (JSON)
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
        {jsonError && (
          <p className="break-words text-sm text-destructive" role="alert">
            {jsonError}
          </p>
        )}
      </section>
    </div>
  );
}
