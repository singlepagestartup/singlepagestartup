"use client";

import type { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { articleAccessProductLimit } from "@sps/rbac/models/subject/sdk/model";
import {
  Badge,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  settingsFormStyles,
} from "@sps/shared-ui-shadcn";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
  type ISearchSelectQuery,
} from "@sps/shared-ui-shadcn/select";
import { useCallback, useId, useMemo, useState } from "react";
import { localizedTitle, articleEditorText } from "../dictionary";
import { variant } from "./interface";

interface IProductOption {
  id: string;
  name: string;
  type: string;
  keywords: string;
  stores: Map<string, string>;
}

interface IProductChoiceProps {
  language: string;
  selected: string[];
  query: ReturnType<
    typeof subjectApi.socialModuleProfileFindByIdBlogModuleArticleAccessProductFind
  >;
  locked: boolean;
  onToggle: (productId: string) => void;
}

export function ProductChoice({
  language,
  selected,
  query,
  locked,
  onToggle,
}: IProductChoiceProps) {
  const text = articleEditorText(language);
  const titleId = useId();
  const denied =
    query.error &&
    typeof query.error === "object" &&
    "status" in query.error &&
    [401, 403, 404].includes(Number(query.error.status));
  const context = denied ? undefined : query.data;
  const products = context?.products;
  const stores = context?.stores ?? [];
  const [filter, setFilter] = useState("all");
  const store =
    stores.find(({ id }) => id === filter) ??
    (stores.length === 1 ? stores[0] : undefined);
  const optionsById = useMemo(() => {
    const storeNames = new Map(
      context?.stores?.map(({ id, title, slug }) => [
        id,
        localizedTitle(title, language) || slug,
      ]),
    );
    const options = new Map<string, IProductOption>();
    for (const product of products ?? []) {
      const id = product.productId;
      const name = localizedTitle(product.title, language) || product.slug;
      const type =
        product.type === "subscription" ? text.subscription : text.oneOff;
      const option = options.get(id) ?? {
        id,
        name,
        type,
        keywords: [name, product.slug, type, ...Object.values(product.title)]
          .join(" ")
          .toLowerCase(),
        stores: new Map<string, string>(),
      };
      const storeName = storeNames.get(product.storeId);
      if (storeName) option.stores.set(product.storeId, storeName);
      options.set(id, option);
    }
    return options;
  }, [context?.stores, products, language, text.subscription, text.oneOff]);
  const options = [...optionsById.values()].filter(
    (item) => !store || item.stores.has(store.id),
  );
  const selectedOptions = products
    ? selected.map((id) => ({
        id,
        label:
          optionsById.get(id)?.name ??
          `${text.unavailableProduct} (${id.slice(-8)})`,
      }))
    : [];
  const hasUnavailable =
    products && selected.some((id) => !optionsById.has(id));
  const atLimit = selected.length >= articleAccessProductLimit;
  const changeSelection = useCallback(
    (items: ISearchSelectOption[]) => {
      const changedId =
        items.find(({ id }) => !selected.includes(id))?.id ??
        selected.find((id) => !items.some((item) => item.id === id));

      if (changedId) onToggle(changedId);
    },
    [onToggle, selected],
  );

  function getPage({ offset, limit, search }: ISearchSelectQuery) {
    const searchTerm = search.toLowerCase();
    const matches = options.filter(
      ({ keywords, stores }) =>
        keywords.includes(searchTerm) ||
        [...stores.values()].some((name) =>
          name.toLowerCase().includes(searchTerm),
        ),
    );

    return {
      items: matches
        .slice(offset, offset + limit)
        .map(({ id, name, type, stores }) => ({
          id,
          label: [name, type, ...(store ? [] : stores.values())].join(" · "),
        })),
      total: matches.length,
      loading: false,
      error: false,
      retry: () => {},
    };
  }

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
      {stores.length > 0 && (
        <div className="grid min-w-0 gap-1.5">
          <label htmlFor={titleId + "-store"} className="text-sm font-medium">
            {text.storeFilter}
          </label>
          <Select
            value={store?.id ?? "all"}
            onValueChange={setFilter}
            disabled={locked || stores.length === 1}
          >
            <SelectTrigger
              id={titleId + "-store"}
              className={
                settingsFormStyles.field + " min-w-0 [&>span]:truncate"
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {stores.length > 1 && (
                <SelectItem value="all">{text.allStores}</SelectItem>
              )}
              {stores.map((entry) => (
                <SelectItem
                  key={entry.id}
                  value={entry.id}
                  data-module="ecommerce"
                  data-model="store"
                  data-id={entry.id}
                  data-variant={variant}
                >
                  {localizedTitle(entry.title, language) || entry.slug}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {hasUnavailable && (
        <p role="alert" className="text-sm text-destructive">
          {text.unavailableProducts}
        </p>
      )}
      {products && (
        <SearchMultiSelect
          label={text.chooseProducts}
          searchLabel={text.searchProducts}
          language={language}
          selected={selectedOptions}
          disabled={locked}
          maxSelected={articleAccessProductLimit}
          onChange={changeSelection}
          renderSelected={({ id, label }) => (
            <span
              className="truncate"
              title={label}
              data-module="ecommerce"
              data-model="product"
              data-id={id}
              data-variant={variant}
            >
              {label}
            </span>
          )}
          usePage={getPage}
        />
      )}
      {atLimit && (
        <p className="text-sm text-muted-foreground">
          {text.productLimit} {articleAccessProductLimit}
        </p>
      )}
    </div>
  );
}
