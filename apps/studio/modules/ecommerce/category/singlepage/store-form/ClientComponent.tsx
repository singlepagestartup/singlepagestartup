"use client";

import { variant, type IComponentProps } from "./interface";
import { useState } from "react";
import {
  Text,
  Panel,
  stack,
  Actions,
  Photos,
  Relations,
  uid,
} from "../../../../shared/store-fields";
import {
  info,
  replaceRecord,
  type Category,
} from "../../../store/shared/catalog";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";

import {
  Identity,
  checkRecord,
  normalize,
} from "../../../store/shared/Records";
export function Component({
  en,
  data,
  onSave,
  onCancel,
  initial,
  offers = [],
}: IComponentProps) {
  const [item, set] = useState<Category>(
    () => initial ?? { ...info(uid()), photos: [], widgets: [], className: "" },
  );
  const [ids, setIds] = useState(() =>
    offers.filter((x) => x.categoryIds.includes(item.id)).map((x) => x.id),
  );
  const [error, setError] = useState("");
  const patch = (change: Partial<Category>) => set({ ...item, ...change });
  return (
    <div
      data-module="ecommerce"
      data-model="category"
      data-variant={variant}
      data-ds-block="ecommerce.category.store-form"
      data-id={initial?.id}
      className={stack}
    >
      <Identity
        item={item}
        patch={patch}
        extra={["subtitle", "description"]}
        en={en}
      />
      <Panel title={en ? "Category images" : "Изображения категории"}>
        <Photos
          en={en}
          value={item.photos}
          onChange={(photos) => patch({ photos })}
        />
      </Panel>
      <Panel title={en ? "Catalog" : "Каталог"}>
        {!!offers.length && (
          <Relations
            en={en}
            label={en ? "Offers" : "Предложения"}
            options={offers.map((x) => [x.id, x.title])}
            value={ids}
            onChange={setIds}
          />
        )}
        <Text
          label={en ? "CSS class" : "CSS-класс"}
          value={item.className}
          onChange={(className) => patch({ className })}
        />
      </Panel>
      <WebsiteBuilderModuleWidget
        variant="store-editor"
        value={item.widgets}
        en={en}
        onChange={(widgets) => patch({ widgets })}
      />
      <Actions
        en={en}
        error={error}
        onCancel={onCancel}
        onSave={() => {
          const row = normalize(item);
          const issue = checkRecord(row, data.categories, en);
          if (issue) return setError(issue);
          onSave(
            { categories: replaceRecord(data.categories, row) },
            row.id,
            ids,
          );
        }}
      />
    </div>
  );
}
