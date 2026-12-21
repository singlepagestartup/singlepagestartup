import { variant as widgetVariant } from "./interface";
import type {
  IStoreProductOffer,
  IStoreProductPrice,
  IStoreProductRelations,
} from "@sps/rbac/models/subject/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { settingsFormStyles, Button, Input } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { Plus, Trash2, Undo2 } from "lucide-react";
import { memo } from "react";
import {
  offerVariantLabel,
  priceIdentifier,
  storeOfferIsClosed,
} from "../view-model";

type TCurrencies = IStoreProductRelations["currencyOptions"];
type TCurrency = TCurrencies[number];

export interface INewPriceDraft {
  key: number;
  currencyId: string;
  amount: string;
}

interface IProps {
  language: string;
  prices: IStoreProductPrice[];
  values?: Record<string, string>;
  newValues?: INewPriceDraft[];
  currencies?: TCurrencies;
  removed?: ReadonlyMap<string, string>;
  lockedCurrencyId?: string;
  plannedCurrencies?: Record<string, string>;
  optionalFirstPrice?: boolean;
  maxNewPrices?: number;
  onChange?: (key: string, value: string) => void;
  onCurrencyChange?: (key: string, currencyId: string) => void;
  onNewPricesChange?: (drafts: INewPriceDraft[]) => void;
  onRemove?: (price: IStoreProductPrice) => void;
  onRestore?: (key: string) => void;
}

const pricePattern = "(0|[1-9][0-9]*)([.,][0-9]{1,8})?";
const rowClass =
  "grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2";

function readableCurrencyValue(value: string | undefined, currencyId: string) {
  const label = value?.trim();
  return label && label !== currencyId && !UUID_VALUE_REGEX.test(label)
    ? label
    : undefined;
}

function currencyName(currency: Partial<TCurrency>, language: string) {
  const { id = "", title, symbol } = currency;
  return (
    readableCurrencyValue(title, id) ??
    readableCurrencyValue(symbol, id) ??
    (language === "ru" ? "Валюта неизвестна" : "Currency unavailable")
  );
}

function currencyText(currency: Partial<TCurrency>, language: string) {
  const name = currencyName(currency, language);
  const symbol = readableCurrencyValue(currency.symbol, currency.id ?? "");
  return symbol && symbol !== name ? `${name} ${symbol}` : name;
}

function priceCurrency(
  price: IStoreProductPrice,
  currencies: TCurrencies = [],
) {
  const option = currencies.find(({ id }) => id === price.currencyId);
  return {
    id: price.currencyId,
    title:
      readableCurrencyValue(price.currencyTitle, price.currencyId) ??
      option?.title,
    symbol:
      readableCurrencyValue(price.currencySymbol, price.currencyId) ??
      option?.symbol,
  };
}

export function storeOfferBillingMode(offer: IStoreProductOffer) {
  return offer.billingMode ?? "fixed";
}

export function storeOfferOptions(
  offers: IStoreProductOffer[],
  language: string,
  currencies: TCurrencies = [],
) {
  const ru = language === "ru";
  const showBillingMode = offers.some(
    (offer) => storeOfferBillingMode(offer) !== "fixed",
  );
  const billingLabels = {
    fixed: ru ? "Фиксированная цена" : "Fixed price",
    formula: ru ? "По формуле" : "Formula-based pricing",
  };
  const currenciesBySymbol = new Map<string, Set<string>>();
  for (const { id, symbol } of [
    ...currencies,
    ...offers.flatMap(({ prices }) =>
      prices.map((price) => priceCurrency(price, currencies)),
    ),
  ]) {
    if (!symbol) continue;
    const ids = currenciesBySymbol.get(symbol) ?? new Set<string>();
    ids.add(id);
    currenciesBySymbol.set(symbol, ids);
  }
  const labels = offers.map((offer) => {
    const prices = offer.prices.map((price) => {
      const currency = priceCurrency(price, currencies);
      const symbol = readableCurrencyValue(currency.symbol, price.currencyId);
      const label =
        symbol && currenciesBySymbol.get(symbol)?.size === 1
          ? symbol
          : currencyName(currency, language);
      return `${formatCurrencyAmount(price.amount, language)} ${label}`;
    });
    const parts = [prices.join(", ") || (ru ? "Без цены" : "No price set")];
    if (showBillingMode) {
      parts.push(billingLabels[storeOfferBillingMode(offer)]);
    }
    if (storeOfferIsClosed(offer)) {
      parts.push(ru ? "Закрыто для новых заказов" : "Closed to new orders");
    } else if (offer.variant === "provider") {
      parts.push(offerVariantLabel(offer.variant, ru));
    }
    return parts.join(" · ");
  });
  const counts = new Map<string, number>();
  for (const label of labels) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return offers.map(({ id }, index) => {
    const label = labels[index];
    const occurrence = (seen.get(label) ?? 0) + 1;
    seen.set(label, occurrence);
    return {
      value: id,
      label:
        counts.get(label) === 1
          ? label
          : `${label} · ${ru ? "Предложение" : "Offer"} ${occurrence}`,
    };
  });
}

export function priceChanges(
  prices: IStoreProductPrice[],
  values: Record<string, string>,
) {
  return prices.flatMap((price) => {
    const value = values[priceIdentifier(price)]?.trim().replace(",", ".");
    return price.editable && value !== undefined && value !== price.amount
      ? [
          {
            attributeId: price.attributeId,
            currencyId: price.currencyId,
            expectedAmount: price.amount,
            amount: value,
          },
        ]
      : [];
  });
}

export function newPriceChanges(
  values: INewPriceDraft[] | undefined,
  prices: IStoreProductPrice[],
) {
  return (values ?? []).flatMap(({ currencyId, amount }) =>
    !currencyId || prices.some((price) => price.currencyId === currencyId)
      ? []
      : [{ currencyId, amount: amount.trim().replace(",", ".") }],
  );
}

interface IPriceInputProps {
  label: string;
  accessibleName: string;
  value: string;
  onChange?: (value: string) => void;
  required?: boolean;
}

function PriceInput({
  label,
  accessibleName,
  value,
  onChange,
  required = true,
}: IPriceInputProps) {
  return (
    <label className={settingsFormStyles.label}>
      {label}
      {onChange ? (
        <Input
          className={`${settingsFormStyles.field} max-sm:px-2`}
          aria-label={accessibleName}
          required={required}
          inputMode="decimal"
          pattern={pricePattern}
          maxLength={100}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      ) : (
        <span className="flex min-h-12 items-center break-all text-sm font-normal">
          {value}
        </span>
      )}
    </label>
  );
}

interface ICurrencyInputProps {
  language: string;
  currency?: Partial<TCurrency>;
  options: Partial<TCurrency>[];
  onChange?: (value: string) => void;
  required?: boolean;
}

function CurrencyInput({
  language,
  currency,
  options,
  onChange,
  required = true,
}: ICurrencyInputProps) {
  const ru = language === "ru";
  const label = ru ? "Валюта" : "Currency";
  return (
    <div className={settingsFormStyles.label}>
      <span>{label}</span>
      {onChange ? (
        <Select
          className={`${settingsFormStyles.field} max-sm:px-2`}
          ui="shadcn"
          aria-label={label}
          value={currency?.id ?? ""}
          required={required}
          placeholder={ru ? "Выбрать валюту" : "Choose currency"}
          onValueChange={onChange}
          options={options.flatMap((option) =>
            option.id
              ? [{ value: option.id, label: currencyText(option, language) }]
              : [],
          )}
        />
      ) : (
        <span className="flex min-h-12 items-center break-words text-sm font-normal">
          {currencyText(currency ?? {}, language)}
        </span>
      )}
    </div>
  );
}

interface IPriceRowProps {
  price: IStoreProductPrice;
  currencies: TCurrencies;
  unusedCurrencies: TCurrencies;
  currencyId?: string;
  language: string;
  value?: string;
  removed: boolean;
  onChange?: IProps["onChange"];
  onCurrencyChange?: IProps["onCurrencyChange"];
  onRemove?: IProps["onRemove"];
  onRestore?: IProps["onRestore"];
}

const PriceRow = memo(function PriceRow({
  price,
  currencies,
  unusedCurrencies,
  currencyId,
  language,
  value,
  removed,
  onChange,
  onCurrencyChange,
  onRemove,
  onRestore,
}: IPriceRowProps) {
  const ru = language === "ru";
  const key = priceIdentifier(price);
  const original = priceCurrency(price, currencies);
  const replacement = currencyId
    ? (currencies.find(({ id }) => id === currencyId) ?? { id: currencyId })
    : undefined;
  const currency = replacement ?? original;
  const title = currencyName(currency, language);
  const label = ru ? "Цена" : "Price";
  const actionName = removed
    ? ru
      ? "Отменить удаление"
      : "Undo removal"
    : ru
      ? "Удалить цену"
      : "Remove price";
  return (
    <div
      data-module="ecommerce"
      data-model="attribute"
      data-id={price.attributeId}
      data-variant={widgetVariant}
      className={`${rowClass} ${removed ? "text-muted-foreground line-through" : ""}`}
    >
      <PriceInput
        label={label}
        accessibleName={`${label} · ${title}`}
        value={
          price.editable && !removed
            ? (value ?? price.amount)
            : formatCurrencyAmount(price.amount, language)
        }
        onChange={
          price.editable && !removed && onChange
            ? (next) => onChange(key, next)
            : undefined
        }
      />
      <CurrencyInput
        language={language}
        currency={removed ? original : currency}
        options={[
          original,
          ...(replacement ? [replacement] : []),
          ...unusedCurrencies,
        ]}
        onChange={
          price.editable && !removed && onCurrencyChange
            ? (next) => onCurrencyChange(key, next)
            : undefined
        }
      />
      {price.editable && (onRemove || (removed && onRestore)) && (
        <Button
          className={`${settingsFormStyles.secondary} size-11 self-end px-0`}
          type="button"
          variant="outline"
          size="icon"
          aria-label={`${actionName} · ${title}`}
          title={`${actionName} · ${title}`}
          onClick={() => {
            if (removed) onRestore?.(key);
            else onRemove?.(price);
          }}
        >
          {removed ? (
            <Undo2 className="size-4" aria-hidden="true" />
          ) : (
            <Trash2 className="size-4" aria-hidden="true" />
          )}
        </Button>
      )}
    </div>
  );
});

const emptyCurrencies: TCurrencies = [];

export function PriceFields({
  language,
  prices,
  values,
  newValues = [],
  currencies = emptyCurrencies,
  removed,
  lockedCurrencyId,
  plannedCurrencies,
  optionalFirstPrice,
  maxNewPrices = 20,
  onChange,
  onCurrencyChange,
  onNewPricesChange,
  onRemove,
  onRestore,
}: IProps) {
  const ru = language === "ru";
  const label = ru ? "Цена" : "Price";
  const validNewPrices = newValues.filter(({ currencyId }) => currencyId);
  const remaining =
    prices.filter(
      (price) => price.editable && !removed?.has(priceIdentifier(price)),
    ).length + validNewPrices.length;
  const unusedCurrencies = currencies.filter(
    ({ id }) =>
      !prices.some(({ currencyId }) => currencyId === id) &&
      !newValues.some(({ currencyId }) => currencyId === id) &&
      !Object.values(plannedCurrencies ?? {}).includes(id),
  );
  const hasBlankCurrency = validNewPrices.length !== newValues.length;
  const canAdd =
    onNewPricesChange &&
    unusedCurrencies.length > 0 &&
    newValues.length < maxNewPrices;

  return (
    <div className="grid min-w-0 gap-3">
      {!prices.length && !newValues.length && (
        <p className="text-sm text-muted-foreground">
          {ru ? "Цены не заданы." : "No prices set."}
        </p>
      )}
      {prices.map((price) => {
        const key = priceIdentifier(price);
        const locked = price.currencyId === lockedCurrencyId;
        const replacement = plannedCurrencies?.[key];
        return (
          <PriceRow
            key={key}
            language={language}
            price={price}
            currencies={currencies}
            unusedCurrencies={locked ? emptyCurrencies : unusedCurrencies}
            currencyId={replacement}
            value={values?.[key]}
            removed={Boolean(removed?.has(key))}
            onChange={onChange}
            onCurrencyChange={
              !locked || replacement ? onCurrencyChange : undefined
            }
            onRemove={!locked && remaining > 1 ? onRemove : undefined}
            onRestore={onRestore}
          />
        );
      })}
      {onNewPricesChange &&
        newValues.map((draft) => {
          const { key, currencyId, amount } = draft;
          const currency = currencies.find(({ id }) => id === currencyId);
          const title = currencyName(currency ?? { id: currencyId }, language);
          const update = (change: Partial<INewPriceDraft>) =>
            onNewPricesChange(
              newValues.map((row) =>
                row.key === key ? { ...row, ...change } : row,
              ),
            );
          const optional = optionalFirstPrice && newValues.length === 1;
          const canRemove =
            !optional && (!currencyId || remaining > 1 || !removed?.size);
          return (
            <div key={key} className={rowClass}>
              <PriceInput
                label={label}
                accessibleName={currencyId ? `${label} · ${title}` : label}
                value={amount}
                required={!optional || Boolean(currencyId || amount)}
                onChange={(next) => update({ amount: next })}
              />
              <CurrencyInput
                language={language}
                currency={
                  currencyId ? (currency ?? { id: currencyId }) : undefined
                }
                options={[...(currency ? [currency] : []), ...unusedCurrencies]}
                onChange={(next) => update({ currencyId: next })}
                required={!optional || Boolean(amount)}
              />
              {canRemove && (
                <Button
                  className={`${settingsFormStyles.secondary} size-11 self-end px-0`}
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={
                    currencyId
                      ? `${ru ? "Удалить цену" : "Remove price"} · ${title}`
                      : ru
                        ? "Убрать строку цены"
                        : "Remove price row"
                  }
                  onClick={() =>
                    onNewPricesChange(
                      newValues.filter((row) => row.key !== key),
                    )
                  }
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          );
        })}
      {canAdd && (
        <Button
          className={`${settingsFormStyles.secondary} w-fit`}
          type="button"
          variant="outline"
          disabled={hasBlankCurrency}
          onClick={() =>
            onNewPricesChange([
              ...newValues,
              {
                key: Math.max(-1, ...newValues.map(({ key }) => key)) + 1,
                currencyId: "",
                amount: "",
              },
            ])
          }
        >
          <Plus className="size-4" aria-hidden="true" />
          {ru ? "Добавить цену в другой валюте" : "Add another currency"}
        </Button>
      )}
    </div>
  );
}
