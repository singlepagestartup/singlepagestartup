"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { CopyIdentifier } from "./CopyIdentifier";
import { TransactionTable, TransactionRow } from "./TransactionTable";
import { variant } from "./interface";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";

import type {
  IAccountOffer,
  IAccountPayment,
  IAccountQuote,
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";

import { WalletExchange } from "./WalletExchange";
import { WalletTransfer } from "./WalletTransfer";

interface IProps {
  subjectId: string;
  language: string;
  kind: "transfer" | "exchange";
  wallet: IAccountWallet;
  currencyId: string;
  offers: IAccountOffer[];
  exchangeSources?: string[];
  currencies: IWalletOverview["currencies"];
  onDenied?: (message: string) => void;
  onSuccess: () => void;
  onReceipt: (id: string) => void;
}

export function WalletOperation(props: IProps) {
  const [result, setResult] = useState<{
    quote: IAccountQuote;
    receipt: IAccountPayment;
    recipientWalletId?: string;
  }>();
  const confirmed = (
    quote: IAccountQuote,
    receipt: IAccountPayment,
    recipientWalletId?: string,
  ) => {
    setResult({ quote, receipt, recipientWalletId });
    props.onSuccess();
  };
  if (result) {
    const { quote, receipt } = result;
    const { wallet, language, currencies, onReceipt } = props;
    const ru = language === "ru";
    const transfer = props.kind === "transfer";
    const title = transfer
      ? ru
        ? "Перевод выполнен"
        : "Transfer complete"
      : ru
        ? "Обмен выполнен"
        : "Exchange complete";
    const money = ({ amount, currencyId }: IAccountQuote["credit"]) =>
      formatCurrencyAmount(amount, language) +
      " " +
      (currencies.find((c) => c.id === currencyId)?.code ?? currencyId);
    return (
      <article
        data-module="billing"
        data-model="transaction"
        data-id={receipt.receiptId}
        data-variant={variant}
        aria-live="polite"
        aria-label={title}
        className="grid min-w-0 justify-items-center gap-5 break-words"
      >
        <header className="grid min-w-0 justify-items-center gap-2 text-center">
          <span className="mb-1 grid size-12 place-items-center rounded-full bg-primary/25">
            <Check aria-hidden className="size-6" />
          </span>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {money(quote.credit)}
          </p>
        </header>
        <TransactionTable title={ru ? "Детали операции" : "Operation details"}>
          {result.recipientWalletId && (
            <TransactionRow
              label={ru ? "Счёт получателя" : "Recipient account"}
            >
              <code className="inline-block max-w-full select-all break-words text-balance font-mono text-xs font-normal sm:text-sm">
                {result.recipientWalletId}
              </code>
            </TransactionRow>
          )}
          {wallet.bank?.id === quote.storeId && (
            <TransactionRow label={ru ? "Банк" : "Bank"}>
              {wallet.bank.title}
            </TransactionRow>
          )}
          <TransactionRow label={ru ? "Списано" : "Debited"}>
            {money(quote.debit)}
          </TransactionRow>
          {!quote.fees.length && (
            <TransactionRow label={ru ? "Комиссия" : "Fee"}>
              {ru ? "Без комиссии" : "No fee"}
            </TransactionRow>
          )}
          {quote.fees.map((fee, i) => (
            <TransactionRow
              key={fee.currencyId + "-" + i}
              label={
                fee.payer === "recipient"
                  ? ru
                    ? "Комиссия получателя"
                    : "Recipient fee"
                  : ru
                    ? "Комиссия"
                    : "Fee"
              }
            >
              {money(fee)}
            </TransactionRow>
          ))}
          <TransactionRow
            label={
              transfer
                ? ru
                  ? "Зачислено получателю"
                  : "Recipient received"
                : ru
                  ? "Зачислено"
                  : "Credited"
            }
          >
            {money(quote.credit)}
          </TransactionRow>
        </TransactionTable>
        <div className="grid min-w-0 w-full justify-items-center gap-2">
          <p className="text-xs text-muted-foreground">
            {ru ? "ID транзакции" : "Transaction ID"}
          </p>
          <CopyIdentifier
            value={receipt.receiptId}
            kind="transaction"
            language={language}
          />
        </div>
        <Button
          type="button"
          className="w-fit"
          onClick={() => onReceipt(receipt.receiptId)}
        >
          {ru ? "Открыть транзакцию" : "View transaction"}
        </Button>
        {receipt.orderId && (
          <Link
            className="text-sm underline underline-offset-4"
            href={`/${language}/rbac/subjects/orders/${receipt.orderId}`}
          >
            {ru ? "Заказ на обмен" : "Exchange order"}
          </Link>
        )}
      </article>
    );
  }
  if (props.kind === "exchange")
    return (
      <WalletExchange
        sourceIds={props.exchangeSources ?? props.wallet.currencyIds}
        subjectId={props.subjectId}
        language={props.language}
        wallet={props.wallet}
        currencyId={props.currencyId}
        offers={props.offers}
        currencies={props.currencies}
        onDenied={props.onDenied}
        onConfirmed={confirmed}
      />
    );

  return (
    <WalletTransfer
      subjectId={props.subjectId}
      language={props.language}
      wallet={props.wallet}
      currencyId={props.currencyId}
      currencies={props.currencies}
      offers={props.offers}
      onDenied={props.onDenied}
      onConfirmed={confirmed}
    />
  );
}
