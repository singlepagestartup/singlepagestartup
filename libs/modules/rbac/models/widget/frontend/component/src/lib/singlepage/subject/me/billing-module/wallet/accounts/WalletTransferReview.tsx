"use client";
import { useEffect, useRef, useState } from "react";
import Decimal from "decimal.js";
import { Button } from "@sps/shared-ui-shadcn/button";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAccountWallet,
  IAccountQuote,
  IAccountPayment,
} from "@sps/rbac/models/subject/sdk/model";

interface IReviewProps {
  subjectId: string;
  language: string;
  wallet: IAccountWallet;
  quote: IAccountQuote;
  plan?: { id: string; expectedRemaining: string; remainingAfter: string };
  currencyCode: string;
  recipientWalletId: string;
  purpose: string;
  onEdit: () => void;
  onConfirmed: (quote: IAccountQuote, receipt: IAccountPayment) => void;
  onDenied: (message: string) => void;
}

export function WalletTransferReview({
  subjectId,
  language,
  wallet,
  quote,
  plan,
  currencyCode,
  recipientWalletId,
  purpose,
  onEdit,
  onConfirmed,
  onDenied,
}: IReviewProps) {
  const ru = language === "ru";
  const money = (n: string) =>
    formatCurrencyAmount(n, language) + " " + currencyCode;
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [operationKey] = useState(() => crypto.randomUUID());
  const submitting = useRef(false);
  const deadline = Date.parse(quote.expiresAt);
  const [expired, setExpired] = useState(() => !(deadline > Date.now()));
  useEffect(() => {
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [deadline]);
  const available =
    wallet.balances.find((b) => b.currencyId === quote.debit.currencyId)
      ?.available ?? "0";
  const insufficient = new Decimal(quote.debit.amount).gt(available);
  const blocked =
    !uncertain &&
    (expired || insufficient || quote.storeId !== wallet.bank?.id);
  async function confirm() {
    if (submitting.current || blocked) return;
    if (!uncertain && !(deadline > Date.now())) {
      setExpired(true);
      return;
    }
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const props = {
        id: subjectId,
        billingModuleWalletId: wallet.id,
        data: {
          quoteId: quote.id,
          operationKey,
          ...(plan && {
            planId: plan.id,
            expectedRemaining: plan.expectedRemaining,
            complete: plan.remainingAfter === "0",
          }),
        },
      };
      const receipt = wallet.storeId
        ? await subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferConfirm(
            { ...props, ecommerceModuleStoreId: wallet.storeId },
          )
        : await subjectApi.billingModuleWalletFindByIdTransferConfirm(props);
      onConfirmed(quote, receipt);
    } catch (reason) {
      const status = (reason as { status?: number })?.status;
      if (status === 401 || status === 403) {
        onDenied(ru ? "Доступ к переводу закрыт." : "Transfer access denied.");
      } else if (
        status === 402 ||
        status === 409 ||
        status === 400 ||
        status === 404
      ) {
        setUncertain(false);
        setError(
          status === 402
            ? ru
              ? "Недостаточно средств с учётом комиссии."
              : "Insufficient funds including the fee."
            : plan && status === 409
              ? ru
                ? "План изменился или уже закрыт. Проверьте остаток в разделе «Транзакции»."
                : "The plan is closed or its balance or details changed. Reopen it in Transactions."
              : ru
                ? "Условия перевода изменились. Проверьте сумму и счёт ещё раз."
                : "Transfer terms changed. Check the amount and account again.",
        );
      } else {
        setUncertain(true);
        setError(
          ru
            ? "Ответ банка не пришёл. Повторите подтверждение. Если перевод уже прошёл, деньги повторно не спишутся."
            : "No response from the bank. Confirm again. If the transfer went through, you won’t be charged again.",
        );
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  const lines = [
    [ru ? "Со счёта" : "From", "·· " + wallet.id.slice(-4)],
    [ru ? "ID счёта получателя" : "Recipient account ID", recipientWalletId],
    [ru ? "Банк получателя" : "Recipient bank", wallet.bank?.title],
    ...(purpose ? [[ru ? "Назначение" : "Reference", purpose]] : []),
    [ru ? "Получатель получит" : "Recipient gets", money(quote.credit.amount)],
    ...(quote.fees.length
      ? quote.fees.map((fee) => [
          fee.payer === "sender"
            ? ru
              ? "Ваша комиссия"
              : "Your fee"
            : ru
              ? "Комиссия получателя"
              : "Recipient fee",
          money(fee.amount),
        ])
      : [[ru ? "Комиссия" : "Fee", ru ? "Без комиссии" : "No fee"]]),
  ];
  return (
    <section
      className="mx-auto grid w-full min-w-0 max-w-xl gap-5 py-1 sm:py-3"
      aria-live="polite"
    >
      <h3 className="text-xl font-semibold">
        {ru ? "Проверьте перевод" : "Review transfer"}
      </h3>
      <dl className="grid gap-3 text-sm">
        {lines.map(([label, value], index) => (
          <div
            key={index}
            className="flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-1"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all font-medium tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t pt-4 font-semibold">
          <dt>{ru ? "Итого к списанию" : "Total debit"}</dt>
          <dd className="text-xl tabular-nums">{money(quote.debit.amount)}</dd>
        </div>
      </dl>
      {plan && !error && (
        <p className="rounded-xl bg-muted/50 p-3 text-sm">
          {plan.remainingAfter === "0"
            ? ru
              ? "План будет закрыт"
              : "The plan will close"
            : ru
              ? "В плане останется " + money(plan.remainingAfter)
              : money(plan.remainingAfter) + " will remain on the plan"}
        </p>
      )}
      {(blocked || error) && (
        <p role="alert" className="text-sm text-destructive">
          {error ||
            (insufficient
              ? ru
                ? "Недостаточно средств с учётом комиссии."
                : "Insufficient funds including the fee."
              : ru
                ? "Обновите условия перевода перед отправкой."
                : "Refresh the terms before sending.")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!uncertain && (
          <Button
            variant="outline"
            type="button"
            className="min-h-11"
            disabled={pending}
            onClick={onEdit}
          >
            {ru ? "Изменить" : "Edit"}
          </Button>
        )}
        <Button
          type="button"
          className="min-h-11 flex-1"
          disabled={pending || blocked || (!!error && !uncertain)}
          onClick={confirm}
        >
          {uncertain
            ? ru
              ? "Повторить подтверждение"
              : "Retry confirmation"
            : ru
              ? "Подтвердить перевод"
              : "Confirm transfer"}
        </Button>
      </div>
    </section>
  );
}
