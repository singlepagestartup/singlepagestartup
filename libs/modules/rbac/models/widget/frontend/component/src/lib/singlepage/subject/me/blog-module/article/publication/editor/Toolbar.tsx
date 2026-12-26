"use client";

import type { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IPublicationProfile } from "@sps/rbac/models/subject/sdk/model";
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RadioGroup,
  RadioGroupItem,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";
import { ArrowLeft, ChevronDown, Eye, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { localizedTitle, publicationText } from "../dictionary";
import { variant } from "./interface";
import { ProductChoice } from "./ProductChoice";

export type TArticleAccess = "public" | "private" | "paid";

const accessChoices = ["public", "private", "paid"] as const;

interface IToolbarProps {
  language: string;
  profile: IPublicationProfile;
  workspaceHref: string;
  access: TArticleAccess;
  hasPrivateAttachments: boolean;
  publicAccessBlocked: boolean;
  productIds: string[];
  productQuery: ReturnType<typeof subjectApi.publicationProducts>;
  hasDetail: boolean;
  locked: boolean;
  pending: boolean;
  preview: boolean;
  onAccessChange: (access: TArticleAccess) => void;
  onToggleProduct: (productId: string) => void;
  onTogglePreview: () => void;
}

export function Toolbar({
  language,
  profile,
  workspaceHref,
  access,
  hasPrivateAttachments,
  publicAccessBlocked,
  productIds,
  productQuery,
  hasDetail,
  locked,
  pending,
  preview,
  onAccessChange,
  onToggleProduct,
  onTogglePreview,
}: IToolbarProps) {
  const text = publicationText(language);
  const accessGroup = useId();
  const accessHelp = useId();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Button asChild size="sm" variant="ghost" className="w-auto gap-2 px-2">
          <Link href={workspaceHref}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            {text.myPublications}
          </Link>
        </Button>
        <span
          data-module="social"
          data-model="profile"
          data-id={profile.id}
          data-variant={variant}
          className="min-w-0 break-all border-s border-border ps-3 text-sm text-muted-foreground"
        >
          {localizedTitle(profile.title, language) || profile.id}
        </span>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <TabsList aria-label={text.translation} className="h-10">
          <TabsTrigger value="ru" disabled={locked}>
            {text.russian}
          </TabsTrigger>
          <TabsTrigger value="en" disabled={locked}>
            {text.english}
          </TabsTrigger>
        </TabsList>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="w-60 max-w-full justify-between gap-2"
              aria-label={text.access}
              aria-describedby={accessGroup + "-value"}
              disabled={locked}
            >
              <LockKeyhole aria-hidden="true" className="size-4" />
              <span id={accessGroup + "-value"}>{text[access]}</span>
              <ChevronDown aria-hidden="true" className="size-3" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            aria-labelledby={accessGroup}
            sideOffset={8}
            collisionPadding={12}
            className="grid max-h-[var(--radix-popover-content-available-height)] w-96 max-w-[calc(100vw-1.5rem)] gap-4 overflow-y-auto overscroll-contain rounded-2xl"
          >
            <h3 id={accessGroup} className="text-sm font-semibold">
              {text.access}
            </h3>
            <RadioGroup
              aria-labelledby={accessGroup}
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
                    className="flex min-h-9 cursor-pointer items-start gap-3 rounded-lg px-1 py-1 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-70"
                  >
                    <RadioGroupItem
                      className="mt-1"
                      value={choice}
                      disabled={blocked}
                      aria-labelledby={id}
                      aria-describedby={blocked ? accessHelp : id + "-help"}
                    />
                    <span className="grid gap-1">
                      <span id={id} className="font-medium">
                        {text[choice]}
                      </span>
                      <span id={id + "-help"} className="text-muted-foreground">
                        {text[`${choice}Help`]}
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
            {publicAccessBlocked && (
              <p id={accessHelp} className="text-sm text-muted-foreground">
                {hasPrivateAttachments
                  ? text.existingProtected
                  : text.pendingProtected}
              </p>
            )}
          </PopoverContent>
        </Popover>
        <Button
          type="button"
          variant="outline"
          className="w-auto gap-2"
          aria-pressed={preview}
          disabled={locked}
          onClick={onTogglePreview}
        >
          <Eye aria-hidden="true" className="size-4" />
          {preview ? text.returnToEditor : text.previewArticle}
        </Button>
        <Button type="submit" className="w-auto" disabled={pending}>
          {pending
            ? text.saving
            : locked
              ? text.retry
              : hasDetail
                ? text.save
                : text.publish}
        </Button>
      </div>
    </div>
  );
}
