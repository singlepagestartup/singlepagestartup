"use client";

import { variant as widgetVariant } from "./interface";
import { useId, useRef, useState, type FormEvent } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { settingsFormStyles } from "@sps/shared-ui-shadcn";
import { FormulaEditor } from "@sps/shared-ui-shadcn/formula-editor";
import { Select } from "@sps/ui-adapter";
import {
  getPriceFormulaParameter,
  getPriceFormulaEditorParameters,
  getStorePriceFormulaParameter,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/price-formula-parameters";
import type { IEditorProps } from "./interface";

interface IProps extends IEditorProps {
  offerId: string;
}

const customRate = "__custom_rate__";
const noCurrency = "__no_currency__";

interface IRateCurrencyProps {
  currencies: IProps["context"]["currencies"];
  defaultCurrencyId?: string;
  required: boolean;
  ru: boolean;
}

function RateCurrency({
  currencies,
  defaultCurrencyId,
  required,
  ru,
}: IRateCurrencyProps) {
  const id = useId();
  const errorId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [currencyId, setCurrencyId] = useState(defaultCurrencyId ?? "");
  const [showRequiredError, setShowRequiredError] = useState(false);
  const noCurrencyLabel = ru
    ? "Без валюты · проценты"
    : "No currency · percentage";
  return (
    <div
      className={settingsFormStyles.label}
      onInvalid={(event) => {
        event.preventDefault();
        setShowRequiredError(true);
        trigger.current?.focus();
      }}
    >
      <label htmlFor={id}>{ru ? "Валюта" : "Currency"}</label>
      <Select
        ref={trigger}
        id={id}
        ui="shadcn"
        name="currency"
        className={settingsFormStyles.field}
        required={required}
        aria-invalid={showRequiredError || undefined}
        aria-describedby={showRequiredError ? errorId : undefined}
        value={currencies.some(({ id }) => id === currencyId) ? currencyId : ""}
        placeholder={noCurrencyLabel}
        onValueChange={(value) => {
          setCurrencyId(value === noCurrency ? "" : value);
          if (value !== noCurrency) setShowRequiredError(false);
        }}
        options={[
          { value: noCurrency, label: noCurrencyLabel },
          ...currencies.map((currency) => ({
            value: currency.id,
            label: currency.title,
          })),
        ]}
      />
      {showRequiredError && (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {ru ? "Выберите валюту ставки." : "Choose a currency for this rate."}
        </p>
      )}
    </div>
  );
}

export function ScopedAttributeForm(props: IProps) {
  const ownerFieldId = useId();
  const keyFieldId = useId();
  const language = props.language ?? "en";
  const ru = language === "ru";
  const storeAttribute = subjectApi.ecommerceModuleStoreFindByIdAttributeSet();
  const offerAttribute =
    subjectApi.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet();
  const pending = storeAttribute.isPending || offerAttribute.isPending;
  const [feedback, setFeedback] = useState("");
  const formula = props.context.attributes.find(
    (item) =>
      item.owner.type === "offer" &&
      item.owner.id === props.offerId &&
      item.key === "price_formula",
  );
  const firstRate =
    props.context.attributes.find(
      (item) =>
        item.owner.type === "store" &&
        item.owner.id === props.storeId &&
        item.field === "number" &&
        formula?.formula?.split(/[^a-z0-9_]+/).includes(item.key),
    )?.key ?? "dispatch_fee";
  const [scope, setScope] = useState<"store" | "offer">("offer");
  const [key, setKey] = useState("price_formula");
  const [customRateKey, setCustomRateKey] = useState(false);
  const ownerId = scope === "store" ? props.storeId : props.offerId;
  const attributes = props.context.attributes.filter(
    (attribute) =>
      attribute.owner.type === scope &&
      attribute.owner.id === ownerId &&
      (scope === "offer" || attribute.field === "number"),
  );
  const current = attributes.find((attribute) => attribute.key === key);
  const isFormula = scope === "offer" && key === "price_formula";
  const field: "number" | "string" | "formula" =
    scope === "store" ? "number" : isFormula ? "formula" : "string";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setFeedback("");
    try {
      const value = String(values.get("value") ?? "");
      const data = {
        key,
        field,
        formula: field === "formula" ? value : undefined,
        string: field === "string" ? value : undefined,
        number: field === "number" ? value : undefined,
        currencyId:
          scope === "store" && values.get("currency")
            ? String(values.get("currency"))
            : undefined,
      } as const;
      const input = {
        id: props.subjectId,
        ecommerceModuleStoreId: props.storeId,
        data,
      };
      if (scope === "store") await storeAttribute.mutateAsync(input);
      else
        await offerAttribute.mutateAsync({
          ...input,
          ecommerceModuleOfferId: props.offerId,
        });
      await props.onRefresh();
      setFeedback(ru ? "Тариф сохранён." : "Catalogue attribute saved.");
    } catch (failure) {
      setFeedback(
        failure instanceof Error
          ? failure.message
          : ru
            ? "Не удалось сохранить тариф."
            : "Could not save this catalogue attribute.",
      );
    }
  }
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">
        {ru
          ? "Тарифы магазина и формула предложения"
          : "Store rates and offer formula"}
      </h3>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className={settingsFormStyles.label}>
          <label htmlFor={ownerFieldId}>
            {ru ? "Где хранится настройка" : "Owner"}
          </label>
          <Select
            id={ownerFieldId}
            ui="shadcn"
            className={settingsFormStyles.field}
            value={scope}
            onValueChange={(value) => {
              const next = value as typeof scope;
              setScope(next);
              setKey(next === "offer" ? "price_formula" : firstRate);
              setCustomRateKey(false);
            }}
            options={[
              {
                value: "store",
                label: ru ? "Ставки этого магазина" : "This store’s rates",
              },
              {
                value: "offer",
                label: ru ? "Формула предложения" : "Offer formula",
              },
            ]}
          />
        </div>
        <div className={settingsFormStyles.label}>
          <label htmlFor={keyFieldId}>
            {ru ? "Параметр" : "Attribute key"}
          </label>
          {scope === "offer" ? (
            <Select
              id={keyFieldId}
              ui="shadcn"
              className={settingsFormStyles.field}
              value={key}
              onValueChange={setKey}
              options={[
                {
                  value: "price_formula",
                  label: ru ? "Формула расчёта цены" : "Price formula",
                },
                {
                  value: "formula_version",
                  label: ru ? "Версия формулы" : "Formula version",
                },
              ]}
            />
          ) : (
            <Select
              id={keyFieldId}
              ui="shadcn"
              className={settingsFormStyles.field}
              value={customRateKey ? customRate : key}
              onValueChange={(value) => {
                setCustomRateKey(value === customRate);
                setKey(value === customRate ? "" : value);
              }}
              options={[
                ...Array.from(
                  new Set([
                    firstRate,
                    ...attributes.map((attribute) => attribute.key),
                    ...(customRateKey ? [] : [key]),
                  ]),
                  (rateKey) => ({ value: rateKey, label: rateKey }),
                ),
                {
                  value: customRate,
                  label: ru ? "Другой параметр…" : "Other rate key…",
                },
              ]}
            />
          )}
          {scope === "store" && customRateKey && (
            <label className={settingsFormStyles.label}>
              {ru ? "Ключ ставки" : "Rate key"}
              <input
                className={settingsFormStyles.field}
                required
                pattern="[a-z][a-z0-9_\-]*"
                value={key}
                onChange={(event) => setKey(event.target.value)}
              />
            </label>
          )}
        </div>
        {isFormula ? (
          <FormulaEditor
            key={props.offerId}
            label={ru ? "Формула расчёта цены" : "Price formula"}
            language={language}
            name="value"
            className="sm:col-span-2"
            required
            defaultValue={current?.formula ?? ""}
            parameters={getPriceFormulaEditorParameters(
              language,
              props.context.attributes,
              props.storeId,
              props.context.currencies,
            )}
            resolveParameter={(name) =>
              getPriceFormulaParameter(name, language) ??
              getStorePriceFormulaParameter(name, language)
            }
          />
        ) : (
          <label className={settingsFormStyles.label}>
            {ru ? "Значение" : "Value"}
            <input
              key={`${scope}-${key}`}
              name="value"
              className={settingsFormStyles.field}
              required
              defaultValue={
                (scope === "offer" ? current?.text : current?.number) ?? ""
              }
            />
          </label>
        )}
        {scope === "store" && (
          <RateCurrency
            key={key}
            currencies={props.context.currencies}
            defaultCurrencyId={current?.currencyId}
            required={!key.endsWith("_percent")}
            ru={ru}
          />
        )}
        <button
          type="submit"
          className={settingsFormStyles.secondary}
          disabled={pending}
        >
          {pending
            ? ru
              ? "Сохраняем…"
              : "Saving…"
            : ru
              ? "Сохранить тариф"
              : "Save rate or formula"}
        </button>
        {scope === "store" && (
          <p className="text-xs text-muted-foreground sm:col-span-2">
            {ru
              ? "Укажите ключ ставки, используемый в формуле товара. Процентные ставки имеют окончание _percent и задаются без валюты."
              : "Use the rate key from the product formula. Percentage keys end in _percent and have no currency."}
          </p>
        )}
      </form>
      <dl className="space-y-1 text-xs text-muted-foreground">
        {attributes.map((attribute) => (
          <div
            data-module="ecommerce"
            data-model="attribute"
            data-id={attribute.id}
            data-variant={widgetVariant}
            key={`${attribute.id}-${attribute.key}`}
            className="flex flex-wrap justify-between gap-2"
          >
            <dt>{attribute.key}</dt>
            <dd className="whitespace-pre-wrap break-all">
              {attribute.field === "formula"
                ? attribute.formula
                : (attribute.number ?? attribute.text)}{" "}
              {
                props.context.currencies.find(
                  (currency) => currency.id === attribute.currencyId,
                )?.title
              }
            </dd>
          </div>
        ))}
      </dl>
      {feedback && (
        <p role="status" className="text-sm text-muted-foreground">
          {feedback}
        </p>
      )}
    </section>
  );
}
