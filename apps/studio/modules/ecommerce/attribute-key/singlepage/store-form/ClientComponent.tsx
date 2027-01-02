"use client";

import { variant, type IComponentProps } from "./interface";
import { useState } from "react";
import {
  Panel,
  pair,
  stack,
  Actions,
  Choice,
  uid,
} from "../../../../shared/store-fields";
import {
  info,
  replaceRecord,
  type AttributeKey,
} from "../../../store/shared/catalog";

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
}: IComponentProps) {
  const [item, set] = useState<AttributeKey>(
    () => initial ?? { ...info(uid()), type: "feature", field: "string" },
  );
  const [error, setError] = useState("");
  return (
    <div
      data-module="ecommerce"
      data-model="attribute-key"
      data-variant={variant}
      data-ds-block="ecommerce.attribute-key.store-form"
      data-id={initial?.id}
      className={stack}
    >
      <Identity
        en={en}
        item={item}
        patch={(v) => set({ ...item, ...v })}
        extra={["prefix", "suffix"]}
      />
      <Panel title={en ? "Value settings" : "Настройки значения"}>
        <div className={pair}>
          <Choice
            label={en ? "Key type" : "Тип ключа"}
            value={item.type}
            options={[
              ["feature", en ? "Feature" : "Свойство"],
              ["price", en ? "Price" : "Цена"],
              ["interval", en ? "Interval" : "Интервал"],
            ]}
            onChange={(v) => set({ ...item, type: v as AttributeKey["type"] })}
          />
          <Choice
            label={en ? "Value type" : "Тип значения"}
            value={item.field}
            options={[
              ["string", en ? "Text" : "Текст"],
              ["number", en ? "Number" : "Число"],
              ["boolean", en ? "Yes or no" : "Да или нет"],
              ["date", en ? "Date" : "Дата"],
              ["datetime", en ? "Date and time" : "Дата и время"],
              ["formula", en ? "Formula" : "Формула"],
            ]}
            onChange={(v) =>
              set({ ...item, field: v as AttributeKey["field"] })
            }
          />
        </div>
      </Panel>
      <Actions
        en={en}
        error={error}
        onCancel={onCancel}
        onSave={() => {
          const row = normalize(item);
          const issue = checkRecord(row, data.attributeKeys, en);
          if (issue) return setError(issue);
          if (
            initial &&
            initial.field !== row.field &&
            data.attributes.some((a) => a.keyId === initial.id)
          )
            return setError(
              en
                ? "This key already has values. Create a key for the new value type."
                : "У ключа есть значения. Для другого типа создайте новый ключ.",
            );
          onSave(
            { attributeKeys: replaceRecord(data.attributeKeys, row) },
            row.id,
          );
        }}
      />
    </div>
  );
}
