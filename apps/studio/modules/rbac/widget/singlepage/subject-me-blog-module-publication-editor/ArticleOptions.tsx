"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@sps/shared-ui-shadcn/alert-dialog";

import { Input } from "@sps/shared-ui-shadcn/input";
import { Textarea } from "@sps/shared-ui-shadcn/textarea";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@sps/shared-ui-shadcn/toggle-group";
import { ImagePlus, Smartphone, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { publicationSiteName, publicationText } from "./labels";
import type { IPublication } from "./interface";

type TPublicationLocale = "ru" | "en";
type IPublicationSeo = NonNullable<IPublication["seo"]>;
type IArticleFields = {
  title: Record<TPublicationLocale, string>;
  subtitle: Record<TPublicationLocale, string>;
};
const publicationInlineImageLimits = {
  maxFileBytes: 8 * 1024 * 1024,
  maxPixels: 24_000_000,
  maxDimension: 8192,
};
const photoFormats = ["image/jpeg", "image/png", "image/webp"];

export function DeleteAction({
  en,
  title,
  onDelete,
}: {
  en: boolean;
  title: string;
  onDelete: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="destructive-ghost"
          type="button"
          className="min-h-11 w-full justify-center gap-2 rounded-xl text-destructive"
          aria-label={(en ? "Delete article · " : "Удалить статью · ") + title}
        >
          <Trash2 aria-hidden className="size-4" />
          {en ? "Delete article" : "Удалить статью"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)] sm:rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {en ? "Delete this article?" : "Удалить статью?"}
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {en
              ? "The article and its private sections will disappear from the list."
              : "Статья и её закрытые разделы исчезнут из списка."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{en ? "Cancel" : "Отмена"}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-90"
            onClick={onDelete}
          >
            {en ? "Delete" : "Удалить"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
interface ILanguageSwitchProps {
  language: string;
  label: string;
  locale: TPublicationLocale;
  disabled: boolean;
  onChange: (locale: TPublicationLocale) => void;
}

export function LanguageSwitch({
  language,
  label,
  locale,
  disabled,
  onChange,
}: ILanguageSwitchProps) {
  const text = publicationText(language);
  return (
    <ToggleGroup
      type="single"
      size="sm"
      aria-label={label}
      className="w-fit gap-0.5 rounded-lg bg-muted p-0.5"
      value={locale}
      disabled={disabled}
      onValueChange={(value) => {
        if (value === "ru" || value === "en") onChange(value);
      }}
    >
      {(["ru", "en"] as const).map((value) => {
        const name = value === "ru" ? text.russian : text.english;
        return (
          <ToggleGroupItem
            key={value}
            value={value}
            aria-label={name}
            title={name}
            className="h-8 min-w-10 px-2 text-xs font-medium text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
          >
            {value.toUpperCase()}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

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
          name="slug"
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
    const issue = photoFormats.includes(file.type)
      ? undefined
      : text.coverInvalid;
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
              variant="destructive-ghost"
              aria-label={text.removeCover}
              title={text.removeCover}
              className="absolute end-1.5 top-1.5 size-11 rounded-full bg-card shadow-sm"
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
            accept={photoFormats.join(",")}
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
  const searchTitle = seo[seoLocale]?.title ?? "";
  const metaDescription = seo[seoLocale]?.description ?? "";
  const previewTitle = searchTitle.trim() || title[seoLocale]?.trim();
  const description = metaDescription.trim() || subtitle[seoLocale].trim();
  const path = slug.trim().toLowerCase();
  const url = new URL(
    `/${seoLocale}/blog/articles/${encodeURIComponent(path)}`,
    "https://singlepagestartup.com",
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
              [seoLocale]: {
                ...seo[seoLocale],
                title: event.currentTarget.value,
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
              [seoLocale]: {
                ...seo[seoLocale],
                description: event.currentTarget.value,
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
export function RemoveBlock({
  language,
  position,
  toggle,
}: {
  language: "ru" | "en";
  position: number;
  toggle: () => void;
}) {
  const text = publicationText(language);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="destructive-ghost"
          size="icon"
          className="size-11 shrink-0 rounded-xl"
          aria-label={text.removeBlock + " " + position}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)] sm:rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {text.removeBlockQuestion.replace("{number}", String(position))}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {text.removeBlockWarning}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{text.cancel}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-90"
            onClick={toggle}
          >
            {text.removeBlock}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
