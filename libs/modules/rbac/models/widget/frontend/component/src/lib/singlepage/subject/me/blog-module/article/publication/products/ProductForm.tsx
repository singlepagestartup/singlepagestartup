"use client";

import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  publicationProductCreateSchema,
  type IPublicationProductCreateInput,
  type IPublicationProductsContext,
} from "@sps/rbac/models/subject/sdk/model";
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  settingsFormStyles,
  Textarea,
} from "@sps/shared-ui-shadcn";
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
}

export function ProductForm(props: IProductFormProps) {
  const { language, subjectId, socialModuleProfileId, context } = props;
  const text = publicationText(language);
  const titleId = useId();
  const priceErrorId = useId();
  const [type, setType] = useState<"one_off" | "subscription">("one_off");
  const [interval, setInterval] = useState<"week" | "month" | "year">("month");
  const [store, setStore] = useState("");
  const [currency, setCurrency] = useState("");
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState<IPublicationProductCreateInput>();
  const [error, setError] = useState<"price" | "save" | "unknown">();
  const [created, setCreated] = useState(false);
  const saving = useRef(false);
  const selectedStore =
    context.stores.find(({ id }) => id === store) ??
    (context.stores.length === 1 ? context.stores[0] : undefined);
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
    const storeId = selectedStore?.id ?? "";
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
            interval,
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
      await subjectApi.createPublicationProduct({
        id: subjectId,
        socialModuleProfileId,
        data: validated.data,
      });
      form.reset();
      setType("one_off");
      setInterval("month");
      setStore("");
      setCurrency("");
      setAttempt(undefined);
      setCreated(true);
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
          >
            {text.createStore}
          </Link>
          <Button
            type="button"
            variant="outline"
            className={settingsFormStyles.secondary}
            disabled={props.refreshing}
            onClick={props.refresh}
          >
            {text.refreshStores}
          </Button>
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
        <div className={settingsFormStyles.label}>
          <label htmlFor={titleId + "-store"}>{text.store}</label>
          <Select
            name="storeId"
            value={selectedStore?.id ?? ""}
            onValueChange={setStore}
            disabled={!!attempt}
            required
          >
            <SelectTrigger
              id={titleId + "-store"}
              className={settingsFormStyles.field}
            >
              <SelectValue placeholder={text.chooseStore} />
            </SelectTrigger>
            <SelectContent>
              {context.stores.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {localizedTitle(entry.title, language) || entry.slug}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <label className={settingsFormStyles.label}>
          {text.productTitle}
          <Input
            name="title"
            className={settingsFormStyles.field}
            required
            maxLength={160}
          />
        </label>
        <label className={settingsFormStyles.label}>
          {text.productDescription}
          <Textarea
            name="description"
            rows={3}
            className={settingsFormStyles.textarea}
            maxLength={2000}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={settingsFormStyles.label}>
            {text.price}
            <Input
              name="amount"
              className={settingsFormStyles.field}
              inputMode="decimal"
              maxLength={26}
              required
              aria-invalid={error === "price"}
              aria-describedby={error === "price" ? priceErrorId : undefined}
            />
          </label>
          <div className={settingsFormStyles.label}>
            <label htmlFor={titleId + "-currency"}>{text.currency}</label>
            <Select
              name="currencyId"
              required
              value={selectedCurrency?.id ?? ""}
              onValueChange={setCurrency}
              disabled={!!attempt}
            >
              <SelectTrigger
                id={titleId + "-currency"}
                className={settingsFormStyles.field}
              >
                <SelectValue placeholder={text.chooseCurrency} />
              </SelectTrigger>
              <SelectContent>
                {context.currencies.map((entry) => (
                  <SelectItem value={entry.id} key={entry.id}>
                    {entry.title || entry.slug} {entry.symbol}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className={settingsFormStyles.label}>
            <label htmlFor={titleId + "-type"}>{text.purchaseType}</label>
            <Select
              name="type"
              value={type}
              disabled={!!attempt}
              onValueChange={(value) => {
                setType(value === "subscription" ? "subscription" : "one_off");
                setInterval("month");
              }}
            >
              <SelectTrigger
                id={titleId + "-type"}
                className={settingsFormStyles.field}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="one_off">{text.oneOff}</SelectItem>
                <SelectItem value="subscription">
                  {text.subscription}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {type === "subscription" && (
            <div className={settingsFormStyles.label}>
              <label htmlFor={titleId + "-interval"}>{text.interval}</label>
              <Select
                name="interval"
                value={interval}
                disabled={!!attempt}
                onValueChange={(value) =>
                  setInterval(
                    value === "week" || value === "year" ? value : "month",
                  )
                }
              >
                <SelectTrigger
                  id={titleId + "-interval"}
                  className={settingsFormStyles.field}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="week">{text.week}</SelectItem>
                  <SelectItem value="month">{text.month}</SelectItem>
                  <SelectItem value="year">{text.year}</SelectItem>
                </SelectContent>
              </Select>
            </div>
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
      <Button
        type="submit"
        className={settingsFormStyles.primary + " justify-self-end"}
        disabled={pending}
      >
        {pending ? text.saving : attempt ? text.retry : text.createProduct}
      </Button>
    </form>
  );
}
