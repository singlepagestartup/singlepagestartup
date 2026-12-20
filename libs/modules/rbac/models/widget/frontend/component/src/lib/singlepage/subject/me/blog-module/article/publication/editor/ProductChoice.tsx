"use client";

import type { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { publicationProductLimit } from "@sps/rbac/models/subject/sdk/model";
import { Badge, Button, settingsFormStyles } from "@sps/shared-ui-shadcn";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
  type ISearchSelectQuery,
} from "@sps/shared-ui-shadcn/select";
import { useCallback, useId } from "react";
import { localizedTitle, publicationText } from "../dictionary";

interface IProductChoiceProps {
  language: string;
  selected: string[];
  query: ReturnType<typeof subjectApi.publicationProducts>;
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
  const text = publicationText(language);
  const titleId = useId();
  const denied =
    query.error &&
    typeof query.error === "object" &&
    "status" in query.error &&
    [401, 403, 404].includes(Number(query.error.status));
  const products = denied ? undefined : query.data?.products;
  const options = (products ?? []).map((product) => {
    const name = localizedTitle(product.title, language) || product.slug;
    const type =
      product.type === "subscription" ? text.subscription : text.oneOff;

    return {
      id: product.productId,
      name,
      label: `${name} · ${type}`,
      keywords: [name, product.slug, type, ...Object.values(product.title)]
        .join(" ")
        .toLowerCase(),
    };
  });
  const optionsById = new Map(options.map((option) => [option.id, option]));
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
  const atLimit = selected.length >= publicationProductLimit;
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
    const matches = options.filter(({ keywords }) =>
      keywords.includes(searchTerm),
    );

    return {
      items: matches.slice(offset, offset + limit),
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
      {products && !products.length && (
        <div className="grid gap-1 text-sm text-muted-foreground">
          <p>{text.noProducts}</p>
          <p>{text.manageProducts}</p>
        </div>
      )}
      {hasUnavailable && (
        <p role="alert" className="text-sm text-destructive">
          {text.unavailableProducts}
        </p>
      )}
      {!!(options.length || selectedOptions.length) && (
        <SearchMultiSelect
          label={text.chooseProducts}
          searchLabel={text.searchProducts}
          language={language}
          selected={selectedOptions}
          disabled={locked}
          maxSelected={publicationProductLimit}
          onChange={changeSelection}
          renderSelected={({ label }) => (
            <span className="truncate" title={label}>
              {label}
            </span>
          )}
          usePage={getPage}
        />
      )}
      {atLimit && (
        <p className="text-sm text-muted-foreground">
          {text.productLimit} {publicationProductLimit}
        </p>
      )}
    </div>
  );
}
