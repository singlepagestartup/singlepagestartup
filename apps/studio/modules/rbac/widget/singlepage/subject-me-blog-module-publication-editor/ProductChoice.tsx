"use client";
import { useId, useState } from "react";
import { Badge } from "@sps/shared-ui-shadcn/badge";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import {
  SearchMultiSelect,
  type ISearchSelectOption,
} from "@sps/shared-ui-shadcn/select/SearchMultiSelect";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@sps/shared-ui-shadcn/select/primitives";
import { variant, type TLocale } from "./interface";
import { publicationText } from "./labels";

const stores = [
  { id: "design", en: "Design studio", ru: "Дизайн-студия" },
  { id: "editorial", en: "Editorial office", ru: "Редакция" },
];

export function accessProducts(
  language: TLocale,
  additional: ISearchSelectOption[],
) {
  const en = language === "en";
  const text = publicationText(language);
  return [
    {
      id: "design-practice",
      store: "design",
      label: en ? "Design practice" : "Практика дизайна",
      type: text.subscription,
    },
    {
      id: "editing-guide",
      store: "editorial",
      label: en ? "Editing guide" : "Руководство по редактуре",
      type: text.oneOff,
    },
    {
      id: "studio-pass",
      store: "design",
      label: en ? "Studio pass" : "Абонемент студии",
      type: text.subscription,
    },
    ...additional.map((item) => ({
      ...item,
      store: "editorial",
      type: text.oneOff,
    })),
  ];
}

interface IProductChoiceProps {
  language: TLocale;
  products: ReturnType<typeof accessProducts>;
  selected: ISearchSelectOption[];
  onChange: (selection: ISearchSelectOption[]) => void;
}

export function ProductChoice({
  language,
  products,
  selected,
  onChange,
}: IProductChoiceProps) {
  const text = publicationText(language);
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
      <div className="grid min-w-0 gap-1.5">
        <label htmlFor={titleId + "-store"} className="text-sm font-medium">
          {text.storeFilter}
        </label>
        <Select value={store} onValueChange={setStore}>
          <SelectTrigger
            id={titleId + "-store"}
            className={settingsFormStyles.field + " min-w-0 [&>span]:truncate"}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{text.allStores}</SelectItem>
            {stores.map((entry) => (
              <SelectItem
                key={entry.id}
                value={entry.id}
                data-module="ecommerce"
                data-model="store"
                data-id={entry.id}
                data-variant={variant}
              >
                {entry[language]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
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
