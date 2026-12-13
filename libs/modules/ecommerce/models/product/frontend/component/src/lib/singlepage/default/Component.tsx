import { memo } from "react";
import type { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as Gallery } from "../gallery";
import { Component as Attributes } from "./Attributes";
import Link from "next/link";
import { internationalization } from "@sps/shared-configuration";
import { richTextToPlainText, saveLanguageContext } from "@sps/shared-utils";
import { storefrontProductPath } from "@sps/ecommerce/models/product/sdk/model";
export const Component = memo(function ProductCard(
  props: IComponentPropsExtended,
) {
  const href = saveLanguageContext(
    `${storefrontProductPath}/${props.data.slug}`,
    props.language,
    internationalization.languages,
  );
  const shortDescription = richTextToPlainText(
    props.data.shortDescription?.[props.language],
  );
  return (
    <article
      data-module="ecommerce"
      data-model="product"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border border-border bg-card text-foreground",
        props.className,
      )}
    >
      <div className="p-3 pb-0">
        <Gallery
          isServer={props.isServer}
          variant="gallery"
          includeAllMedia
          dataSource="props"
          data={props.data}
          language={props.language}
        />
      </div>
      <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
        {props.topSlot}
        <div className="space-y-3">
          <h3 className="text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
            <Link
              href={href}
              className="rounded focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              {props.data.title?.[props.language] || props.data.slug}
            </Link>
          </h3>
          {shortDescription && (
            <p className="whitespace-pre-line text-sm leading-6 text-muted-foreground">
              {shortDescription}
            </p>
          )}
        </div>
        {props.priceSlot}
        <Attributes
          hidePrice={props.priceSlot != null}
          isServer={props.isServer}
          data={props.data}
          language={props.language}
        />
        {props.middleSlot}
        <div className="mt-auto grid gap-3 border-t border-border pt-5">
          {props.children}
        </div>
        {props.bottomSlot}
      </div>
    </article>
  );
});
