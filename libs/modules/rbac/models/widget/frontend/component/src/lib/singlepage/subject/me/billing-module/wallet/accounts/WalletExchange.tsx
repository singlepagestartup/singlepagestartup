"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Select } from "@sps/ui-adapter";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAccountOffer,
  IAccountPayment,
  IAccountQuote,
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";

interface IExchangeProps {
  subjectId: string;
  language: string;
  wallet: IAccountWallet;
  currencyId: string;
  offers: IAccountOffer[];
  currencies: IWalletOverview["currencies"];
  onDenied?: (message: string) => void;
  onConfirmed: (quote: IAccountQuote, receipt: IAccountPayment) => void;
}

interface IQuoteRequest {
  data: Parameters<typeof subjectApi.quoteWalletExchange>[0]["data"];
  version: string;
  refresh: number;
}

interface IQuoteResponse {
  request: IQuoteRequest;
  quote?: IAccountQuote;
  error?: string;
}

const field = "grid min-w-0 content-start gap-1 text-sm font-medium";
const input =
  "h-11 w-full rounded-md border border-border bg-background px-3 text-base tabular-nums";
const primary =
  "min-h-11 w-fit rounded-md bg-[#173b26] px-4 py-2 text-sm font-semibold text-white disabled:opacity-45";

export function WalletExchange({
  subjectId,
  language,
  wallet,
  currencyId,
  offers,
  currencies,
  onConfirmed,
  onDenied,
}: IExchangeProps) {
  const ru = language === "ru";
  const code = (id?: string) => currencies.find((c) => c.id === id)?.code ?? "";
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const [chosenOffer, setChosenOffer] = useState("");
  const offer = offers.find((item) => item.id === chosenOffer) ?? offers[0];
  const offerId = offer?.id;
  const version = offer?.versionId;
  const targetCurrencyId =
    offer?.baseCurrencyId === currencyId
      ? offer.quoteCurrencyId
      : offer?.baseCurrencyId;
  const [entry, setEntry] = useState<{
    mode: "debit" | "credit";
    value: string;
  }>({ mode: "debit", value: "" });
  const [refresh, setRefresh] = useState(0);
  const [response, setResponse] = useState<IQuoteResponse>();
  const [expiredId, setExpiredId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [confirmationError, setConfirmationError] = useState("");
  const reportDenial = onDenied ?? setConfirmationError;
  const submitting = useRef(false);
  const operation = useRef<{ quoteId: string; key: string } | null>(null);
  const quantity = entry.value
    .trim()
    .replace(/[ \u00a0\u202f]/g, "")
    .replace(",", ".");
  const inputCurrency = currencies.find(
    (c) => c.id === (entry.mode === "debit" ? currencyId : targetCurrencyId),
  );
  const valid =
    /^(0|[1-9]\d{0,25})(?:\.\d+)?$/.test(quantity) &&
    /[1-9]/.test(quantity) &&
    (quantity.split(".")[1]?.replace(/0+$/, "").length ?? 0) <=
      (inputCurrency?.precision ?? 0);
  const sourceCode = code(currencyId);
  const targetCode = code(targetCurrencyId);
  const request = useMemo<IQuoteRequest | null>(() => {
    if (!valid || !offerId || !targetCurrencyId || !version) return null;
    return {
      version,
      refresh,
      data: {
        walletId: wallet.id,
        recipientWalletId: wallet.id,
        offerId,
        currencyId,
        targetCurrencyId,
        mode: entry.mode,
        quantity,
        purpose: ru ? "Обмен валюты" : "Currency exchange",
      },
    };
  }, [
    valid,
    offerId,
    targetCurrencyId,
    version,
    refresh,
    wallet.id,
    currencyId,
    entry.mode,
    quantity,
    ru,
  ]);
  useEffect(() => {
    if (!request) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const quote = wallet.storeId
          ? await subjectApi.quoteStoreWalletExchange({
              id: subjectId,
              data: { ...request.data, storeId: wallet.storeId },
            })
          : await subjectApi.quoteWalletExchange({
              id: subjectId,
              data: request.data,
            });
        if (current) setResponse({ request, quote });
      } catch (error) {
        if (!current && !onDenied) return;
        const status = (error as { status?: number } | null)?.status;
        if (status === 401 || status === 403) {
          setEntry({ mode: "debit", value: "" });
          setResponse(undefined);
          reportDenial(
            ru
              ? "Не удалось получить котировку. Доступ запрещён."
              : "Access denied when requesting this quote.",
          );
          return;
        }
        if (!current) return;
        const exact =
          error instanceof Error &&
          /exact amount cannot be settled/i.test(error.message);
        const message =
          exact && request.data.mode === "credit"
            ? ru
              ? `По этому курсу получить ровно такую сумму нельзя. Введите сумму в ${sourceCode} в поле «Вы отдаёте».`
              : `This exact amount is unavailable at this rate. Enter an amount in ${sourceCode} under “You give”.`
            : exact
              ? ru
                ? "Банк не может обменять ровно эту сумму по текущему курсу. Измените сумму."
                : "The bank cannot exchange this exact amount at the current rate. Change the amount."
              : ru
                ? "Не удалось получить котировку банка. Попробуйте ещё раз."
                : "Could not get a quote from the bank. Try again.";
        setResponse({ request, error: message });
      }
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [
    request,
    subjectId,
    sourceCode,
    ru,
    wallet.storeId,
    reportDenial,
    onDenied,
  ]);
  const current = response?.request === request ? response : undefined;
  const quote = current?.quote;
  const deadline = quote ? Date.parse(quote.expiresAt) : 0;
  useEffect(() => {
    if (!quote) return;
    const timer = setTimeout(
      () => setExpiredId(quote.id),
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [quote, deadline]);
  const expired = Boolean(
    quote && (expiredId === quote.id || !(deadline > Date.now())),
  );
  async function confirm() {
    if (!quote || submitting.current) return;
    if (!unconfirmed && !(deadline > Date.now())) {
      setExpiredId(quote.id);
      return;
    }
    submitting.current = true;
    setConfirming(true);
    setConfirmationError("");
    try {
      if (operation.current?.quoteId !== quote.id)
        operation.current = { quoteId: quote.id, key: crypto.randomUUID() };
      const data = {
        walletId: wallet.id,
        quoteId: quote.id,
        operationKey: operation.current.key,
      };
      const receipt = wallet.storeId
        ? await subjectApi.confirmStoreWalletExchange({
            id: subjectId,
            data: { ...data, storeId: wallet.storeId },
          })
        : await subjectApi.confirmWalletExchange({ id: subjectId, data });
      onConfirmed(quote, receipt);
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      if (status === 401 || status === 403) {
        setResponse(undefined);
        operation.current = null;
        setEntry({ mode: "debit", value: "" });
        setUnconfirmed(false);
        reportDenial(
          ru
            ? "Банк отклонил подтверждение обмена. Доступ запрещён."
            : "Access denied when confirming this exchange.",
        );
        submitting.current = false;
        setConfirming(false);
        return;
      }
      submitting.current = false;
      setConfirming(false);
      const message = error instanceof Error ? error.message : "";
      if (/quote expired|quote has expired/i.test(message)) {
        setExpiredId(quote.id);
        setUnconfirmed(false);
      } else if (/insufficient available wallet balance/i.test(message)) {
        setUnconfirmed(false);
        setConfirmationError(
          ru
            ? "Недостаточно средств для обмена. Проверьте остаток или измените сумму."
            : "There are insufficient funds for this exchange. Check your balance or change the amount.",
        );
      } else {
        setUnconfirmed(true);
        setConfirmationError(
          ru
            ? "Банк пока не подтвердил результат. Проверьте операцию, чтобы получить квитанцию."
            : "The bank has not confirmed the result yet. Check the operation for its receipt.",
        );
      }
    }
  }
  function change(mode: "debit" | "credit", value: string) {
    setConfirmationError("");
    setEntry({ mode, value });
  }
  const giveLabel = ru ? "Вы отдаёте" : "You give";
  const receiveLabel = ru ? "Вы получаете" : "You receive";
  const rateText = (item: IAccountOffer, rate: string) =>
    `1 ${code(item.baseCurrencyId)} = ${amount(rate)} ${code(item.quoteCurrencyId)}`;
  const renewal = Boolean(current?.error || (expired && !unconfirmed));
  const fees = quote?.fees.filter((fee) => /[1-9]/.test(fee.amount)) ?? [];
  return (
    <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <h3 className="text-xl font-semibold">
        {ru ? "Обменять валюту" : "Exchange currency"}
      </h3>
      <fieldset
        className="grid gap-3 sm:grid-cols-2"
        disabled={confirming || unconfirmed}
      >
        {offers.length > 1 && (
          <label className={field + " sm:col-span-2"}>
            {ru ? "Предложение банка" : "Bank offer"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Предложение банка" : "Bank offer"}
              value={offerId}
              onValueChange={(id) => {
                setChosenOffer(id);
                setConfirmationError("");
              }}
              options={offers.map((item) => {
                const side = item.baseCurrencyId === currencyId ? "bid" : "ask";
                const price = item[side];
                const terms = item.fees
                  ?.filter((fee) => !fee.side || fee.side === side)
                  .map((fee) =>
                    fee.kind === "percentage"
                      ? `${amount(fee.value)} %`
                      : `${amount(fee.value)} ${code(fee.basis === "source" ? currencyId : side === "bid" ? item.quoteCurrencyId : item.baseCurrencyId)}`,
                  );
                return {
                  value: item.id,
                  label: [
                    item.storeTitle,
                    price && rateText(item, price),
                    terms?.length
                      ? (ru ? "комиссия " : "fee ") + terms.join(" + ")
                      : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                };
              })}
            />
          </label>
        )}
        {(["debit", "credit"] as const).map((mode) => {
          const label = mode === "debit" ? giveLabel : receiveLabel;
          const currency = mode === "debit" ? sourceCode : targetCode;
          const computed = quote?.[mode].amount ?? "";
          return (
            <label key={mode} className={field}>
              {label}, {currency}
              <input
                aria-label={label + ", " + currency}
                className={input}
                inputMode="decimal"
                maxLength={100}
                value={
                  entry.mode === mode
                    ? entry.value
                    : ru
                      ? computed.replace(".", ",")
                      : computed
                }
                onChange={(e) => change(mode, e.target.value)}
              />
            </label>
          );
        })}
      </fieldset>
      {entry.value.trim() && !valid && (
        <p role="status" className="text-sm">
          {ru
            ? `Введите положительную сумму в ${inputCurrency?.code ?? ""}. Допустимо знаков после запятой — ${inputCurrency?.precision ?? 0}.`
            : `Enter a positive amount in ${inputCurrency?.code ?? ""} with up to ${inputCurrency?.precision ?? 0} decimal places.`}
        </p>
      )}
      {request && !current && (
        <p role="status" className="text-sm text-muted-foreground">
          {ru ? "Получаем котировку банка…" : "Getting a bank quote…"}
        </p>
      )}
      {quote && offer && (
        <dl className="grid gap-2 rounded-xl bg-muted p-4 text-sm">
          {quote.rate && (
            <div className="flex flex-wrap justify-between gap-2">
              <dt>{ru ? "Курс" : "Exchange rate"}</dt>
              <dd className="font-semibold">{rateText(offer, quote.rate)}</dd>
            </div>
          )}
          {fees.length ? (
            fees.map((fee, i) => (
              <div key={i} className="flex flex-wrap justify-between gap-2">
                <dt>
                  {ru ? "Комиссия банка" : "Bank fee"}
                  {fee.kind === "percentage" && fee.value && (
                    <>
                      {" · "}
                      {amount(fee.value)} %
                      {fee.quantity && (
                        <>
                          {" "}
                          {ru ? "от" : "of"} {amount(fee.quantity)}{" "}
                          {code(fee.currencyId)}
                        </>
                      )}
                    </>
                  )}
                  {fee.payer === "sender" &&
                    fee.currencyId === quote.debit.currencyId && (
                      <span className="block text-muted-foreground">
                        {ru
                          ? "Включена в сумму списания"
                          : "Included in the amount you give"}
                      </span>
                    )}
                  {fee.payer === "recipient" &&
                    fee.currencyId === quote.credit.currencyId && (
                      <span className="block text-muted-foreground">
                        {ru
                          ? "Удержана из суммы к зачислению"
                          : "Deducted before you receive the funds"}
                      </span>
                    )}
                </dt>
                <dd className="font-semibold">
                  {amount(fee.amount)} {code(fee.currencyId)}
                </dd>
              </div>
            ))
          ) : (
            <div className="flex flex-wrap justify-between gap-2">
              <dt>{ru ? "Без комиссии" : "No fee"}</dt>
              <dd className="font-semibold">0 {sourceCode}</dd>
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-2">
            <dt>{ru ? "Действует до" : "Valid until"}</dt>
            <dd>
              <time dateTime={quote.expiresAt}>
                {new Date(quote.expiresAt).toLocaleTimeString(language)}
              </time>
            </dd>
          </div>
        </dl>
      )}
      {(confirmationError || current?.error) && (
        <p role="alert" className="text-sm text-destructive">
          {confirmationError || current?.error}
        </p>
      )}
      {expired && !unconfirmed && (
        <p role="status" className="text-sm">
          {ru
            ? "Срок котировки истёк. Обновите курс перед обменом."
            : "This quote has expired. Refresh the rate before exchanging."}
        </p>
      )}
      {renewal ? (
        <Button
          variant="ghost"
          type="button"
          className={primary}
          disabled={confirming}
          onClick={() => {
            setRefresh((value) => value + 1);
            setConfirmationError("");
          }}
        >
          {ru ? "Обновить котировку" : "Refresh quote"}
        </Button>
      ) : (
        <Button
          variant="ghost"
          type="button"
          className={primary}
          disabled={!quote || confirming}
          onClick={() => void confirm()}
        >
          {unconfirmed
            ? ru
              ? "Проверить операцию"
              : "Check operation"
            : ru
              ? "Подтвердить обмен"
              : "Confirm exchange"}
        </Button>
      )}
    </form>
  );
}
