import { useEffect, useState, type FormEvent } from "react";
import {
  getPriceFormulaEditorParameters,
  getPriceFormulaParameter,
  getStorePriceFormulaParameter,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/price-formula-parameters";
import type {
  ICatalogContext,
  IStoreProductOffer,
  IStoreProductUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Button, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { FormulaEditor } from "@sps/shared-ui-shadcn/formula-editor";
import { Select } from "@sps/ui-adapter";

type TOfferChanges = NonNullable<IStoreProductUpdate["offer"]>;
type TMode = NonNullable<TOfferChanges["workPayment"]>["mode"];

interface IProps {
  subjectId: string;
  storeId: string;
  productId: string;
  offer: ICatalogContext["offers"][number];
  prices: IStoreProductOffer["prices"];
  priceFormula: IStoreProductOffer["priceFormula"];
  context: ICatalogContext;
  language: string;
  onRefresh: () => Promise<unknown>;
  onDirtyChange: (dirty: boolean) => void;
}

interface IDraft {
  mode: TMode;
  reserveUsd: string;
  markupPercent: string;
  currencyId: string;
  amount: string;
  formula: string;
}

const usdFormula = "provider_usd * (1 + work_markup_percent / 100)";
const decimal = /^(0|[1-9]\d*)(\.\d{1,8})?$/;

export function ProductOfferPayment({
  subjectId,
  storeId,
  productId,
  offer,
  prices,
  priceFormula,
  context,
  language,
  onRefresh,
  onDirtyChange,
}: IProps) {
  const ru = language === "ru";
  const mutation = api.storeProducts.useUpdate();
  const usd = context.currencies.find(({ slug }) => slug === "usd");
  const attributes = context.attributes ?? [];
  const reserve = attributes.find(
    ({ owner, key, field }) =>
      owner.type === "product" &&
      owner.id === productId &&
      key === "work_request_reserve_usd" &&
      field === "number",
  );
  const markups = attributes.filter(
    ({ owner, key, field }) =>
      owner.type === "store" &&
      owner.id === storeId &&
      key === "work_markup_percent" &&
      field === "number",
  );
  const markup =
    markups.find(({ currencyId }) => currencyId === usd?.id) ??
    markups.find(({ currencyId }) => !currencyId);
  const expression = priceFormula?.expression ?? null;
  const legacyMetered = /\bprovider_usd\b/.test(expression ?? "");
  const currentPrice = prices.length === 1 ? prices[0] : undefined;
  let initialMode: TMode = "checkout";
  if (offer.settings.workPaymentMode) {
    initialMode = offer.settings.workPaymentMode;
  } else if (legacyMetered) {
    initialMode = "metered";
  } else if (offer.settings.requiresResultAcceptance) {
    initialMode = "fixed-result";
  }
  const initial: IDraft = {
    mode: initialMode,
    reserveUsd: reserve?.number ?? "",
    markupPercent: markup?.number ?? "",
    currencyId: currentPrice?.currencyId ?? "",
    amount: currentPrice?.amount ?? "",
    formula: legacyMetered && expression ? expression : usdFormula,
  };
  const [changes, setChanges] = useState<Partial<IDraft>>({});
  const [feedback, setFeedback] = useState<{ text: string; error?: true }>();
  const draft = { ...initial, ...changes };
  const checkout = draft.mode === "checkout";
  const metered = draft.mode === "metered";
  const dirty = Object.entries(changes).some(
    ([field, value]) => initial[field as keyof IDraft] !== value,
  );
  const needsMode = !checkout && !offer.settings.workPaymentMode;
  const currencyId = metered ? (usd?.id ?? "") : draft.currencyId;
  const amount = metered ? "0" : draft.amount.trim().replace(",", ".");
  const reserveUsd = draft.reserveUsd.trim().replace(",", ".");
  const markupPercent = draft.markupPercent.trim().replace(",", ".");
  const reserveLabel = metered
    ? ru
      ? "Резерв покупателя на обращение, USD"
      : "Buyer reserve per request, USD"
    : ru
      ? "Резерв магазина на обращение, USD (по желанию)"
      : "Store reserve per request, USD (optional)";
  const valid =
    checkout ||
    (prices.length <= 1 &&
      Boolean(currencyId) &&
      decimal.test(amount) &&
      (metered || /[1-9]/.test(amount)) &&
      ((!metered && !reserveUsd) ||
        (decimal.test(reserveUsd) && /[1-9]/.test(reserveUsd))) &&
      (!metered ||
        ((decimal.test(markupPercent) || markup?.number === markupPercent) &&
          Boolean(draft.formula.trim()))));

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  function change<K extends keyof IDraft>(field: K, value: IDraft[K]) {
    setChanges((previous) => ({ ...previous, [field]: value }));
    setFeedback(undefined);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || (!dirty && !needsMode) || mutation.isPending) {
      return;
    }
    const data: IStoreProductUpdate = {
      offer: {
        id: offer.id,
        workPayment: {
          mode: draft.mode,
          expectedMode: offer.settings.workPaymentMode ?? null,
          ...(!checkout &&
            reserveUsd &&
            reserveUsd !== initial.reserveUsd && { reserveUsd }),
          ...(metered &&
            markupPercent !== initial.markupPercent && { markupPercent }),
        },
      },
    };
    if (!checkout && data.offer) {
      if (currentPrice?.currencyId === currencyId) {
        if (currentPrice.amount !== amount) {
          data.offer.prices = [
            {
              attributeId: currentPrice.attributeId,
              currencyId,
              expectedAmount: currentPrice.amount,
              amount,
            },
          ];
        }
      } else {
        data.offer.newPrices = [{ currencyId, amount }];
        if (currentPrice) {
          data.offer.removedPrices = [
            {
              attributeId: currentPrice.attributeId,
              currencyId: currentPrice.currencyId,
              expectedAmount: currentPrice.amount,
            },
          ];
        }
      }
    }
    if (metered && draft.formula.trim() !== expression) {
      data.priceFormula = {
        offerId: offer.id,
        expected: expression,
        expression: draft.formula,
      };
    }
    try {
      await mutation.mutateAsync({ id: subjectId, storeId, productId, data });
      await onRefresh();
      setChanges({});
      setFeedback({
        text: ru ? "Условия оплаты сохранены." : "Payment terms saved.",
      });
    } catch (error) {
      setFeedback({
        error: true,
        text:
          error instanceof Error
            ? error.message
            : ru
              ? "Не удалось сохранить условия оплаты."
              : "Could not save payment terms.",
      });
    }
  }

  return (
    <form onSubmit={save} className="grid gap-3">
      <label className={settingsFormStyles.label}>
        {ru ? "Когда платит покупатель" : "When the customer pays"}
        <Select
          ui="shadcn"
          aria-label={ru ? "Когда платит покупатель" : "When the customer pays"}
          value={draft.mode}
          className={settingsFormStyles.field}
          onValueChange={(value) => change("mode", value as TMode)}
          options={[
            ...(!legacyMetered && !offer.settings.workPaymentMode
              ? [
                  {
                    value: "checkout",
                    label: ru ? "При оформлении заказа" : "At checkout",
                  },
                ]
              : []),
            {
              value: "metered",
              label: ru ? "За каждое выполненное действие" : "Per action",
            },
            {
              value: "fixed-result",
              label: ru
                ? "Фиксированная цена за результат"
                : "Fixed price for the result",
            },
          ]}
        />
      </label>
      {!checkout && (
        <>
          {metered ? (
            <p className="text-sm text-muted-foreground">
              {ru
                ? "Валюта расчёта по формуле — USD."
                : "The formula charges in USD."}
            </p>
          ) : (
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <label className={settingsFormStyles.label}>
                {ru ? "Валюта цены" : "Price currency"}
                <Select
                  ui="shadcn"
                  aria-label={ru ? "Валюта цены" : "Price currency"}
                  value={draft.currencyId}
                  className={settingsFormStyles.field}
                  onValueChange={(value) => change("currencyId", value)}
                  options={context.currencies.map(({ id, slug, title }) => ({
                    value: id,
                    label: `${slug.toUpperCase()} · ${title}`,
                  }))}
                />
              </label>
              <label className={settingsFormStyles.label}>
                {ru ? "Цена за результат" : "Fixed result price"}
                <input
                  inputMode="decimal"
                  value={draft.amount}
                  className={settingsFormStyles.field}
                  onChange={(event) =>
                    change("amount", event.currentTarget.value)
                  }
                />
              </label>
            </fieldset>
          )}
          {prices.length > 1 && (
            <p role="alert" className="text-sm text-destructive">
              {ru
                ? "Оставьте одну цену предложения в разделе «Детали и цены»."
                : "Keep one offer price in Details and prices."}
            </p>
          )}
          <label className={settingsFormStyles.label}>
            {reserveLabel}
            <input
              inputMode="decimal"
              value={draft.reserveUsd}
              className={settingsFormStyles.field}
              onChange={(event) =>
                change("reserveUsd", event.currentTarget.value)
              }
            />
          </label>
          {metered && (
            <>
              <label className={settingsFormStyles.label}>
                {ru ? "Наценка магазина на работу, %" : "Store work markup, %"}
                <input
                  inputMode="decimal"
                  value={draft.markupPercent}
                  className={settingsFormStyles.field}
                  onChange={(event) =>
                    change("markupPercent", event.currentTarget.value)
                  }
                />
              </label>
              <FormulaEditor
                label={
                  ru ? "Формула цены действия" : "Price formula per action"
                }
                language={language}
                value={draft.formula}
                onValueChange={(value) => change("formula", value)}
                disabled={mutation.isPending}
                required
                parameters={getPriceFormulaEditorParameters(
                  language,
                  attributes,
                  storeId,
                  context.currencies,
                )}
                resolveParameter={(name) =>
                  getPriceFormulaParameter(name, language) ??
                  getStorePriceFormulaParameter(name, language)
                }
              />
            </>
          )}
        </>
      )}
      <Button
        className={settingsFormStyles.secondary}
        type="submit"
        disabled={mutation.isPending || !valid || (!dirty && !needsMode)}
      >
        {ru ? "Сохранить условия оплаты" : "Save payment terms"}
      </Button>
      {feedback && (
        <p role={feedback.error ? "alert" : "status"} className="text-sm">
          {feedback.text}
        </p>
      )}
    </form>
  );
}
