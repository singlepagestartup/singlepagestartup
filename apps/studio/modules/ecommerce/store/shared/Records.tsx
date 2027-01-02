import { useState } from "react";
import {
  Text,
  Panel,
  Locales,
  pair,
  Choice,
  slugify,
} from "../../../shared/store-fields";
import { type RecordInfo, type Labels } from "./catalog";
import type { IStoreData } from "./store";

export function Identity({
  item,
  patch,
  en,
  extra = [],
}: {
  item: RecordInfo;
  patch: (value: Partial<RecordInfo>) => void;
  en: boolean;
  extra?: (keyof Labels)[];
}) {
  const primary = en ? "en" : "ru";
  const [locale, set] = useState(primary);
  const labels = {
    title: en ? "Name" : "Название",
    description: en ? "Description" : "Описание",
    subtitle: en ? "Subtitle" : "Подзаголовок",
    shortDescription: en ? "Short description" : "Краткое описание",
    prefix: en ? "Prefix" : "Префикс",
    suffix: en ? "Suffix" : "Суффикс",
  };
  const text =
    locale === primary ? item : (item.translations[locale] ?? { title: "" });
  return (
    <Panel
      title={en ? "General information" : "Основное"}
      action={<Locales locale={locale} set={set} />}
    >
      {(["title", ...extra] as const).map((key) => (
        <Text
          key={key}
          area={key === "description"}
          label={labels[key]}
          value={text[key] ?? ""}
          onChange={(v) =>
            patch(
              locale === primary
                ? { [key]: v }
                : {
                    translations: {
                      ...item.translations,
                      [locale]: { ...text, [key]: v },
                    },
                  },
            )
          }
        />
      ))}
      <div className={pair}>
        <Text
          label={en ? "Internal name" : "Внутреннее название"}
          value={item.adminTitle}
          placeholder={item.title}
          onChange={(adminTitle) => patch({ adminTitle })}
        />
        <Text
          label={en ? "URL slug" : "Адрес"}
          placeholder={slugify(item.title)}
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
  );
}
export function normalize<T extends RecordInfo>(item: T): T {
  const title =
    item.title.trim() ||
    Object.values(item.translations)
      .find((t) => t.title?.trim())
      ?.title.trim() ||
    "";
  return {
    ...item,
    title,
    adminTitle: item.adminTitle.trim() || title,
    slug: item.slug.trim() || slugify(title),
  };
}
export function checkRecord(item: RecordInfo, all: RecordInfo[], en: boolean) {
  if (
    !item.title ||
    !item.slug ||
    /[\s/?#\\]/.test(item.slug) ||
    /^\.+$/.test(item.slug)
  )
    return en
      ? "Enter a name and a valid URL slug."
      : "Введите название и корректный адрес.";
  if (
    all.some(
      (x) =>
        x.id !== item.id && x.slug.toLowerCase() === item.slug.toLowerCase(),
    )
  )
    return en ? "That URL is already taken." : "Адрес уже занят.";
  return "";
}
export type Directory = "categories" | "attributes" | "attributeKeys";
export const labels = (en: boolean) => ({
  categories: en ? "Categories" : "Категории",
  attributes: en ? "Attributes" : "Атрибуты",
  attributeKeys: en ? "Attribute keys" : "Ключи атрибутов",
});
type Data = Pick<IStoreData, "attributes" | "attributeKeys" | "categories">;
export interface CatalogFormProps {
  en: boolean;
  data: Data;
  onSave: (change: Partial<Data>, id: string, products?: string[]) => void;
  onCancel: () => void;
}
