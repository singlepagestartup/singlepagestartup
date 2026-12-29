"use client";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { Button } from "@sps/shared-ui-shadcn/button";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IAccountOrderMovement } from "@sps/rbac/models/subject/sdk/model";
import { memo, useCallback, useId, useState } from "react";

const initialSettlementCount = 5;

interface IWalletPaymentProps {
  row: IAccountOrderMovement;
  language: string;
  currencyCode: (id: string) => string;
}

const WalletPayment = memo(function WalletPayment({
  row,
  language,
  currencyCode: code,
}: IWalletPaymentProps) {
  const ru = language === "ru";
  const feePayers = {
    sender: ru ? "Покупатель" : "Buyer",
    recipient: ru ? "Магазин" : "Store",
  };
  const purposes: Record<string, string> = {
    purchase: ru ? "Оплата" : "Payment",
    refund: ru ? "Возврат" : "Refund",
    "work-expense": ru ? "Расход по работе" : "Work expense",
    "service-fee": ru ? "Комиссия" : "Fee",
    "fee-refund": ru ? "Возврат комиссии" : "Fee refund",
    "exchange-debit": ru ? "Списано при обмене" : "Exchange debit",
    "exchange-credit": ru ? "Зачислено при обмене" : "Exchange credit",
  };
  return (
    <article className="grid gap-2 border-b pb-3 last:border-0">
      <strong>
        {row.allocationStatus === "unallocated"
          ? ru
            ? "Требует распределения"
            : "Awaiting allocation"
          : row.allocationStatus === "legacy"
            ? ru
              ? "Расход по задаче"
              : "Task expense"
            : row.provider === "dummy" && row.purpose === "purchase"
              ? ru
                ? "Тестовая оплата"
                : "Test payment"
              : purposes[row.purpose] || row.purpose}{" "}
        · {formatCurrencyAmount(row.amount, language)} {code(row.currencyId)}
      </strong>
      <p className="break-all">
        {row.invoiceId && row.transactionId === null
          ? ru
            ? "Счёт"
            : "Invoice"
          : ru
            ? "Квитанция"
            : "Receipt"}{" "}
        № {row.receiptId}
      </p>
      {row.providerPaymentId && (
        <p className="break-all">
          {ru ? "Платёж" : "Payment"} {row.provider} № {row.providerPaymentId}
        </p>
      )}
      {row.providerChargeId &&
        row.providerChargeId !== row.providerPaymentId && (
          <p className="break-all">
            {ru ? "Списание" : "Charge"} {row.provider} № {row.providerChargeId}
          </p>
        )}
      {row.providerBalanceTransactionId && (
        <p className="break-all">
          {ru ? "Операция по балансу" : "Balance transaction"} {row.provider} №{" "}
          {row.providerBalanceTransactionId}
        </p>
      )}
      {row.providerPayments?.map((payment) => (
        <div key={payment.invoicePaymentId} className="grid gap-1 break-all">
          <p>
            {ru ? "Зачтено по счёту" : "Applied to invoice"} ·{" "}
            {formatCurrencyAmount(payment.amount, language)}{" "}
            {code(row.currencyId)} · {payment.invoicePaymentId}
          </p>
          {payment.paymentId && payment.paymentId !== row.providerPaymentId && (
            <p>
              {ru ? "Платёж" : "Payment"} {row.provider} № {payment.paymentId}
            </p>
          )}
          {payment.chargeId &&
            payment.chargeId !== payment.paymentId &&
            payment.chargeId !== row.providerChargeId && (
              <p>
                {ru ? "Списание" : "Charge"} {row.provider} № {payment.chargeId}
              </p>
            )}
          {payment.balanceTransactionId &&
            payment.balanceTransactionId !==
              row.providerBalanceTransactionId && (
              <p>
                {ru ? "Операция по балансу" : "Balance transaction"}{" "}
                {row.provider} № {payment.balanceTransactionId}
              </p>
            )}
        </div>
      ))}
      {(row.feePayer || row.feeRecipientStoreId) && (
        <dl className="grid gap-1">
          {row.feePayer && (
            <div className="flex flex-wrap gap-2">
              <dt>{ru ? "Плательщик комиссии" : "Fee payer"}</dt>
              <dd>{feePayers[row.feePayer]}</dd>
            </div>
          )}
          {row.feeRecipientStoreId && (
            <div className="flex flex-wrap gap-2">
              <dt>{ru ? "Получатель комиссии" : "Fee recipient"}</dt>
              <dd className="break-all">{row.feeRecipientStoreId}</dd>
            </div>
          )}
        </dl>
      )}
      {row.exchangeTerms && (
        <dl className="grid gap-1 rounded-md bg-[#f4f6ef] p-3">
          {[
            [ru ? "Банк" : "Bank", row.exchangeTerms.storeId],
            ["SKU", row.exchangeTerms.sku],
            [
              ru ? "Версия предложения" : "Offer version",
              row.exchangeTerms.versionId,
            ],
            [
              ru ? "Сторона банка" : "Bank side",
              row.exchangeTerms.side === "bid"
                ? ru
                  ? "Покупка"
                  : "Buy"
                : ru
                  ? "Продажа"
                  : "Sell",
            ],
            [
              ru ? "Принятый курс" : "Accepted rate",
              formatCurrencyAmount(row.exchangeTerms.rate, language) +
                " " +
                (row.exchangeTerms.side === "bid"
                  ? code(row.exchangeTerms.targetCurrencyId) +
                    " / " +
                    code(row.exchangeTerms.sourceCurrencyId)
                  : code(row.exchangeTerms.sourceCurrencyId) +
                    " / " +
                    code(row.exchangeTerms.targetCurrencyId)),
            ],
            [
              ru ? "Списано" : "Debited",
              formatCurrencyAmount(row.exchangeTerms.debit, language) +
                " " +
                code(row.exchangeTerms.sourceCurrencyId),
            ],
            [
              ru ? "Зачислено" : "Credited",
              formatCurrencyAmount(row.exchangeTerms.credit, language) +
                " " +
                code(row.exchangeTerms.targetCurrencyId),
            ],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-wrap gap-2">
              <dt>{label}</dt>
              <dd className="break-all">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {row.originalReceiptId && (
        <p className="break-all">
          {ru ? "Исходная квитанция" : "Original receipt"} №{" "}
          {row.originalReceiptId}
        </p>
      )}
      {row.refundedAmount && (
        <p>
          {ru ? "Возвращено" : "Refunded"} ·{" "}
          {formatCurrencyAmount(row.refundedAmount, language)}{" "}
          {code(row.currencyId)}
        </p>
      )}
    </article>
  );
});

interface IWalletPaymentsProps {
  subjectId: string;
  orderId: string;
  storeId?: string;
  language: string;
}

export function WalletPayments({
  subjectId,
  orderId,
  storeId,
  language,
}: IWalletPaymentsProps) {
  const [expandedOrderId, setExpandedOrderId] = useState<string>();
  const listId = useId();
  const expanded = expandedOrderId === orderId;
  const personal = api.ecommerceModuleOrderFindByIdPaymentFind({
    id: subjectId,
    ecommerceModuleOrderId: orderId,
    enabled: !storeId,
  });
  const merchant = api.ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind({
    id: subjectId,
    ecommerceModuleStoreId: storeId ?? "",
    ecommerceModuleOrderId: orderId,
    enabled: Boolean(storeId),
  });
  const reading = storeId ? merchant : personal;
  const overview = api.billingModuleWalletFind({
    id: subjectId,
    enabled: Boolean(reading.data?.length),
  });
  const currencies = overview.data?.currencies;
  const currencyCode = useCallback(
    (id: string) =>
      currencies?.find((currency) => currency.id === id)?.code ?? id,
    [currencies],
  );
  const ru = language === "ru";
  if (reading.isError)
    return (
      <p role="status" className="text-sm">
        {ru
          ? "Расчёты по заказу недоступны."
          : "Order settlements are unavailable."}
      </p>
    );
  if (!reading.data?.length) return null;
  const rows = expanded
    ? reading.data
    : reading.data.slice(0, initialSettlementCount);
  return (
    <section
      className="grid gap-3 rounded-xl border bg-white p-4 text-sm"
      aria-labelledby={`${listId}-heading`}
    >
      <h2 id={`${listId}-heading`} className="text-lg font-semibold">
        {ru ? "Расчёты по заказу" : "Order settlements"}
      </h2>
      <div id={listId} className="grid gap-3">
        {rows.map((row) => (
          <WalletPayment
            key={row.id}
            row={row}
            language={language}
            currencyCode={currencyCode}
          />
        ))}
      </div>
      {reading.data.length > initialSettlementCount && (
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpandedOrderId(expanded ? undefined : orderId)}
        >
          {expanded
            ? ru
              ? "Свернуть"
              : "Show less"
            : ru
              ? "Показать ещё"
              : "Show more"}
        </Button>
      )}
    </section>
  );
}
