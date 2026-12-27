"use client";

import { Button, Input, Textarea } from "@sps/shared-ui-shadcn";
import { ImagePlus, Smartphone, Trash2 } from "lucide-react";
import {
  NEXT_PUBLIC_HOST_SERVICE_URL,
  richTextToPlainText,
} from "@sps/shared-utils";
import { useId, useState } from "react";
import {
  publicationInlineImageLimits,
  type IPublicationSeo,
} from "@sps/rbac/models/subject/sdk/model";
import { publicationSiteName, publicationText } from "../dictionary";
import { blockAccept, fileSelectionError } from "./MaterialEditor";
import {
  LanguageSwitch,
  type IArticleFields,
  type TPublicationLocale,
} from "./Fields";

interface IArticleSettingsProps {
  language: string;
  locale: TPublicationLocale;
  slug: string;
  locked: boolean;
  onSlugChange: (slug: string) => void;
}

interface IArticleSeoProps
  extends
    Pick<IArticleSettingsProps, "language" | "locale" | "slug" | "locked">,
    Pick<IArticleFields, "title" | "subtitle"> {
  seo: IPublicationSeo;
  coverSrc?: string;
  onSeoChange: (value: IPublicationSeo) => void;
  onCoverChange: (file: File | null) => void;
}

export function ArticleSettings({
  language,
  locale,
  slug,
  locked,
  onSlugChange,
}: IArticleSettingsProps) {
  const text = publicationText(language);
  return (
    <fieldset
      aria-label={text.settings}
      disabled={locked}
      className="min-w-0 border-t border-border pt-3"
    >
      <label className="grid min-w-0 gap-1 text-sm font-medium">
        {text.slug}
        <span className="text-xs font-normal text-muted-foreground">
          /{locale}/blog/articles/
        </span>
        <Input
          aria-label={text.slug}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 bg-background font-normal"
          value={slug}
          onChange={(event) => onSlugChange(event.currentTarget.value)}
          maxLength={160}
          placeholder={text.slugPlaceholder}
        />
      </label>
    </fieldset>
  );
}

// These are editing limits. A saved value can be longer in older articles.
const seoTitleLimit = 60;
const seoDescriptionLimit = 160;

interface ISeoLabelProps {
  fieldId: string;
  label: string;
  length: number;
  limit: number;
}

function SeoLabel({ fieldId, label, length, limit }: ISeoLabelProps) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={fieldId}>{label}</label>
      <span
        id={fieldId + "-count"}
        className={`shrink-0 text-xs font-normal tabular-nums ${length > limit ? "text-destructive" : "text-muted-foreground"}`}
      >
        {length} / {limit}
      </span>
    </div>
  );
}

function CoverField({
  language,
  coverSrc,
  onCoverChange,
}: Pick<IArticleSeoProps, "language" | "coverSrc" | "onCoverChange">) {
  const text = publicationText(language);
  const picker = useId();
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [error, setError] = useState<string>();
  const { maxFileBytes, maxDimension, maxPixels } =
    publicationInlineImageLimits;
  const megabytes = String(maxFileBytes / 1024 / 1024);

  async function selectCover(input: HTMLInputElement) {
    input.setCustomValidity("");
    const file = input.files?.[0];
    if (!file) return;
    const issue = fileSelectionError([file], "photo", language);
    if (issue || !file.size || file.size > maxFileBytes) {
      input.value = "";
      setError(
        issue ??
          (file.size
            ? text.coverFileSize.replace("{size}", megabytes)
            : text.coverInvalid),
      );
      return;
    }
    setError(undefined);
    // Keep a save from racing the browser's check of the selected image.
    const src = URL.createObjectURL(file);
    input.setCustomValidity(text.coverChecking);
    try {
      const image = new Image();
      image.src = src;
      await image.decode();
      if (!input.isConnected || input.files?.[0] !== file) return;
      const { naturalWidth: width, naturalHeight: height } = image;
      if (
        width > maxDimension ||
        height > maxDimension ||
        width * height > maxPixels
      ) {
        setError(
          text.coverDimensions
            .replace("{pixels}", String(maxPixels / 1_000_000))
            .replace("{side}", String(maxDimension)),
        );
        return;
      }
      onCoverChange(file);
    } catch {
      if (input.files?.[0] === file) setError(text.coverInvalid);
    } finally {
      URL.revokeObjectURL(src);
      if (input.files?.[0] === file) {
        input.setCustomValidity("");
        input.value = "";
      }
    }
  }

  return (
    <fieldset className="grid min-w-0 gap-1.5" aria-label={text.cover}>
      <div className="flex items-baseline justify-between gap-2 text-sm font-medium">
        {text.cover}
        {size && (
          <span className="text-xs font-normal tabular-nums text-muted-foreground">
            {size.width} × {size.height} px
          </span>
        )}
      </div>
      {coverSrc ? (
        <>
          <div className="relative min-w-0 overflow-hidden rounded-lg border border-border bg-muted/40">
            <img
              src={coverSrc}
              alt=""
              className="aspect-video w-full object-contain"
              onLoad={({ currentTarget }) =>
                setSize({
                  width: currentTarget.naturalWidth,
                  height: currentTarget.naturalHeight,
                })
              }
              onError={() => setError(text.coverInvalid)}
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={text.removeCover}
              title={text.removeCover}
              className="absolute end-1.5 top-1.5 size-9 rounded-full bg-card text-destructive shadow-sm hover:bg-red-50 hover:text-destructive dark:hover:bg-red-950"
              onClick={() => onCoverChange(null)}
            >
              <Trash2 aria-hidden className="size-4" />
            </Button>
          </div>
          {size &&
            (size.width < 1200 || size.width * size.height <= 300_000) && (
              <p className="text-xs leading-5 text-muted-foreground">
                {text.coverSmall}
              </p>
            )}
        </>
      ) : (
        <>
          <input
            type="file"
            id={picker}
            className="peer sr-only"
            accept={blockAccept.photo}
            onChange={(event) => selectCover(event.currentTarget)}
          />
          <label
            htmlFor={picker}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-input px-3 text-sm font-medium hover:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
          >
            <ImagePlus aria-hidden className="size-4" />
            {text.chooseCover}
          </label>
          <p className="text-xs leading-5 text-muted-foreground">
            {text.coverHint.replace("{size}", megabytes)}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function ArticleSeo({
  language,
  locale,
  slug,
  title,
  subtitle,
  seo,
  coverSrc,
  locked,
  onSeoChange,
  onCoverChange,
}: IArticleSeoProps) {
  const text = publicationText(language);
  const [seoLocale, setSeoLocale] = useState(locale);
  const titleId = useId();
  const descriptionId = useId();
  const searchTitle = seo.title?.[seoLocale] ?? "";
  const metaDescription = seo.description?.[seoLocale] ?? "";
  const previewTitle = searchTitle.trim() || title[seoLocale]?.trim();
  const description =
    metaDescription.trim() || richTextToPlainText(subtitle[seoLocale]);
  const path = slug.trim().toLowerCase();
  const url = new URL(
    `/${seoLocale}/blog/articles/${encodeURIComponent(path)}`,
    NEXT_PUBLIC_HOST_SERVICE_URL,
  );
  return (
    <fieldset
      aria-label="SEO"
      disabled={locked}
      className="grid min-w-0 gap-3 rounded-3xl border border-border bg-card p-4 lg:p-5"
    >
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-semibold">SEO</span>
        <LanguageSwitch
          language={language}
          label={text.seoLanguage}
          locale={seoLocale}
          onChange={setSeoLocale}
          disabled={locked}
        />
      </div>
      <div className="grid gap-1.5 text-sm font-medium">
        <SeoLabel
          fieldId={titleId}
          label={text.seoTitle}
          length={searchTitle.length}
          limit={seoTitleLimit}
        />
        <Input
          id={titleId}
          aria-describedby={titleId + "-count"}
          lang={seoLocale}
          maxLength={Math.max(seoTitleLimit, searchTitle.length)}
          className="bg-background font-normal"
          value={searchTitle}
          onChange={(event) =>
            onSeoChange({
              ...seo,
              title: {
                ...seo.title,
                [seoLocale]: event.currentTarget.value,
              },
            })
          }
        />
      </div>
      <div className="grid gap-1.5 text-sm font-medium">
        <SeoLabel
          fieldId={descriptionId}
          label={text.seoDescription}
          length={metaDescription.length}
          limit={seoDescriptionLimit}
        />
        <Textarea
          id={descriptionId}
          aria-describedby={descriptionId + "-count"}
          lang={seoLocale}
          maxLength={Math.max(seoDescriptionLimit, metaDescription.length)}
          className="min-h-20 resize-y bg-background font-normal"
          value={metaDescription}
          onChange={(event) =>
            onSeoChange({
              ...seo,
              description: {
                ...seo.description,
                [seoLocale]: event.currentTarget.value,
              },
            })
          }
        />
      </div>
      <CoverField
        key={coverSrc}
        language={language}
        coverSrc={coverSrc}
        onCoverChange={onCoverChange}
      />
      <figure
        aria-label={text.linkPreview}
        className="grid min-w-0 gap-2 border-t border-border pt-4"
      >
        <figcaption className="flex items-center gap-1.5 text-sm font-medium">
          <Smartphone className="size-4 text-muted-foreground" aria-hidden />
          {text.linkPreview}
        </figcaption>
        <div
          lang={seoLocale}
          className="mx-auto grid w-full min-w-0 max-w-xs gap-2 rounded-2xl rounded-bl-sm border border-border bg-background p-2.5 text-sm shadow-sm [overflow-wrap:anywhere]"
        >
          <span
            dir="ltr"
            title={url.href}
            className="line-clamp-2 text-xs leading-4 text-sky-700 underline underline-offset-2 dark:text-sky-300"
          >
            {url.href}
          </span>
          <div className="grid min-w-0 gap-1 rounded-lg border-s-[3px] border-s-sky-500 bg-sky-500/10 p-2.5">
            <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
              {publicationSiteName}
            </span>
            {previewTitle && (
              <p className="line-clamp-3 font-semibold leading-5">
                {previewTitle} — {publicationSiteName}
              </p>
            )}
            {description && (
              <p className="line-clamp-4 text-[0.8125rem] leading-[1.125rem]">
                {description}
              </p>
            )}
            {coverSrc && (
              <img
                src={coverSrc}
                alt={text.cover}
                className="mt-1 aspect-[1.91/1] w-full rounded-md object-cover"
              />
            )}
          </div>
        </div>
      </figure>
    </fieldset>
  );
}
