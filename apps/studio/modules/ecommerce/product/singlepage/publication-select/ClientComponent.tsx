"use client";

import { variant, type IComponentProps } from "./interface";
import { useId, useState } from "react";
import { Badge } from "@sps/shared-ui-shadcn/badge";

import { SearchMultiSelect } from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import { Component as Store } from "../../../store";
import { stores } from "../../../store/shared/publication";
import { accessText } from "../../shared/access";
export function Component({
  language,
  products,
  selected,
  onChange,
}: IComponentProps) {
  const text = accessText(language);
  const titleId = useId();
  const [store, setStore] = useState("all");
  const unavailable = selected.some(
    (item) => !products.some((option) => option.id === item.id),
  );
  const options = products
    .filter((item) => store === "all" || item.store === store)
    .map((item) => {
      const storeName =
        stores.find((entry) => entry.id === item.store)?.[language] ?? "";
      return {
        id: item.id,
        label: [item.label, item.type, store === "all" ? storeName : ""]
          .filter(Boolean)
          .join(" · "),
        search: [item.label, item.type, storeName].join(" ").toLowerCase(),
      };
    });

  return (
    <div
      data-module="ecommerce"
      data-model="product"
      data-variant={variant}
      data-ds-block="ecommerce.product.publication-select"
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
      <Store
        variant="publication-filter"
        language={language}
        stores={stores}
        value={store}
        onChange={setStore}
      />
      {unavailable && (
        <p role="alert" className="text-sm text-destructive">
          {text.unavailableProducts}
        </p>
      )}
      <SearchMultiSelect
        label={text.chooseProducts}
        searchLabel={text.searchProducts}
        language={language}
        selected={selected}
        maxSelected={100}
        onChange={(items) =>
          onChange(
            items.map(({ id, label }) => ({
              id,
              label: products.find((item) => item.id === id)?.label ?? label,
            })),
          )
        }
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
        usePage={({ offset, limit, search }) => {
          const matches = options.filter((item) =>
            item.search.includes(search.toLowerCase()),
          );
          return {
            items: matches.slice(offset, offset + limit),
            total: matches.length,
            loading: false,
            error: false,
            retry: () => {},
          };
        }}
      />
    </div>
  );
}
