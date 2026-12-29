"use client";
import { orderCheckoutProviders } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import { FormField, Select } from "@sps/ui-adapter";
import { useEffect } from "react";
import { useController } from "react-hook-form";
import type { IReceiptEmailProps } from "./interface";

export function depositPaymentProviders(
  allowed: readonly string[] | undefined,
) {
  return orderCheckoutProviders.filter((provider) =>
    allowed?.includes(provider),
  );
}

interface ICheckoutProviderProps {
  providers: readonly string[];
  deposit: boolean;
  language: string;
  form: IReceiptEmailProps["form"];
  inputClassName?: string;
}

function DepositProvider({
  providers,
  language,
  form,
  inputClassName,
}: Omit<ICheckoutProviderProps, "deposit">) {
  const ru = language === "ru";
  const { field } = useController({ name: "provider", control: form.control });
  const selected = providers.includes(field.value)
    ? field.value
    : (providers[0] ?? "");
  const { value, onChange } = field;
  useEffect(() => {
    if (value !== selected) onChange(selected);
  }, [value, selected, onChange]);
  if (!selected)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {ru
          ? "Сейчас нет доступных способов пополнения."
          : "No deposit payment methods are currently available."}
      </p>
    );
  const label = ru ? "Способ оплаты" : "Payment method";
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <Select
        ui="shadcn"
        aria-label={label}
        value={selected}
        onValueChange={onChange}
        options={providers.map((provider) => ({
          value: provider,
          label:
            provider === "dummy"
              ? ru
                ? "Тестовая оплата (dummy)"
                : "Test payment (dummy)"
              : provider,
        }))}
        className={inputClassName}
      />
    </label>
  );
}

export function CheckoutProvider({
  deposit,
  ...props
}: ICheckoutProviderProps) {
  if (deposit) return <DepositProvider {...props} />;
  const { language, providers, form, inputClassName } = props;
  const ru = language === "ru";
  return (
    <FormField
      ui="shadcn"
      type="select"
      name="provider"
      form={form}
      label={ru ? "Способ оплаты" : "Payment method"}
      placeholder={ru ? "Выберите способ оплаты" : "Select a payment method"}
      options={providers.map((provider) => [provider, provider])}
      inputClassName={inputClassName}
    />
  );
}

interface IDepositTestPayment {
  walletId: string;
  paid: boolean;
  orderId?: string;
}

export function depositTestPayment(
  walletId: string | undefined,
  invoices: { provider?: string | null; status?: string | null }[],
  orderId?: string,
): IDepositTestPayment | undefined {
  if (
    !walletId ||
    !invoices.length ||
    !invoices.every((invoice) => invoice.provider === "dummy")
  )
    return undefined;
  return {
    walletId,
    paid: invoices.every((invoice) => invoice.status === "paid"),
    orderId,
  };
}

export function DepositTestPaymentResult({
  payment,
  language,
}: {
  payment: IDepositTestPayment;
  language: string;
}) {
  const ru = language === "ru";
  const account = `/${language}/rbac/subjects`;
  return (
    <div className="grid gap-3 rounded-xl border border-border p-4 text-sm">
      <p role="status">
        {payment.paid
          ? ru
            ? "Тестовый платёж подтверждён."
            : "Test payment confirmed."
          : ru
            ? "Тестовый платёж отправлен. Статус платежа можно проверить в заказах. Баланс обновится после подтверждения."
            : "Test payment submitted. Check your orders for the payment status. The balance updates after confirmation."}
      </p>
      <div className="flex flex-wrap gap-4">
        <a
          className="font-medium underline"
          href={`${account}/billing-module/wallets/${encodeURIComponent(payment.walletId)}`}
        >
          {ru ? "Проверить баланс" : "Check balance"}
        </a>
        <a
          className="font-medium underline"
          href={`${account}/orders${payment.orderId ? "/" + encodeURIComponent(payment.orderId) : ""}`}
        >
          {ru ? "Проверить заказ" : "Check order"}
        </a>
      </div>
    </div>
  );
}
