"use client";

import type { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  Button,
  RadioGroup,
  RadioGroupItem,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";
import { ArrowUpRight, Eye } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { publicationText } from "../dictionary";
import type { TPreviewAudience } from "./PublicationPreview";
import { ProductChoice } from "./ProductChoice";

export type TArticleAccess = "public" | "private" | "paid";

const accessChoices = ["public", "private", "paid"] as const;

interface IToolbarProps {
  language: string;
  articleHref?: string;
  settings: ReactNode;
  deleteAction?: ReactNode;
  seoSettings: ReactNode;
  saved: boolean;
  access: TArticleAccess;
  hasPrivateAttachments: boolean;
  publicAccessBlocked: boolean;
  productIds: string[];
  productQuery: ReturnType<
    typeof subjectApi.socialModuleProfileFindByIdBlogModuleArticleAccessProductFind
  >;
  hidden: boolean;
  onHiddenChange: (hidden: boolean) => void;
  locked: boolean;
  pending: boolean;
  preview: TPreviewAudience | null;
  onAccessChange: (access: TArticleAccess) => void;
  onToggleProduct: (productId: string) => void;
  onPreviewChange: (audience: TPreviewAudience | null) => void;
}

export function Toolbar({
  language,
  articleHref,
  settings,
  deleteAction,
  seoSettings,
  saved,
  access,
  hasPrivateAttachments,
  publicAccessBlocked,
  productIds,
  productQuery,
  hidden,
  onHiddenChange,
  locked,
  pending,
  preview,
  onAccessChange,
  onToggleProduct,
  onPreviewChange,
}: IToolbarProps) {
  const text = publicationText(language);
  const accessGroup = useId();
  const blockedHelp = hasPrivateAttachments
    ? text.existingProtected
    : text.pendingProtected;
  return (
    <aside
      aria-label={text.articleControls}
      className="grid min-w-0 gap-4 lg:sticky lg:top-0 lg:col-start-2 lg:row-span-full lg:-mt-8 lg:max-h-dvh lg:w-[19.2rem] lg:overflow-y-auto lg:py-8"
    >
      <div className="min-w-0 rounded-3xl border border-border bg-card">
        <div className="grid min-w-0 gap-3 p-4 lg:px-5">
          <div className="grid min-w-0 gap-2">
            <h3 className="text-sm font-semibold">{text.publicationStatus}</h3>
            <RadioGroup
              aria-label={text.publicationStatus}
              className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
              value={hidden ? "hidden" : "published"}
              disabled={locked}
              onValueChange={(value) => onHiddenChange(value === "hidden")}
            >
              {(["hidden", "published"] as const).map((value) => (
                <label
                  key={value}
                  className="flex min-h-9 cursor-pointer items-center justify-center rounded-md px-1 text-sm font-medium text-muted-foreground has-[[data-state=checked]]:bg-card has-[[data-state=checked]]:text-foreground has-[[data-state=checked]]:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring has-disabled:cursor-not-allowed"
                >
                  <RadioGroupItem value={value} className="sr-only" />
                  {value === "hidden" ? text.draft : text.published}
                </label>
              ))}
            </RadioGroup>
          </div>
          <div className="grid min-w-0 gap-3 border-t border-border pt-3">
            <h3 id={accessGroup} className="text-sm font-semibold">
              {text.access}
            </h3>
            <RadioGroup
              aria-labelledby={accessGroup}
              className="min-w-0 gap-1"
              value={access}
              disabled={locked}
              onValueChange={(value) => onAccessChange(value as TArticleAccess)}
            >
              {accessChoices.map((choice) => {
                const id = `${accessGroup}-${choice}`;
                const blocked = choice === "public" && publicAccessBlocked;
                return (
                  <label
                    key={choice}
                    className="flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg py-1 text-sm has-disabled:cursor-not-allowed"
                  >
                    <RadioGroupItem
                      className="mt-0.5 shrink-0"
                      value={choice}
                      disabled={blocked}
                      aria-labelledby={id}
                      aria-describedby={id + "-help"}
                    />
                    <span className="grid min-w-0 gap-0.5">
                      <span
                        id={id}
                        className={
                          blocked
                            ? "font-medium text-muted-foreground"
                            : "font-medium"
                        }
                      >
                        {text[choice]}
                      </span>
                      <span
                        id={id + "-help"}
                        className="text-xs leading-4 text-muted-foreground"
                      >
                        {blocked ? blockedHelp : text[`${choice}Help`]}
                      </span>
                    </span>
                  </label>
                );
              })}
            </RadioGroup>
            {access === "paid" && (
              <ProductChoice
                language={language}
                selected={productIds}
                query={productQuery}
                locked={locked}
                onToggle={onToggleProduct}
              />
            )}
          </div>
          {settings}
        </div>
        <div className="grid gap-2 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-1 lg:px-5">
          {preview && access !== "public" && (
            <Tabs
              value={preview}
              onValueChange={(value) =>
                onPreviewChange(value === "guest" ? "guest" : "reader")
              }
              className="min-w-0 sm:col-span-2 lg:col-span-1"
            >
              <TabsList
                aria-label={text.previewAudience}
                className="grid grid-cols-2"
              >
                <TabsTrigger value="reader">{text.withAccess}</TabsTrigger>
                <TabsTrigger value="guest">{text.guest}</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <Button
            type="button"
            variant="outline"
            className="min-h-10 gap-2"
            aria-pressed={Boolean(preview)}
            disabled={locked}
            onClick={() => onPreviewChange(preview ? null : "reader")}
          >
            <Eye aria-hidden="true" className="size-4" />
            {preview ? text.returnToEditor : text.previewArticle}
          </Button>
          {articleHref && (
            <Button asChild variant="outline" className="min-h-10 gap-2">
              <Link href={articleHref}>
                <ArrowUpRight aria-hidden="true" className="size-4" />
                {text.openArticle}
              </Link>
            </Button>
          )}
          <Button
            type="submit"
            className={articleHref ? "min-h-10 sm:col-span-full" : "min-h-10"}
            disabled={pending}
          >
            {pending
              ? text.saving
              : locked
                ? text.retry
                : hidden
                  ? text.saveDraft
                  : articleHref
                    ? text.save
                    : text.publish}
          </Button>
          {saved && (
            <p
              role="status"
              className="text-center text-sm text-muted-foreground sm:col-span-2 lg:col-span-1"
            >
              {text.saved}
            </p>
          )}
        </div>
        {deleteAction && (
          <div className="border-t border-border p-4 lg:px-5">
            {deleteAction}
          </div>
        )}
      </div>
      {seoSettings}
    </aside>
  );
}
