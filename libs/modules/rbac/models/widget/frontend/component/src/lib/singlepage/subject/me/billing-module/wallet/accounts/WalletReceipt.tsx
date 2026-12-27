import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import type { IAccountReceipt } from "@sps/rbac/models/subject/sdk/model";
import { variant } from "./interface";

export function WalletReceipt({
  receipt,
  walletId,
  status,
  language,
  bankTitle,
  currencyCode,
}: {
  receipt: IAccountReceipt;
  walletId: string;
  status?: string;
  language: string;
  bankTitle?: string;
  currencyCode: (id: string) => string;
}) {
  const ru = language === "ru";
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const reservation = receipt.reservationAmounts?.find(
    (line) => line.walletId === walletId,
  );
  const purposeLabels: Record<string, string> = {
    "test-deposit": ru ? "Тестовое пополнение" : "Test deposit",
    "card-deposit": ru ? "Пополнение с карты" : "Card deposit",
    "agent-work-payout": ru ? "Выплата за работу агента" : "Agent payout",
    "customer-work-payment": ru
      ? "Оплата услуги магазина"
      : "Store service payment",
    "agent-work": ru ? "Работа агента" : "Agent work",
    "customer-work-hold": ru ? "Резерв на обращение" : "Customer request hold",
  };
  const purpose =
    receipt.purpose && (purposeLabels[receipt.purpose] ?? receipt.purpose);
  return (
    <article
      data-module="billing"
      data-model="transaction"
      data-id={receipt.id}
      data-variant={variant}
      className="space-y-2 break-words"
    >
      <h3 className="break-all text-xl font-semibold">
        {ru ? "Квитанция" : "Receipt"} № {receipt.id}
      </h3>
      <p>
        {new Date(receipt.createdAt).toLocaleString(language)} · {status}
      </p>
      {receipt.initiatorId && (
        <p>
          {ru ? "Инициатор" : "Initiator"} · {receipt.initiatorId}
        </p>
      )}
      {reservation && (
        <div>
          <p>
            {reservation.advance
              ? ru
                ? "Сумма аванса"
                : "Advance amount"
              : ru
                ? "Исходная сумма резерва"
                : "Original hold amount"}{" "}
            · {amount(reservation.amount)}{" "}
            {currencyCode(reservation.currencyId)}
          </p>
          {reservation.chargedAmount !== undefined && (
            <p>
              {ru ? "Стоимость обращения" : "Request cost"} ·{" "}
              {amount(reservation.chargedAmount)}{" "}
              {currencyCode(reservation.currencyId)}
            </p>
          )}
        </div>
      )}
      {(receipt.storeTitle || bankTitle || receipt.storeId) && (
        <p>
          {receipt.workPayer
            ? ru
              ? "Магазин"
              : "Store"
            : ru
              ? "Исполнитель"
              : "Operator"}{" "}
          · {receipt.storeTitle || bankTitle || receipt.storeId}
        </p>
      )}
      {receipt.workPayer && (
        <p>
          {ru ? "Оплата со счёта" : "Paid from"} ·{" "}
          {receipt.workPayer === "customer"
            ? ru
              ? "Клиент"
              : "Customer"
            : ru
              ? "Магазин"
              : "Store"}
        </p>
      )}
      {receipt.agentSubjectId && (
        <p className="break-all">
          {ru ? "Агент-получатель" : "Agent receiving payment"} ·{" "}
          {receipt.agentSubjectId}
        </p>
      )}
      {purpose && (
        <p>
          {ru ? "Основание" : "Purpose"} · {purpose}
        </p>
      )}
      {receipt.historicalTerms === "unknown" && (
        <p>
          {ru
            ? "Исторические условия операции не записаны."
            : "The historical terms were not recorded."}
        </p>
      )}
      {receipt.offerId && (
        <p className="break-all">
          {ru ? "Предложение" : "Offer"} · {receipt.offerId}
        </p>
      )}
      {receipt.versionId && (
        <p className="break-all">
          {ru ? "Версия" : "Version"} · {receipt.versionId}
        </p>
      )}
      {receipt.rate && (
        <p>
          {ru ? "Принятый курс" : "Accepted rate"} · {amount(receipt.rate)}
        </p>
      )}
      {receipt.monetaryQuantity && (
        <p>
          {ru ? "Принятая сумма" : "Accepted quantity"} ·{" "}
          {amount(receipt.monetaryQuantity)}
        </p>
      )}
      {receipt.totals?.length
        ? receipt.totals.map((line) => (
            <div
              key={line.walletId + line.currencyId}
              className="rounded-md bg-[#f4f6ef] p-3 text-sm"
            >
              <strong className="break-all">
                {line.walletId} · {currencyCode(line.currencyId)}
              </strong>
              <p>
                {ru ? "Списано" : "Debited"} {amount(line.debited)} ·{" "}
                {ru ? "Зачислено" : "Credited"} {amount(line.credited)} ·{" "}
                {ru ? "Изменение" : "Net change"} {amount(line.net)}
              </p>
            </div>
          ))
        : receipt.movements.map((m, i) => (
            <p key={i} className="break-all">
              {m.walletId} · {amount(m.amount)} {currencyCode(m.currencyId)}
            </p>
          ))}
      {receipt.fees?.map((fee) => (
        <div key={fee.id} className="rounded-md border p-3 text-sm">
          <strong>
            {ru ? "Комиссия" : "Fee"} {amount(fee.amount)}{" "}
            {currencyCode(fee.currencyId)}
          </strong>
          <p>{fee.formula}</p>
          {fee.payer && (
            <p>
              {ru ? "Плательщик" : "Payer"} ·{" "}
              {fee.payer === "sender"
                ? ru
                  ? "отправитель"
                  : "sender"
                : ru
                  ? "получатель"
                  : "recipient"}
            </p>
          )}
          {fee.recipientStoreId && (
            <p className="break-all">
              {ru ? "Получатель комиссии" : "Fee recipient"} ·{" "}
              {fee.recipientStoreId}
            </p>
          )}
          {fee.refundable !== null && (
            <p>
              {fee.refundable
                ? ru
                  ? "Подлежит возврату"
                  : "Refundable"
                : ru
                  ? "Удерживается при возврате"
                  : "Nonrefundable"}
            </p>
          )}
        </div>
      ))}
    </article>
  );
}
