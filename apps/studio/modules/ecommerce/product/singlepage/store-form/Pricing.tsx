import { useState } from "react";
import { FormulaEditor } from "@sps/shared-ui-shadcn/formula-editor";
import {
  Choice,
  type Options,
  Panel,
  Add,
  Remove,
  pair,
  stack,
  Text,
  Toggle,
} from "../../../../shared/store-fields";
import {
  currencies,
  money,
  type Offer,
  type Fee,
  type BankPrice,
} from "../../../store/shared/catalog";
import { examples, isBank, previewPrice } from "../../../store/shared/estimate";
export type EditProps = {
  en: boolean;
  item: Offer;
  patch: (v: Partial<Offer>) => void;
};
type Providers = {
  recipients: Options;
  currentStore: string;
  feeOffers: Options;
};
function Bank({
  item,
  patch,
  en,
  recipients,
  currentStore,
  feeOffers,
}: EditProps & Providers) {
  const b = item.bankPrice;
  const exchange = item.service === "exchange";
  function edit(change: Partial<BankPrice>) {
    patch({ bankPrice: { ...b, ...change } });
  }
  function change(i: number, v: Partial<Fee>) {
    edit({ fees: b.fees.map((f, k) => (k === i ? { ...f, ...v } : f)) });
  }
  return (
    <Panel
      title={
        exchange
          ? en
            ? "Exchange rates"
            : "Курсы обмена"
          : en
            ? "Bank transfer"
            : "Банковский перевод"
      }
    >
      <div className={pair}>
        <Choice
          en={en}
          search
          label={
            exchange
              ? en
                ? "Base currency"
                : "Базовая валюта"
              : en
                ? "Currency"
                : "Валюта"
          }
          options={currencies}
          value={b.base}
          onChange={(base) => edit({ base })}
        />
        {exchange && (
          <>
            <Choice
              en={en}
              search
              label={en ? "Quote currency" : "Валюта котировки"}
              options={currencies}
              value={b.quote}
              onChange={(quote) => edit({ quote })}
            />
            <Text
              type="number"
              step="any"
              min="0"
              label={en ? "Buy rate" : "Курс покупки"}
              value={b.bid}
              onChange={(bid) => edit({ bid })}
            />
            <Text
              type="number"
              step="any"
              min="0"
              label={en ? "Sell rate" : "Курс продажи"}
              value={b.ask}
              onChange={(ask) => edit({ ask })}
            />
          </>
        )}
        <Text
          label={en ? "Quote duration, sec" : "Фиксация курса, сек."}
          type="number"
          min={1}
          value={b.quoteSeconds}
          onChange={(quoteSeconds) => edit({ quoteSeconds })}
        />
        <Text
          label={en ? "Valid until" : "Действует до"}
          type="datetime-local"
          value={b.validUntil}
          onChange={(validUntil) => edit({ validUntil })}
        />
      </div>
      {b.fees.map((f, i) => (
        <div key={i} className={stack + " border-t border-border pt-4"}>
          <div className="flex items-center justify-between">
            <strong>
              {en ? "Fee" : "Комиссия"} {i + 1}
            </strong>
            <Remove
              en={en}
              click={() => edit({ fees: b.fees.filter((_, k) => k !== i) })}
            />
          </div>
          <div className={pair}>
            <Choice
              label={en ? "Fee type" : "Тип комиссии"}
              options={[
                ["fixed", en ? "Fixed" : "Сумма"],
                ["percentage", en ? "Percentage" : "Процент"],
              ]}
              value={f.kind}
              onChange={(v) => change(i, { kind: v as Fee["kind"] })}
            />
            <Text
              label={
                (en ? "Amount" : "Размер") +
                " · " +
                (f.kind === "percentage"
                  ? "%"
                  : exchange && f.basis === "target"
                    ? b.quote
                    : b.base)
              }
              type="number"
              step="any"
              min="0"
              value={f.value}
              onChange={(value) => change(i, { value })}
            />
            <Choice
              label={en ? "Payer" : "Плательщик"}
              options={[
                ["sender", en ? "Sender" : "Отправитель"],
                ["recipient", en ? "Recipient" : "Получатель"],
              ]}
              value={f.payer}
              onChange={(v) => change(i, { payer: v as Fee["payer"] })}
            />
            <Choice
              label={en ? "Basis" : "База расчёта"}
              options={[
                ["source", en ? "Sent amount" : "Сумма отправки"],
                ["target", en ? "Received amount" : "Сумма получения"],
              ]}
              value={f.basis}
              onChange={(v) => change(i, { basis: v as Fee["basis"] })}
            />
            {exchange && (
              <Choice
                label={en ? "Operation" : "Операция"}
                options={[
                  ["", en ? "Both" : "Обе"],
                  ["bid", en ? "Buy" : "Покупка"],
                  ["ask", en ? "Sell" : "Продажа"],
                ]}
                value={f.side}
                onChange={(v) => change(i, { side: v as Fee["side"] })}
              />
            )}
          </div>
          <Choice
            search
            en={en}
            label={en ? "Fee recipient" : "Получатель комиссии"}
            options={recipients}
            value={f.recipientStoreId ?? currentStore}
            onChange={(v) =>
              change(i, {
                recipientStoreId: v === currentStore ? undefined : v,
                offerId: undefined,
              })
            }
          />
          {!f.recipientStoreId && (
            <Choice
              search
              en={en}
              label={en ? "Fee offer" : "Предложение для комиссии"}
              options={[
                ["", en ? "Current offer" : "Текущее предложение"],
                ...feeOffers,
              ]}
              value={f.offerId ?? ""}
              onChange={(v) => change(i, { offerId: v || undefined })}
            />
          )}
          <Toggle
            label={en ? "Refundable" : "Возвратная комиссия"}
            checked={f.refundable}
            onChange={(refundable) => change(i, { refundable })}
          />
        </div>
      ))}
      <Add
        label={en ? "Add fee" : "Добавить комиссию"}
        click={() =>
          edit({
            fees: [
              ...b.fees,
              {
                kind: "fixed",
                side: "",
                payer: "sender",
                value: "",
                basis: "source",
                refundable: false,
              },
            ],
          })
        }
      />
    </Panel>
  );
}
export function Pricing(
  props: EditProps &
    Providers & {
      custom: Record<string, string>;
      customLabels: Record<string, string>;
      calculate: boolean;
      setCalculate: (active: boolean) => void;
    },
) {
  const { item, patch, en, custom } = props;
  const { calculate, setCalculate } = props;
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [testPrices, setTestPrices] = useState<Record<string, string>>({});
  const [currency, setCurrency] = useState("");
  if (isBank(item)) return <Bank {...props} />;
  const sample =
    item.prices.find((x) => x.currency === currency) ?? item.prices[0];
  const trial = !sample.amount && /\bunit_price\b/.test(item.formula);
  const values: Record<string, string> = {
    ...examples,
    ...custom,
    ...inputs,
    unit_price: trial ? (testPrices[sample.currency] ?? "100") : sample.amount,
  };
  const params = Object.entries(values).map(([name, value]) => ({
    name,
    value,
    label: props.customLabels[name] ?? name,
    source: en ? "Offer" : "Предложение",
    unit: name.endsWith("_kg")
      ? "kg"
      : name.endsWith("_cm")
        ? "cm"
        : name === "unit_price"
          ? sample.currency
          : "",
    description: en
      ? "Sample value for this calculation"
      : "Пример значения для расчёта",
  }));
  const result = previewPrice(item.formula, values, en);
  return (
    <Panel
      title={en ? "Pricing" : "Стоимость"}
      action={
        item.prices.length < currencies.length && (
          <Add
            label={en ? "Add currency" : "Добавить валюту"}
            click={() =>
              patch({
                prices: [
                  ...item.prices,
                  {
                    currency: currencies.find(
                      ([c]) => !item.prices.some((p) => p.currency === c),
                    )![0],
                    amount: "",
                  },
                ],
              })
            }
          />
        )
      }
    >
      {item.prices.map((row, i) => (
        <div
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(5.5rem,0.65fr)_auto] items-end gap-2"
          key={i}
        >
          <Text
            label={en ? "Unit price" : "Цена за единицу"}
            type="number"
            min="0"
            step="any"
            placeholder="0.00"
            value={row.amount}
            onChange={(amount) =>
              patch({
                prices: item.prices.map((x, k) =>
                  k === i ? { ...x, amount } : x,
                ),
              })
            }
          />
          <Choice
            label={en ? "Currency" : "Валюта"}
            value={row.currency}
            options={currencies.filter(
              ([c]) =>
                c === row.currency ||
                !item.prices.some((x) => x.currency === c),
            )}
            onChange={(currency) =>
              patch({
                prices: item.prices.map((x, k) =>
                  k === i ? { ...x, currency } : x,
                ),
              })
            }
          />
          {item.prices.length > 1 && (
            <Remove
              en={en}
              click={() =>
                patch({ prices: item.prices.filter((_, k) => k !== i) })
              }
            />
          )}
        </div>
      ))}
      <Toggle
        label={en ? "Calculate by formula" : "Расчёт по формуле"}
        checked={calculate}
        onChange={(on) => {
          setCalculate(on);
          patch({ formula: on ? "unit_price * quantity" : "" });
        }}
      />
      {calculate && (
        <>
          <FormulaEditor
            label={en ? "Price formula" : "Формула цены"}
            language={en ? "en" : "ru"}
            parameters={params}
            value={item.formula}
            onValueChange={(v) => {
              patch({ formula: v });
            }}
          />
          <div className="grid min-w-0 gap-4 rounded-xl bg-muted p-4">
            <span className="text-sm font-semibold">
              {en ? "Test calculation" : "Проверка расчёта"}
            </span>
            <div className={pair}>
              {item.prices.length > 1 && (
                <Choice
                  label={en ? "Test currency" : "Валюта расчёта"}
                  options={item.prices.map((p) => [p.currency, p.currency])}
                  value={sample.currency}
                  onChange={setCurrency}
                />
              )}
              {trial && (
                <Text
                  label={en ? "Test unit price" : "Пробная цена"}
                  type="number"
                  step="any"
                  min="0"
                  value={values.unit_price}
                  onChange={(v) =>
                    setTestPrices({ ...testPrices, [sample.currency]: v })
                  }
                />
              )}
              {params
                .filter(
                  (p) =>
                    p.name !== "unit_price" &&
                    item.formula.match(/[a-z][a-z0-9_]*/g)?.includes(p.name),
                )
                .map((p) => (
                  <Text
                    key={p.name}
                    type="number"
                    step="any"
                    label={
                      p.name === "quantity"
                        ? en
                          ? "Quantity"
                          : "Количество"
                        : p.label
                    }
                    value={p.value}
                    onChange={(v) => setInputs({ ...inputs, [p.name]: v })}
                  />
                ))}
            </div>
            {trial && (
              <p className="text-sm text-muted-foreground">
                {en
                  ? "This example uses a test price. Enter the actual unit price above to save the offer."
                  : "Для примера взята пробная цена. Чтобы сохранить предложение, укажите цену за единицу выше."}
              </p>
            )}
            <output
              aria-live="polite"
              className="break-words font-semibold tabular-nums"
            >
              {result.amount === undefined
                ? result.error
                : money(result.amount, sample.currency, en)}
            </output>
          </div>
        </>
      )}
    </Panel>
  );
}
export function Delivery({ item, patch, en }: EditProps) {
  return (
    <Panel title={en ? "Delivery and packages" : "Доставка и упаковка"}>
      <Toggle
        label={en ? "Delivery required" : "Требуется доставка"}
        checked={item.requiredDelivery}
        onChange={(requiredDelivery) => patch({ requiredDelivery })}
      />
      <div className={pair}>
        <Choice
          label={en ? "Receipt method" : "Способ получения"}
          value={item.receiptMethod}
          options={[
            ["", en ? "Unspecified" : "Не задан"],
            ["shipping", en ? "Shipping" : "Доставка"],
            ["pickup", en ? "Pickup" : "Самовывоз"],
            ["electronic", en ? "Electronic" : "Электронный"],
          ]}
          onChange={(receiptMethod) => patch({ receiptMethod })}
        />
        <Choice
          label={en ? "Route profile" : "Маршрут"}
          value={item.routeProfile}
          options={[
            ["drive", en ? "Car" : "Автомобиль"],
            ["truck", en ? "Truck" : "Грузовик"],
            ["bicycle", en ? "Bicycle" : "Велосипед"],
          ]}
          onChange={(routeProfile) => patch({ routeProfile })}
        />
        <Text
          label={en ? "Origin latitude" : "Широта отправления"}
          type="number"
          min="-90"
          max="90"
          step="any"
          value={item.latitude}
          onChange={(latitude) => patch({ latitude })}
        />
        <Text
          label={en ? "Origin longitude" : "Долгота отправления"}
          type="number"
          min="-180"
          max="180"
          step="any"
          value={item.longitude}
          onChange={(longitude) => patch({ longitude })}
        />
        <Text
          label={en ? "Quote duration, min" : "Срок расчёта, мин."}
          type="number"
          min={1}
          value={item.quoteMinutes}
          onChange={(quoteMinutes) => patch({ quoteMinutes })}
        />
        <Text
          label={
            en ? "Region IDs, comma separated" : "ID регионов через запятую"
          }
          value={item.regionIds.join(",")}
          onChange={(v) => patch({ regionIds: v.split(",") })}
        />
      </div>
      {item.packages.map((box, i) => (
        <div key={i} className={stack + " border-t border-border pt-4"}>
          <div className="flex items-center justify-between">
            <strong>
              {en ? "Package" : "Упаковка"} {i + 1}
            </strong>
            <Remove
              en={en}
              click={() =>
                patch({ packages: item.packages.filter((_, k) => k !== i) })
              }
            />
          </div>
          <div className={pair}>
            {(
              [
                "count",
                "length_cm",
                "height_cm",
                "width_cm",
                "weight_kg",
              ] as const
            ).map((key, j) => (
              <Text
                key={key}
                type="number"
                min={j ? 0 : 1}
                step={j ? "any" : 1}
                label={
                  (en
                    ? [
                        "Count",
                        "Length, cm",
                        "Height, cm",
                        "Width, cm",
                        "Weight, kg",
                      ]
                    : [
                        "Количество",
                        "Длина, см",
                        "Высота, см",
                        "Ширина, см",
                        "Вес, кг",
                      ])[j]
                }
                value={box[key]}
                onChange={(v) =>
                  patch({
                    packages: item.packages.map((b, k) =>
                      k === i ? { ...b, [key]: v } : b,
                    ),
                  })
                }
              />
            ))}
          </div>
        </div>
      ))}
      <Add
        label={en ? "Add package" : "Добавить упаковку"}
        click={() =>
          patch({
            packages: [
              ...item.packages,
              {
                count: "1",
                width_cm: "",
                length_cm: "",
                height_cm: "",
                weight_kg: "",
              },
            ],
          })
        }
      />
    </Panel>
  );
}
