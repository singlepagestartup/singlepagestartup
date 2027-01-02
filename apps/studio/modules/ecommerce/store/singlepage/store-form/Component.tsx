import { variant as formVariant, type IComponentProps } from "./interface";
import { useState } from "react";
import type { IStoreData } from "../../shared/store";
import {
  s,
  Actions,
  stack,
  split,
  pair,
  Panel,
  Locales,
  Choice,
  Text,
  slugify,
} from "../../../../shared/store-fields";
export function Component({
  en,
  data,
  companies,
  primaryId,
  onSave,
  onCancel,
}: IComponentProps) {
  const lang = en ? "en" : "ru";
  const [locale, setLocale] = useState(lang);
  const [texts, setTexts] = useState<IStoreData["translations"]>(
    data?.translations ?? {},
  );
  const [admin, setAdmin] = useState(data?.adminTitle ?? "");
  const [slug, setSlug] = useState(data?.company.slug ?? "");
  const [variant, setVariant] = useState(data?.variant ?? "default");
  const [accounts, setAccounts] = useState(
    data?.assignments ?? { bank: "", work: "" },
  );
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const title =
    texts[lang]?.title?.trim() ||
    texts[en ? "ru" : "en"]?.title?.trim() ||
    admin.trim();
  const address = slug.trim() || slugify(title);
  const text = texts[locale] ?? {};
  function patch(key: string, value: string) {
    setTexts({ ...texts, [locale]: { ...text, [key]: value } });
  }
  function dirty() {
    setError("");
    setSaved(false);
  }
  const other = companies.filter((c) => c.id !== data?.company.id);
  return (
    <form
      data-module="ecommerce"
      data-model="store"
      data-variant={formVariant}
      data-ds-block="ecommerce.store.store-form"
      data-id={data?.company.id}
      className={stack}
      onChange={dirty}
      onSubmit={(e) => {
        e.preventDefault();
        dirty();
        if (
          !title ||
          !address ||
          /[\\/?#\s]/.test(address) ||
          /^\.+$/.test(address)
        )
          return setError(
            en
              ? "Enter a valid company name and URL slug."
              : "Проверьте название и адрес компании.",
          );
        if (
          other.some(
            (c) =>
              c.slug.toLowerCase() === address.toLowerCase() ||
              c.title.toLowerCase() === title.toLowerCase(),
          )
        )
          return setError(
            en
              ? "That name or URL is already taken."
              : "Название или адрес уже заняты.",
          );
        if (
          variant === "primary" &&
          primaryId &&
          primaryId !== data?.company.id
        )
          return setError(
            en
              ? "Another store is already primary."
              : "Другой магазин уже выбран основным.",
          );
        onSave({
          title,
          adminTitle: admin.trim() || title,
          variant,
          slug: address,
          translations: texts,
          assignments: accounts,
        });
        setSaved(true);
      }}
    >
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={s.title}>
            {en ? "Company settings" : "Настройки магазина"}
          </h2>
          <nav
            aria-label={en ? "Company settings" : "Настройки компании"}
            className="flex gap-4 text-sm"
          >
            <a className="hover:underline" href="#company-profile">
              {en ? "Profile" : "Профиль"}
            </a>
            <a className="hover:underline" href="#company-accounts">
              {en ? "Accounts" : "Счета"}
            </a>
          </nav>
        </div>
      )}
      <div className={split}>
        <div id="company-profile" className="scroll-mt-24">
          <Panel
            title={en ? "Company profile" : "Профиль компании"}
            action={<Locales locale={locale} set={setLocale} />}
          >
            <Text
              label={en ? "Company name" : "Название компании"}
              value={text.title ?? ""}
              onChange={(v) => patch("title", v)}
            />
            <Text
              label={en ? "Short description" : "Краткое описание"}
              value={text.shortDescription ?? ""}
              onChange={(v) => patch("shortDescription", v)}
            />
            <Text
              area
              label={en ? "Description" : "Описание"}
              value={text.description ?? ""}
              onChange={(v) => patch("description", v)}
            />
          </Panel>
        </div>
        <div className={stack}>
          <Panel title={en ? "Store details" : "Данные магазина"}>
            <Text
              label={en ? "Internal name" : "Внутреннее название"}
              placeholder={title}
              value={admin}
              onChange={setAdmin}
            />
            <div className="grid gap-2">
              <Text
                label={en ? "Store URL slug" : "Адрес магазина"}
                value={slug}
                onChange={setSlug}
                placeholder={address}
              />
              <span className="break-all text-xs text-muted-foreground">
                /{lang}/ecommerce/stores/{address}
              </span>
            </div>
            <Choice
              label={en ? "Store variant" : "Вариант магазина"}
              options={[
                ["default", en ? "Standard" : "Обычный"],
                ["hidden", en ? "Hidden" : "Скрытый"],
                ["primary", en ? "Primary storefront" : "Основная витрина"],
                ["delivery", en ? "Delivery" : "Доставка"],
                ["service", en ? "Services" : "Услуги"],
                ["header-default", en ? "Header" : "В шапке"],
              ]}
              value={variant}
              onChange={(v) => {
                dirty();
                setVariant(v);
              }}
            />
          </Panel>
        </div>
      </div>
      <div id="company-accounts" className="scroll-mt-24">
        <Panel title={en ? "Accounts" : "Счета"}>
          <div className={pair}>
            {(["work", "bank"] as const).map((key) => (
              <Choice
                key={key}
                en={en}
                search
                label={
                  key === "work"
                    ? en
                      ? "Work payments"
                      : "Оплата работ"
                    : en
                      ? "Banking services"
                      : "Банковские услуги"
                }
                value={accounts[key]}
                onChange={(v) => {
                  dirty();
                  setAccounts({ ...accounts, [key]: v });
                }}
                options={[
                  ["", en ? "No account" : "Без назначения"],
                  [
                    "company",
                    (title || (en ? "Company" : "Компания")) + " · RUB",
                  ],
                  ...(key === "work"
                    ? [
                        [
                          "personal",
                          en ? "Personal · RUB" : "Личный · RUB",
                        ] as const,
                      ]
                    : []),
                ]}
              />
            ))}
          </div>
        </Panel>
      </div>
      <Actions
        en={en}
        error={error}
        message={
          saved ? (en ? "Settings saved." : "Настройки сохранены.") : undefined
        }
        onCancel={onCancel}
        disabled={!title}
        label={
          data
            ? en
              ? "Save changes"
              : "Сохранить изменения"
            : en
              ? "Create company"
              : "Создать компанию"
        }
      />
    </form>
  );
}
