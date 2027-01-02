"use client";

import { variant, type IComponentProps } from "./interface";
import { Component as AttributeKey } from "../../../attribute-key";
import { useState } from "react";
import {
  Text,
  Panel,
  Locales,
  pair,
  stack,
  Actions,
  Choice,
  slugify,
  uid,
  Add,
} from "../../../../shared/store-fields";
import {
  currencies,
  describe,
  replaceRecord,
  type Attribute,
} from "../../../store/shared/catalog";

export function Component({
  en,
  data,
  onSave,
  onCancel,
  initial,
}: IComponentProps) {
  const [keys, setKeys] = useState(data.attributeKeys);
  const [creating, create] = useState(!keys.length);
  const [item, set] = useState<Attribute>(
    () =>
      initial ?? {
        id: uid(),
        slug: "",
        keyId: "",
        variant: "default",
        adminTitle: "",
        value: "",
        currency: "",
        translations: {},
      },
  );
  const [locale, setLocale] = useState(
    initial &&
      !initial.translations[en ? "en" : "ru"] &&
      initial.translations[en ? "ru" : "en"]
      ? en
        ? "ru"
        : "en"
      : en
        ? "en"
        : "ru",
  );
  const [error, setError] = useState("");
  const key = keys.find((k) => k.id === item.keyId);
  function patch(change: Partial<Attribute>) {
    set({ ...item, ...change });
  }
  function select(id: string, list = keys) {
    setLocale(en ? "en" : "ru");
    patch({
      keyId: id,
      value: list.find((k) => k.id === id)?.field === "boolean" ? "false" : "",
      translations: {},
      currency: "",
    });
  }
  if (creating)
    return (
      <AttributeKey
        variant="store-form"
        data={{ ...data, attributeKeys: keys }}
        en={en}
        onSave={({ attributeKeys }, id) => {
          if (attributeKeys) {
            setKeys(attributeKeys);
            select(id, attributeKeys);
          }
          create(false);
        }}
        onCancel={() => (keys.length ? create(false) : onCancel())}
      />
    );
  return (
    <div
      data-module="ecommerce"
      data-model="attribute"
      data-variant={variant}
      data-ds-block="ecommerce.attribute.store-form"
      data-id={initial?.id}
      className={stack}
    >
      <Panel
        title={en ? "Attribute" : "Атрибут"}
        action={
          <Add
            label={en ? "New key" : "Создать ключ"}
            click={() => create(true)}
          />
        }
      >
        <AttributeKey
          variant="store-select"
          en={en}
          items={keys}
          value={item.keyId}
          onChange={(id) => {
            if (id !== item.keyId) select(id);
          }}
        />
        {key && (
          <>
            {key.field === "boolean" ? (
              <Choice
                label={key.title}
                options={[
                  ["true", en ? "Yes" : "Да"],
                  ["false", en ? "No" : "Нет"],
                ]}
                value={item.value}
                onChange={(value) => patch({ value })}
              />
            ) : key.field === "string" ? (
              <>
                <Locales locale={locale} set={setLocale} />
                <Text
                  label={key.title}
                  value={item.translations[locale] ?? ""}
                  onChange={(v) =>
                    patch({
                      translations: { ...item.translations, [locale]: v },
                    })
                  }
                />
              </>
            ) : (
              <Text
                label={[key.title, key.suffix].filter(Boolean).join(" · ")}
                type={
                  key.field === "datetime"
                    ? "datetime-local"
                    : key.field === "formula"
                      ? "text"
                      : key.field
                }
                step="any"
                value={item.value}
                onChange={(value) => patch({ value })}
              />
            )}
            {(key.type === "price" || key.field === "number") && (
              <Choice
                label={en ? "Currency" : "Валюта"}
                value={item.currency}
                options={[["", en ? "None" : "Без валюты"], ...currencies]}
                onChange={(currency) => patch({ currency })}
              />
            )}
          </>
        )}
        <div className={pair}>
          <Text
            label={en ? "Internal name" : "Внутреннее название"}
            value={item.adminTitle}
            onChange={(adminTitle) => patch({ adminTitle })}
          />
          <Text
            label={en ? "URL slug" : "Адрес"}
            value={item.slug}
            onChange={(slug) => patch({ slug })}
          />
        </div>
        <Choice
          label={en ? "Visibility" : "Видимость"}
          value={item.variant}
          options={[
            ["default", en ? "Visible" : "Показывать"],
            ["hidden", en ? "Hidden" : "Скрыть"],
          ]}
          onChange={(variant) => patch({ variant })}
        />
      </Panel>
      <Actions
        en={en}
        error={error}
        onCancel={onCancel}
        onSave={() => {
          const value =
            key?.field === "string"
              ? (
                  item.translations[en ? "en" : "ru"] ||
                  item.translations[en ? "ru" : "en"] ||
                  ""
                ).trim()
              : item.value.trim();
          if (!key || !value)
            return setError(
              en
                ? "Choose a key and enter its value."
                : "Выберите ключ и укажите значение.",
            );
          const slug = item.slug.trim() || slugify(key.slug + "-" + value);
          if (
            /[\s/?#\\]/.test(slug) ||
            data.attributes.some((a) => a.slug === slug && a.id !== item.id)
          )
            return setError(
              en ? "Choose a unique URL slug." : "Укажите уникальный адрес.",
            );
          const row = {
            ...item,
            value,
            slug,
            adminTitle:
              item.adminTitle.trim() ||
              key.title + " · " + describe({ ...item, value }, key, en),
          };
          onSave(
            {
              attributeKeys: keys,
              attributes: replaceRecord(data.attributes, row),
            },
            row.id,
          );
        }}
      />
    </div>
  );
}
