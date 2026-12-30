"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, ArrowRight, RefreshCw, Info } from "lucide-react";

import Decimal from "decimal.js";
import { variant } from "./interface";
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
  sourceIds: string[];
  offers: IAccountOffer[];
  currencies: IWalletOverview["currencies"];
  onDenied?: (message: string) => void;
  onConfirmed: (quote: IAccountQuote, receipt: IAccountPayment) => void;
}

interface IQuoteRequest {
  data: Parameters<
    typeof subjectApi.billingModuleWalletFindByIdExchangeQuote
  >[0]["data"];
  version: string;
  refresh: number;
}

interface IQuoteResponse {
  request: IQuoteRequest;
  quote?: IAccountQuote;
  error?: string;
}

const primary = "min-h-12 w-full gap-2 rounded-xl text-base font-semibold";

function CurrencyChoice({
  label,
  value,
  ids,
  code,
  onSelect,
}: {
  label: string;
  value: string;
  ids: string[];
  code: (id: string) => string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex min-w-0 items-center justify-center gap-1.5 px-1 py-2 sm:gap-2">
      {ids.length > 1 ? (
        <Select
          ui="shadcn"
          aria-label={label}
          value={value}
          className="min-h-12 w-auto min-w-0 gap-1 border-0 bg-transparent px-1 text-base font-semibold shadow-none"
          onValueChange={onSelect}
          options={ids.map((id) => ({ value: id, label: code(id) }))}
        />
      ) : (
        <span className="truncate text-base font-semibold">
          <span className="sr-only">{label} </span>
          {code(value)}
        </span>
      )}
    </div>
  );
}

export function WalletExchange({
  subjectId,
  language,
  wallet,
  currencyId: initialCurrencyId,
  sourceIds,
  offers,
  currencies,
  onConfirmed,
  onDenied,
}: IExchangeProps) {
  const ru = language === "ru";
  const code = (id?: string) => currencies.find((c) => c.id === id)?.code ?? "";
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const [selection, setSelection] = useState({
    source: initialCurrencyId,
    target: "",
    offerId: "",
  });
  const directions = offers.flatMap((item) => {
    const pairs = [
      {
        source: item.baseCurrencyId,
        target: item.quoteCurrencyId,
        side: "bid" as const,
      },
      {
        source: item.quoteCurrencyId,
        target: item.baseCurrencyId,
        side: "ask" as const,
      },
    ];
    return pairs.flatMap((pair) => {
      const rate = item[pair.side] ?? item.suspended?.[pair.side];
      if (
        !rate ||
        !sourceIds.includes(pair.source) ||
        !code(pair.source) ||
        !code(pair.target)
      )
        return [];
      return [{ ...pair, offer: item, rate, paused: !item[pair.side] }];
    });
  });
  const sources = [...new Set(directions.map((row) => row.source))];
  const currencyId = sources.includes(selection.source)
    ? selection.source
    : (directions.find((row) => !row.paused)?.source ?? sources[0]);
  const from = directions.filter((row) => row.source === currencyId);
  const targets = [...new Set(from.map((row) => row.target))];
  const targetCurrencyId = targets.includes(selection.target)
    ? selection.target
    : (from.find((row) => !row.paused)?.target ?? targets[0]);
  const quotes = from.filter((row) => row.target === targetCurrencyId);
  const selected =
    quotes.find((row) => row.offer.id === selection.offerId) ??
    quotes.find((row) => !row.paused) ??
    quotes[0];
  const offer = selected?.offer;
  const paused = selected?.paused;
  const offerId = offer?.id;
  const version = offer?.versionId;
  const reverse = directions.some(
    (row) => row.source === targetCurrencyId && row.target === currencyId,
  );
  const available =
    wallet.balances.find((row) => row.currencyId === currencyId)?.available ??
    "0";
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
    if (paused || !valid || !offerId || !targetCurrencyId || !version)
      return null;
    return {
      version,
      refresh,
      data: {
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
    paused,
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
        const quote = await subjectApi.billingModuleWalletFindByIdExchangeQuote(
          {
            id: subjectId,
            billingModuleWalletId: wallet.id,
            data: request.data,
          },
        );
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
  }, [request, subjectId, sourceCode, ru, reportDenial, onDenied]);
  const current = response?.request === request ? response : undefined;
  const quote = current?.quote;
  const exceedsBalance = quote && new Decimal(quote.debit.amount).gt(available);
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
    if (!quote || submitting.current || (exceedsBalance && !unconfirmed))
      return;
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
        quoteId: quote.id,
        operationKey: operation.current.key,
      };
      const receipt =
        await subjectApi.billingModuleWalletFindByIdExchangeConfirm({
          id: subjectId,
          billingModuleWalletId: wallet.id,
          data,
        });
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
            ? "Банк пока не подтвердил результат. Проверьте статус обмена."
            : "The bank has not confirmed the result yet. Check the exchange status.",
        );
      }
    }
  }
  function change(mode: "debit" | "credit", value: string) {
    setConfirmationError("");
    setEntry({ mode, value });
  }
  function choose(source: string, target = "", offerId = "") {
    setSelection({ source, target, offerId });
    setEntry({ mode: "debit", value: "" });
    setResponse(undefined);
    setConfirmationError("");
  }
  const giveLabel = ru ? "Вы отдаёте" : "You give";
  const receiveLabel = ru ? "Вы получаете" : "You receive";
  const rateText = (item: IAccountOffer, rate: string) =>
    `1 ${code(item.baseCurrencyId)} = ${amount(rate)} ${code(item.quoteCurrencyId)}`;
  const renewal = Boolean(current?.error || (expired && !unconfirmed));
  const fees = quote?.fees.filter((fee) => /[1-9]/.test(fee.amount)) ?? [];
  const locked = confirming || unconfirmed;
  function displayed(mode: "debit" | "credit") {
    if (entry.mode === mode) return entry.value;
    const value = quote?.[mode].amount ?? "";
    return ru ? value.replace(".", ",") : value;
  }
  if (!selected)
    return (
      <p role="status">
        {ru
          ? "У банка нет подходящего курса для этого счёта."
          : "There is no matching rate for this account."}
      </p>
    );
  return (
    <form className="grid min-w-0 gap-5" onSubmit={(e) => e.preventDefault()}>
      <h3 className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
        <RefreshCw aria-hidden className="size-5 text-muted-foreground" />
        {ru ? "Обменять валюту" : "Exchange currency"}
      </h3>
      <fieldset disabled={locked} className="grid min-w-0 gap-3">
        <div className="min-w-0 overflow-hidden rounded-2xl border border-border">
          <div className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center border-b">
            <CurrencyChoice
              label={ru ? "Валюта списания" : "From currency"}
              value={currencyId}
              ids={sources}
              code={code}
              onSelect={(id) => choose(id, targetCurrencyId)}
            />
            <div className="flex h-9 items-center border-x px-2 text-muted-foreground">
              {reverse ? (
                <button
                  type="button"
                  className="inline-flex size-11 items-center justify-center rounded-full hover:bg-foreground/8 hover:text-foreground active:bg-foreground/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  onClick={() => choose(targetCurrencyId, currencyId)}
                  aria-label={
                    ru ? "Поменять валюты местами" : "Swap currencies"
                  }
                >
                  <ArrowLeftRight aria-hidden className="size-5" />
                </button>
              ) : (
                <ArrowRight aria-hidden className="mx-2 size-5" />
              )}
            </div>
            <CurrencyChoice
              label={ru ? "Валюта получения" : "To currency"}
              value={targetCurrencyId}
              ids={targets}
              code={code}
              onSelect={(id) => choose(currencyId, id)}
            />
          </div>
          <div className="grid min-w-0 justify-items-center gap-2 px-4 py-6">
            <label className="grid w-full min-w-0 gap-1 text-center text-sm text-muted-foreground">
              {giveLabel}
              <input
                aria-label={giveLabel + ", " + sourceCode}
                inputMode="decimal"
                maxLength={100}
                disabled={paused}
                value={displayed("debit")}
                onChange={(e) => change("debit", e.target.value)}
                placeholder={ru ? "0,00" : "0.00"}
                className="h-16 w-full min-w-0 rounded-lg bg-transparent text-center text-4xl font-semibold tracking-tight text-foreground tabular-nums placeholder:text-muted-foreground/60 focus-visible:outline-ring sm:text-5xl"
              />
            </label>
            <p className="text-sm text-muted-foreground">
              {ru ? "Доступно" : "Available"}{" "}
              <strong className="font-medium tabular-nums text-foreground">
                {amount(available)} {sourceCode}
              </strong>
            </p>
          </div>
          <p
            data-module="ecommerce"
            data-relation="stores-to-products"
            data-variant={variant}
            data-id={offer.id}
            className="border-t bg-muted/50 px-3 py-3 text-center text-sm font-medium tabular-nums"
          >
            {rateText(offer, quote?.rate ?? selected.rate)}
          </p>
        </div>
        {quotes.length > 1 && (
          <label className="grid gap-1.5 text-sm font-medium">
            {ru ? "Предложение банка" : "Bank offer"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Предложение банка" : "Bank offer"}
              value={offerId}
              onValueChange={(id) => choose(currencyId, targetCurrencyId, id)}
              options={quotes.map(({ offer: item, rate, side }) => {
                const terms = item.fees
                  ?.filter((f) => !f.side || f.side === side)
                  .map((f) =>
                    f.kind === "percentage"
                      ? amount(f.value) + " %"
                      : amount(f.value) +
                        " " +
                        (f.basis === "source" ? sourceCode : targetCode),
                  );
                return {
                  value: item.id,
                  label: [
                    rateText(item, rate),
                    terms?.length
                      ? terms.join(" + ")
                      : ru
                        ? "Без комиссии"
                        : "No fee",
                  ].join(" · "),
                };
              })}
            />
          </label>
        )}
      </fieldset>
      {paused && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-sm"
        >
          <Info
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          />
          <div className="grid gap-1.5">
            <p>
              {ru
                ? `В резерве банка нет ${targetCode}. Обмен возобновится, когда банк пополнит резерв.`
                : `The bank has no ${targetCode} in reserve. Exchange will resume when the bank replenishes its reserve.`}
            </p>
          </div>
        </div>
      )}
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
        <dl className="grid gap-3 text-sm text-muted-foreground">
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
      <label className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t pt-4 font-medium">
        <span>{receiveLabel}</span>
        <span className="flex min-w-0 flex-1 items-baseline justify-end gap-1 text-lg font-semibold">
          <input
            aria-label={receiveLabel + ", " + targetCode}
            disabled={locked || paused}
            inputMode="decimal"
            maxLength={100}
            value={displayed("credit")}
            onChange={(e) => change("credit", e.target.value)}
            placeholder={ru ? "0,00" : "0.00"}
            className="h-10 w-full min-w-20 rounded-md bg-transparent text-right tabular-nums placeholder:text-muted-foreground focus-visible:outline-ring"
          />
          {targetCode}
        </span>
      </label>
      {exceedsBalance && !unconfirmed && (
        <p role="alert" className="text-sm text-destructive">
          {ru
            ? `Недостаточно средств на счёте в ${sourceCode}.`
            : `Insufficient ${sourceCode} balance.`}
        </p>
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
          variant="primary"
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
          variant="primary"
          type="button"
          className={primary}
          disabled={
            !quote || confirming || Boolean(exceedsBalance && !unconfirmed)
          }
          onClick={() => void confirm()}
        >
          <RefreshCw aria-hidden className="size-4" />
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
