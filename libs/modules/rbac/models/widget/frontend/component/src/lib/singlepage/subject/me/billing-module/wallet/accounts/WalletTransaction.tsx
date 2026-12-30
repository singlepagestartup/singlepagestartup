import { Fragment } from "react";
import { Check } from "lucide-react";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import type { IAccountReceipt } from "@sps/rbac/models/subject/sdk/model";
import { variant } from "./interface";
import { CopyIdentifier } from "./CopyIdentifier";
import { TransactionTable, TransactionRow } from "./TransactionTable";

interface IProps {
  receipt: IAccountReceipt;
  walletId: string;
  walletTitle: string;
  label: string;
  totals: IAccountReceipt["totals"];
  changes: Pick<
    IAccountReceipt["movements"][number],
    "currencyId" | "amount"
  >[];
  language: string;
  bankTitle?: string;
  currencyCode: (id: string) => string;
}

export function WalletTransaction({
  receipt,
  walletId,
  walletTitle,
  label,
  totals,
  changes,
  language,
  bankTitle,
  currencyCode,
}: IProps) {
  const ru = language === "ru";
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const money = (value: string, currencyId: string) =>
    amount(value) + " " + currencyCode(currencyId);
  const reservation = receipt.reservationAmounts?.find(
    (line) => line.walletId === walletId,
  );
  const operator = receipt.storeTitle || bankTitle || receipt.storeId;
  const posted = receipt.status === "posted";
  const status =
    receipt.kind === "reserve"
      ? label
      : posted
        ? ru
          ? "Проведено"
          : "Posted"
        : receipt.status;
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

  const accounts = [
    {
      party: "sender",
      label: ru ? "Счёт отправителя" : "Sender account",
      id: receipt.senderWalletId,
      title: undefined,
    },
    {
      party: "recipient",
      label: ru ? "Счёт получателя" : "Recipient account",
      id: receipt.recipientWalletId,
      title: receipt.recipientStoreTitle,
    },
  ] as const;
  const identifiers: [string, string | undefined][] = [
    [ru ? "Кто подтвердил (ID)" : "Confirmed by (ID)", receipt.initiatorId],
    [
      ru ? "Агент-получатель" : "Agent receiving payment",
      receipt.agentSubjectId,
    ],
    [ru ? "ID предложения банка" : "Bank offer ID", receipt.offerId],
    [ru ? "ID версии условий" : "Terms version ID", receipt.versionId],
  ];

  return (
    <article
      data-module="billing"
      data-model="transaction"
      data-id={receipt.id}
      data-variant={variant}
      className="grid min-w-0 gap-6"
    >
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-4">
        <div className="grid min-w-0 gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="min-w-0 break-words text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
              {changes.length
                ? changes.map((line, i) => (
                    <div key={line.currencyId + "-" + i}>
                      {!line.amount.startsWith("-") &&
                        /[1-9]/.test(line.amount) &&
                        "+"}
                      {money(line.amount, line.currencyId)}
                    </div>
                  ))
                : reservation
                  ? money(reservation.amount, reservation.currencyId)
                  : label}
            </div>
            {status && (
              <span
                className={
                  posted
                    ? "inline-flex items-center gap-1 rounded-full bg-primary/20 px-2.5 py-1 text-xs font-medium"
                    : "rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
                }
              >
                {posted && <Check aria-hidden className="size-3.5" />}
                {status}
              </span>
            )}
          </div>
          <time
            className="text-sm text-muted-foreground"
            dateTime={receipt.createdAt}
          >
            {new Date(receipt.createdAt).toLocaleString(language, {
              dateStyle: "long",
              timeStyle: "medium",
            })}
          </time>
        </div>
        <div className="grid min-w-0 gap-1.5 sm:justify-items-end">
          <h2 className="text-sm font-medium">
            {ru ? "ID транзакции" : "Transaction ID"}
          </h2>
          <CopyIdentifier
            key={receipt.id}
            value={receipt.id}
            kind="transaction"
            language={language}
          />
        </div>
      </header>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2 lg:gap-8">
        <TransactionTable
          title={receipt.kind === "reserve" ? (ru ? "Резерв" : "Hold") : label}
        >
          <TransactionRow label={ru ? "Название счёта" : "Account name"}>
            {walletTitle}
          </TransactionRow>
          {operator && (
            <TransactionRow
              label={
                receipt.workPayer
                  ? ru
                    ? "Магазин"
                    : "Store"
                  : receipt.kind === "transfer" || receipt.kind === "exchange"
                    ? ru
                      ? "Банк"
                      : "Bank"
                    : ru
                      ? "Исполнитель"
                      : "Operator"
              }
            >
              {operator}
            </TransactionRow>
          )}
          {receipt.workPayer && (
            <TransactionRow label={ru ? "Плательщик" : "Payer"}>
              {receipt.workPayer === "customer"
                ? ru
                  ? "Клиент"
                  : "Customer"
                : ru
                  ? "Магазин"
                  : "Store"}
            </TransactionRow>
          )}
          {purpose && (
            <TransactionRow label={ru ? "Основание" : "Purpose"}>
              {purpose}
            </TransactionRow>
          )}
          {reservation && (
            <>
              <TransactionRow
                label={
                  reservation.advance
                    ? ru
                      ? "Сумма аванса"
                      : "Advance amount"
                    : ru
                      ? "Исходная сумма резерва"
                      : "Original hold amount"
                }
              >
                {money(reservation.amount, reservation.currencyId)}
              </TransactionRow>
              {reservation.chargedAmount !== undefined && (
                <TransactionRow
                  label={ru ? "Стоимость обращения" : "Request cost"}
                >
                  {money(reservation.chargedAmount, reservation.currencyId)}
                </TransactionRow>
              )}
            </>
          )}
          {receipt.kind === "exchange" && receipt.rate && (
            <TransactionRow label={ru ? "Курс обмена" : "Exchange rate"}>
              {amount(receipt.rate)}
            </TransactionRow>
          )}
          {totals?.map((line) => (
            <Fragment key={line.currencyId}>
              {/[1-9]/.test(line.debited) && (
                <TransactionRow label={ru ? "Списано" : "Debited"}>
                  {money(line.debited, line.currencyId)}
                </TransactionRow>
              )}
              {/[1-9]/.test(line.credited) && (
                <TransactionRow label={ru ? "Зачислено" : "Credited"}>
                  {money(line.credited, line.currencyId)}
                </TransactionRow>
              )}
            </Fragment>
          ))}
          {receipt.historicalTerms === "unknown" && (
            <TransactionRow label={ru ? "Условия" : "Terms"}>
              {ru
                ? "Условия на дату операции не сохранены"
                : "Historical terms were not recorded"}
            </TransactionRow>
          )}
        </TransactionTable>
        {(accounts.some(({ id }) => id) ||
          identifiers.some(([, id]) => id)) && (
          <TransactionTable
            title={ru ? "Реквизиты операции" : "Operation details"}
          >
            {accounts.map(
              ({ party, label: accountLabel, id, title }) =>
                id && (
                  <TransactionRow key={party} label={accountLabel}>
                    <div className="grid min-w-0 justify-items-end gap-1">
                      {id === walletId ? (
                        <span>{ru ? "Этот счёт" : "This account"}</span>
                      ) : (
                        title && <span>{title}</span>
                      )}
                      <CopyIdentifier
                        key={id}
                        value={id}
                        kind="wallet"
                        party={party}
                        language={language}
                      />
                    </div>
                  </TransactionRow>
                ),
            )}
            {identifiers.map(
              ([name, id]) =>
                id && (
                  <TransactionRow key={name} label={name}>
                    <code className="inline-block max-w-full select-all break-words text-balance font-mono text-xs font-normal xl:text-sm">
                      {id}
                    </code>
                  </TransactionRow>
                ),
            )}
          </TransactionTable>
        )}
        {receipt.fees?.map((fee) => (
          <TransactionTable key={fee.id} title={ru ? "Комиссия" : "Fee"}>
            <TransactionRow label={ru ? "Сумма" : "Amount"}>
              {money(fee.amount, fee.currencyId)}
            </TransactionRow>
            {fee.formula && (
              <TransactionRow label={ru ? "Расчёт" : "Calculation"}>
                {fee.formula}
              </TransactionRow>
            )}
            {fee.payer && (
              <TransactionRow label={ru ? "Плательщик" : "Payer"}>
                {fee.payer === "sender"
                  ? ru
                    ? "Отправитель"
                    : "Sender"
                  : ru
                    ? "Получатель"
                    : "Recipient"}
              </TransactionRow>
            )}
            {fee.recipientStoreId && (
              <TransactionRow label={ru ? "Получатель" : "Recipient"}>
                <code className="inline-block max-w-full select-all break-words text-balance font-mono text-xs">
                  {fee.recipientStoreId}
                </code>
              </TransactionRow>
            )}
            {fee.refundable !== null && (
              <TransactionRow label={ru ? "Возврат комиссии" : "Refundable"}>
                {fee.refundable ? (ru ? "Да" : "Yes") : ru ? "Нет" : "No"}
              </TransactionRow>
            )}
          </TransactionTable>
        ))}
      </div>
    </article>
  );
}
