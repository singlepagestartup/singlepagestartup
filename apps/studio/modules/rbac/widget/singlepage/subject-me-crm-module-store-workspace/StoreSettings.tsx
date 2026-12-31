import { useState } from "react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import type { IStoreProps } from "./store";

const choices = [
  ["default", "Обычный", "Standard"],
  ["hidden", "Скрытый", "Hidden"],
  ["delivery", "Доставка", "Delivery"],
  ["service", "Услуги", "Services"],
] as const;
const field = "grid min-w-0 content-start gap-2 text-sm font-medium";

export function StoreSettings({ data, en, update }: IStoreProps) {
  const [tab, setTab] = useState<"general" | "work" | "bank">("general");
  const [saved, setSaved] = useState(false);
  const [slug, setSlug] = useState(data.company.slug);
  const [error, setError] = useState("");
  const tabs = [
    ["general", en ? "General" : "Основные"],
    ["work", en ? "Work payments" : "Оплата работ"],
    ["bank", en ? "Banking services" : "Банковские услуги"],
  ] as const;
  const [locale, setLocale] = useState(en ? "en" : "ru");
  const current = en ? "en" : "ru";
  const [texts, setTexts] = useState(data.translations);
  const text = texts[locale] ?? {};
  const result = saved && (
    <p role="status" className="text-sm font-medium">
      {en ? "Settings saved." : "Настройки сохранены."}
    </p>
  );
  return (
    <div className="grid min-w-0 gap-4">
      <nav
        aria-label={en ? "Company settings" : "Настройки компании"}
        className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-muted p-1"
      >
        {tabs.map(([key, title]) => (
          <button
            type="button"
            className="min-h-10 cursor-pointer rounded-lg px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-xs"
            key={key}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => {
              setTab(key);
              setSaved(false);
            }}
          >
            {title}
          </button>
        ))}
      </nav>
      <form
        hidden={tab !== "general"}
        className={styles.panel}
        onChange={() => {
          setSaved(false);
          setError("");
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const adminTitle = String(form.get("adminTitle")).trim();
          if (
            !adminTitle ||
            !slug.trim() ||
            [".", ".."].includes(slug.trim()) ||
            /[\\/]/.test(slug)
          ) {
            setError(
              en
                ? "Enter an internal name and a valid store slug."
                : "Укажите внутреннее название и адрес магазина без косых черт.",
            );
            return;
          }
          const title = texts[current]?.title?.trim() || adminTitle;
          update({
            company: { ...data.company, slug: slug.trim(), title },
            adminTitle,
            variant: String(form.get("variant")),
            translations: texts,
            crm: { ...data.crm, shops: [{ id: data.company.id, title }] },
          });
          setSaved(true);
        }}
      >
        <h2 className={styles.title}>
          {en ? "Store settings" : "Настройки магазина"}
        </h2>
        <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
          <label className={field}>
            {en ? "Internal name" : "Внутреннее название"}
            <input
              name="adminTitle"
              required
              className={styles.field}
              defaultValue={data.adminTitle}
            />
          </label>
          <label className={field}>
            {en ? "Store type" : "Тип магазина"}
            <select
              name="variant"
              className={styles.field}
              defaultValue={data.variant}
            >
              {choices.map(([value, ru, english]) => (
                <option key={value} value={value}>
                  {en ? english : ru}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            {en ? "Store URL slug" : "Адрес магазина"}
            <input
              aria-label={en ? "Store URL slug" : "Адрес магазина"}
              required
              className={styles.field}
              value={slug}
              onChange={(event) => setSlug(event.currentTarget.value)}
            />
            <span className="break-all text-xs font-normal text-muted-foreground">
              /{current}/ecommerce/stores/{encodeURIComponent(slug.trim())}
            </span>
          </label>
        </div>
        <div className="mt-6 grid min-w-0 gap-4 border-t border-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold">
              {en ? "Store content" : "Тексты магазина"}
            </h3>
            <div
              className="flex gap-2"
              role="group"
              aria-label={en ? "Content language" : "Язык текстов"}
            >
              {["ru", "en"].map((code) => (
                <button
                  key={code}
                  type="button"
                  className="min-h-10 cursor-pointer rounded-lg px-3 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
                  aria-pressed={locale === code}
                  onClick={() => setLocale(code)}
                >
                  {code === "ru" ? "Русский" : "English"}
                </button>
              ))}
            </div>
          </div>
          <label className={field}>
            {en ? "Name" : "Название"}
            <input
              className={styles.field}
              value={text.title ?? ""}
              onChange={(event) =>
                setTexts({
                  ...texts,
                  [locale]: { ...text, title: event.currentTarget.value },
                })
              }
            />
          </label>
          <label className={field}>
            {en ? "Short description" : "Краткое описание"}
            <input
              className={styles.field}
              value={text.shortDescription ?? ""}
              onChange={(event) =>
                setTexts({
                  ...texts,
                  [locale]: {
                    ...text,
                    shortDescription: event.currentTarget.value,
                  },
                })
              }
            />
          </label>
          <label className={field}>
            {en ? "Description" : "Описание"}
            <textarea
              className={styles.textarea}
              value={text.description ?? ""}
              onChange={(event) =>
                setTexts({
                  ...texts,
                  [locale]: { ...text, description: event.currentTarget.value },
                })
              }
            />
          </label>
        </div>
        <div className={styles.actions}>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {result}
          <button className={styles.primary} type="submit">
            {en ? "Save changes" : "Сохранить изменения"}
          </button>
        </div>
      </form>
      {tab !== "general" && (
        <form
          key={tab}
          className={styles.panel + " grid gap-5"}
          onChange={() => setSaved(false)}
          onSubmit={(event) => {
            event.preventDefault();
            update({
              assignments: {
                ...data.assignments,
                [tab]: String(new FormData(event.currentTarget).get("account")),
              },
            });
            setSaved(true);
          }}
        >
          <h2 className={styles.title}>
            {tab === "bank"
              ? en
                ? "Assign a bank account"
                : "Назначить банковский счёт"
              : en
                ? "Connect an existing account"
                : "Подключить существующий счёт"}
          </h2>
          <label className={field}>
            {en ? "Accounts to connect" : "Счета для подключения"}
            <select
              name="account"
              className={styles.field}
              defaultValue={data.assignments[tab]}
            >
              <option value="">{en ? "No account" : "Без назначения"}</option>
              <option value="company">{data.company.title} · RUB</option>
              {tab === "work" && (
                <option value="personal">
                  {en ? "Personal" : "Личный"} · RUB
                </option>
              )}
            </select>
          </label>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {result}
            <button className={styles.primary} type="submit">
              {en ? "Save changes" : "Сохранить изменения"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
