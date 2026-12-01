"use client";
import { useId, useState } from "react";
import Decimal from "decimal.js";
import type { IBankFee } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IWalletOverview } from "@sps/rbac/models/subject/sdk/model";
import { Button, Checkbox, Input } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";

const Money = Decimal.clone({
  precision: 128,
  rounding: Decimal.ROUND_HALF_UP,
});
const number = /^(0|[1-9]\d{0,25})([.,]\d{1,18})?$/;
interface IProps {
  fee: IBankFee;
  language: string;
  currencies: IWalletOverview["currencies"];
  sourceId?: string;
  targetId?: string;
  disabled: boolean;
  onChange: (fee: IBankFee) => void;
  onRemove: () => void;
}
export function BankFeeFields({
  fee,
  language,
  currencies,
  sourceId,
  targetId,
  disabled,
  onChange,
  onRemove,
}: IProps) {
  const ru = language === "ru";
  const refundableId = useId();
  const [sample, setSample] = useState("1000");
  const currency = currencies.find(
    (c) => c.id === (fee.basis === "source" ? sourceId : targetId),
  );
  const price = number.test(fee.value)
    ? new Money(fee.value.replace(",", "."))
    : undefined;
  const quantity = number.test(sample)
    ? new Money(sample.replace(",", "."))
    : undefined;
  const invalid =
    !!fee.value &&
    (!price ||
      (fee.kind === "fixed" && currency && price.dp() > currency.precision));
  const preview =
    !invalid && price && currency && (fee.kind === "fixed" || quantity)
      ? (fee.kind === "fixed" ? price : quantity!.times(price).div(100))
          .toDecimalPlaces(currency.precision)
          .toFixed()
      : undefined;
  return (
    <fieldset
      disabled={disabled}
      className="grid gap-3 rounded-md border p-3 sm:grid-cols-2"
    >
      <legend className="px-1 font-semibold">{ru ? "Комиссия" : "Fee"}</legend>
      <label className="grid gap-1">
        {ru ? "Цена услуги" : "Service price"}
        <Select
          ui="shadcn"
          aria-label={ru ? "Цена услуги" : "Service price"}
          value={fee.kind}
          onValueChange={(v) =>
            onChange({ ...fee, kind: v === "fixed" ? "fixed" : "percentage" })
          }
          options={[
            {
              value: "fixed",
              label: ru ? "Фиксированная сумма" : "Fixed amount",
            },
            { value: "percentage", label: ru ? "Процент" : "Percentage" },
          ]}
        />
      </label>
      <label className="grid gap-1">
        {fee.kind === "fixed"
          ? ru
            ? "Сумма комиссии"
            : "Fee amount"
          : ru
            ? "Ставка, %"
            : "Rate, %"}
        <Input
          required
          maxLength={45}
          inputMode="decimal"
          pattern="[0-9]+([.,][0-9]{1,18})?"
          aria-invalid={Boolean(invalid)}
          ref={(node) =>
            node?.setCustomValidity(
              invalid
                ? ru
                  ? "Проверьте сумму или ставку комиссии."
                  : "Check the fee amount or rate."
                : "",
            )
          }
          value={fee.value}
          onChange={(e) => onChange({ ...fee, value: e.target.value })}
        />
      </label>
      <label className="grid gap-1">
        {ru ? "База расчёта" : "Fee basis"}
        <Select
          ui="shadcn"
          aria-label={ru ? "База расчёта" : "Fee basis"}
          value={fee.basis}
          onValueChange={(v) =>
            onChange({ ...fee, basis: v === "source" ? "source" : "target" })
          }
          options={[
            { value: "source", label: ru ? "Сумма списания" : "Debit amount" },
            {
              value: "target",
              label: ru ? "Сумма зачисления" : "Credit amount",
            },
          ]}
        />
      </label>
      <label className="grid gap-1">
        {ru ? "Плательщик" : "Fee payer"}
        <Select
          ui="shadcn"
          aria-label={ru ? "Плательщик" : "Fee payer"}
          value={fee.payer}
          onValueChange={(v) =>
            onChange({ ...fee, payer: v === "sender" ? "sender" : "recipient" })
          }
          options={[
            { value: "sender", label: ru ? "Отправитель" : "Sender" },
            { value: "recipient", label: ru ? "Получатель" : "Recipient" },
          ]}
        />
      </label>
      <label className="grid gap-1">
        {ru ? "Магазин — получатель комиссии" : "Fee recipient store"}
        <Input
          placeholder={ru ? "Текущий магазин" : "Current store"}
          value={fee.recipientStoreId ?? ""}
          onChange={(e) =>
            onChange({
              ...fee,
              recipientStoreId: e.target.value.trim() || undefined,
            })
          }
        />
      </label>
      <div className="flex items-center gap-2">
        <Checkbox
          id={refundableId}
          disabled={disabled}
          checked={fee.refundable}
          onCheckedChange={(checked) =>
            onChange({ ...fee, refundable: checked === true })
          }
        />
        <label htmlFor={refundableId} className="cursor-pointer py-2">
          {ru
            ? "Возвращать комиссию при возврате"
            : "Refund the fee on returns"}
        </label>
      </div>
      {fee.kind === "percentage" && (
        <label className="grid gap-1">
          {ru ? "Сумма до комиссии для примера" : "Example amount before fees"}{" "}
          {currency?.code}
          <Input
            inputMode="decimal"
            maxLength={45}
            value={sample}
            onChange={(e) => setSample(e.target.value)}
          />
        </label>
      )}
      {invalid ? (
        <p role="alert">
          {ru
            ? "Проверьте сумму или ставку комиссии."
            : "Check the fee amount or rate."}
        </p>
      ) : (
        preview && (
          <output className="self-center">
            {ru ? "Комиссия в примере" : "Example fee"} · {preview}{" "}
            {currency?.code}
          </output>
        )
      )}
      <Button
        className="w-fit rounded-md"
        type="button"
        variant="outline"
        onClick={onRemove}
      >
        {ru ? "Удалить комиссию" : "Remove fee"}
      </Button>
    </fieldset>
  );
}
