"use client";

import type { api } from "@sps/rbac/models/subject/sdk/client";
import { publicationProductLimit } from "@sps/rbac/models/subject/sdk/model";
import {
  Badge,
  Button,
  Checkbox,
  settingsFormStyles,
} from "@sps/shared-ui-shadcn";
import { memo, useId } from "react";
import { localizedTitle, publicationText } from "../dictionary";

interface IProductChoiceProps {
  language: string;
  selected: string[];
  query: ReturnType<typeof api.publicationProducts>;
  locked: boolean;
  onToggle: (productId: string) => void;
}

interface IProductOptionProps {
  productId: string;
  name: string;
  description?: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (productId: string) => void;
}

const ProductOption = memo(function ProductOption({
  productId,
  name,
  description,
  checked,
  disabled,
  onToggle,
}: IProductOptionProps) {
  const id = useId();
  return (
    <li>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-70 has-data-[state=checked]:border-primary/40 has-data-[state=checked]:bg-primary/5">
        <Checkbox
          className="mt-0.5"
          aria-labelledby={id}
          aria-describedby={description ? id + "-description" : undefined}
          checked={checked}
          disabled={disabled}
          onCheckedChange={() => onToggle(productId)}
        />
        <span className="grid min-w-0 gap-0.5">
          <span id={id} className="wrap-anywhere font-medium">
            {name}
          </span>
          {description && (
            <span
              id={id + "-description"}
              className="text-xs text-muted-foreground"
            >
              {description}
            </span>
          )}
        </span>
      </label>
    </li>
  );
});

export function ProductChoice({
  language,
  selected,
  query,
  locked,
  onToggle,
}: IProductChoiceProps) {
  const text = publicationText(language);
  const titleId = useId();
  const denied =
    query.error &&
    typeof query.error === "object" &&
    "status" in query.error &&
    [401, 403, 404].includes(Number(query.error.status));
  const products = denied ? undefined : query.data?.products;
  const productIds = new Set(products?.map(({ productId }) => productId));
  const unavailable = products
    ? selected.filter((id) => !productIds.has(id))
    : [];
  const atLimit = selected.length >= publicationProductLimit;
  const selectedIds = new Set(selected);

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="grid min-w-0 gap-3 border-t border-border pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={titleId} className="text-sm font-semibold">
          {text.linkedProducts}
        </h4>
        <Badge variant="secondary" role="status">
          {text.selectedProducts} {selected.length}
        </Badge>
      </div>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {text.productLoading}
        </p>
      )}
      {query.isError && (
        <div role="alert" className="grid justify-items-start gap-2 text-sm">
          {text.productLoadError}
          <Button
            type="button"
            variant="outline"
            className={settingsFormStyles.secondary}
            disabled={locked || query.isFetching}
            onClick={() => void query.refetch()}
          >
            {text.retry}
          </Button>
        </div>
      )}
      {products && !products.length && (
        <div className="grid gap-1 text-sm text-muted-foreground">
          <p>{text.noProducts}</p>
          <p>{text.manageProducts}</p>
        </div>
      )}
      {unavailable.length > 0 && (
        <p role="alert" className="text-sm text-destructive">
          {text.unavailableProducts}
        </p>
      )}
      {!!(products?.length || unavailable.length) && (
        <ul className="grid max-h-64 gap-2 overflow-auto px-1 py-1">
          {unavailable.map((productId) => (
            <ProductOption
              key={productId}
              productId={productId}
              name={`${text.unavailableProduct} (${productId.slice(-8)})`}
              checked
              disabled={locked}
              onToggle={onToggle}
            />
          ))}
          {products?.map((product) => (
            <ProductOption
              key={product.productId}
              productId={product.productId}
              name={localizedTitle(product.title, language) || product.slug}
              description={
                product.type === "subscription"
                  ? text.subscription
                  : text.oneOff
              }
              checked={selectedIds.has(product.productId)}
              disabled={
                locked || (atLimit && !selectedIds.has(product.productId))
              }
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
      {atLimit && (
        <p className="text-sm text-muted-foreground">
          {text.productLimit} {publicationProductLimit}
        </p>
      )}
    </div>
  );
}
