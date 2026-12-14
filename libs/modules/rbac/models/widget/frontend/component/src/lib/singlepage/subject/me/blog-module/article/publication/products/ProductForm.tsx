"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationProductCreateSchema,
  type IPublicationProduct,
  type IPublicationProductCreateInput,
  type IPublicationProductsContext,
} from "@sps/rbac/models/subject/sdk/model";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { localizedTitle, publicationText } from "../dictionary";

interface IProductFormProps {
  language: string;
  subjectId: string;
  socialModuleProfileId: string;
  context: IPublicationProductsContext;
  refresh: () => void;
  refreshing: boolean;
  onCreated?: (product: IPublicationProduct) => void;
}

export function ProductForm(props: IProductFormProps) {
  const { language, subjectId, socialModuleProfileId, context, onCreated } =
    props;
  const text = publicationText(language);
  const titleId = useId();
  const priceErrorId = useId();
  const [type, setType] = useState<"one_off" | "subscription">("one_off");
  const [currency, setCurrency] = useState("");
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState<IPublicationProductCreateInput>();
  const [error, setError] = useState<"price" | "save" | "unknown">();
  const [created, setCreated] = useState(false);
  const saving = useRef(false);
  const selectedCurrency =
    context.currencies.find(({ id }) => id === currency) ??
    (context.currencies.length === 1 ? context.currencies[0] : undefined);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const locale = language === "ru" ? "ru" : "en";
    const title = String(fields.get("title") ?? "").trim();
    const description = String(fields.get("description") ?? "").trim();
    const amount = String(fields.get("amount") ?? "")
      .trim()
      .replace(",", ".");
    const currencyId = selectedCurrency?.id ?? "";
    const storeId = String(fields.get("storeId") ?? "");
    const interval = fields.get("interval");
    if (!attempt) {
      const decimalDigits = amount.split(".")[1]?.length ?? 0;
      if (
        !/^(0|[1-9]\d*)(\.\d{1,8})?$/.test(amount) ||
        amount.length > 26 ||
        !/[1-9]/.test(amount) ||
        decimalDigits > (selectedCurrency?.minorUnitDigits ?? 0)
      ) {
        setError("price");
        return;
      }
      if (!title || !storeId || !currencyId) {
        setError("save");
        return;
      }
    }

    const common = {
      requestId: crypto.randomUUID(),
      storeId,
      title: { [locale]: title },
      description: description ? { [locale]: description } : undefined,
      currencyId,
      amount,
    };
    const data: IPublicationProductCreateInput =
      attempt ??
      (type === "subscription"
        ? {
            ...common,
            type,
            interval:
              interval === "week" || interval === "year" ? interval : "month",
          }
        : { ...common, type });
    const validated = publicationProductCreateSchema.safeParse(data);
    if (!validated.success) {
      setError("save");
      return;
    }
    saving.current = true;
    setAttempt(validated.data);
    setPending(true);
    setError(undefined);
    setCreated(false);
    try {
      const product = await api.createPublicationProduct({
        id: subjectId,
        socialModuleProfileId,
        data: validated.data,
      });
      form.reset();
      setType("one_off");
      setCurrency("");
      setAttempt(undefined);
      setCreated(true);
      onCreated?.(product);
    } catch (cause) {
      const status =
        cause && typeof cause === "object" && "status" in cause
          ? cause.status
          : undefined;
      const rejected =
        typeof status === "number" &&
        status >= 400 &&
        status < 500 &&
        ![408, 425, 429].includes(status);
      if (rejected) setAttempt(undefined);
      setError(rejected ? "save" : "unknown");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  if (!context.stores.length) {
    return (
      <div className="grid gap-3 text-sm">
        <p>{text.noStores}</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href={"/" + encodeURIComponent(language) + "/crm/workspace/new"}
            className={settingsFormStyles.primary}
            target={onCreated ? "_blank" : undefined}
            rel={onCreated ? "noopener" : undefined}
          >
            {text.createStore}
            {onCreated && <span className="sr-only"> ({text.newTab})</span>}
          </Link>
          <button
            type="button"
            className={settingsFormStyles.secondary}
            disabled={props.refreshing}
            onClick={props.refresh}
          >
            {text.refreshStores}
          </button>
        </div>
      </div>
    );
  }
  if (!context.currencies.length)
    return (
      <p role="status" className="text-sm">
        {text.noCurrencies}
      </p>
    );

  return (
    <form onSubmit={submit} aria-labelledby={titleId} className="grid gap-3">
      <div>
        <h3 id={titleId} className={settingsFormStyles.title}>
          {text.createProduct}
        </h3>
        <p className={settingsFormStyles.description}>{text.reuseProduct}</p>
      </div>
      <fieldset disabled={!!attempt} className="grid gap-4 disabled:opacity-70">
        <label className={settingsFormStyles.label}>
          {text.store}
          <select
            name="storeId"
            className={settingsFormStyles.field}
            defaultValue={
              context.stores.length === 1 ? context.stores[0]?.id : ""
            }
            required
          >
            <option value="" disabled>
              {text.chooseStore}
            </option>
            {context.stores.map((store) => (
              <option key={store.id} value={store.id}>
                {localizedTitle(store.title, language) || store.slug}
              </option>
            ))}
          </select>
        </label>
        <label className={settingsFormStyles.label}>
          {text.productTitle}
          <input
            name="title"
            className={settingsFormStyles.field}
            required
            maxLength={160}
          />
        </label>
        <label className={settingsFormStyles.label}>
          {text.productDescription}
          <textarea
            name="description"
            rows={3}
            className={settingsFormStyles.field}
            maxLength={2000}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={settingsFormStyles.label}>
            {text.price}
            <input
              name="amount"
              className={settingsFormStyles.field}
              inputMode="decimal"
              maxLength={26}
              required
              aria-invalid={error === "price"}
              aria-describedby={error === "price" ? priceErrorId : undefined}
            />
          </label>
          <label className={settingsFormStyles.label}>
            {text.currency}
            <select
              name="currencyId"
              required
              value={selectedCurrency?.id ?? ""}
              onChange={(event) => setCurrency(event.currentTarget.value)}
              className={settingsFormStyles.field}
            >
              <option value="" disabled>
                {text.chooseCurrency}
              </option>
              {context.currencies.map((entry) => (
                <option value={entry.id} key={entry.id}>
                  {entry.title || entry.slug} {entry.symbol}
                </option>
              ))}
            </select>
          </label>
          <label className={settingsFormStyles.label}>
            {text.purchaseType}
            <select
              name="type"
              className={settingsFormStyles.field}
              value={type}
              onChange={(event) =>
                setType(
                  event.currentTarget.value === "subscription"
                    ? "subscription"
                    : "one_off",
                )
              }
            >
              <option value="one_off">{text.oneOff}</option>
              <option value="subscription">{text.subscription}</option>
            </select>
          </label>
          {type === "subscription" && (
            <label className={settingsFormStyles.label}>
              {text.interval}
              <select
                name="interval"
                className={settingsFormStyles.field}
                defaultValue="month"
              >
                <option value="week">{text.week}</option>
                <option value="month">{text.month}</option>
                <option value="year">{text.year}</option>
              </select>
            </label>
          )}
        </div>
      </fieldset>
      {error && (
        <p
          role="alert"
          id={error === "price" ? priceErrorId : undefined}
          className="text-sm text-destructive"
        >
          {error === "price"
            ? text.priceInvalid
            : error === "unknown"
              ? text.uncertainError
              : text.productSaveError}
        </p>
      )}
      {created && (
        <p role="status" className="text-sm">
          {text.productSaved}
        </p>
      )}
      <button
        type="submit"
        className={settingsFormStyles.primary + " justify-self-end"}
        disabled={pending}
      >
        {pending ? text.saving : attempt ? text.retry : text.createProduct}
      </button>
    </form>
  );
}
