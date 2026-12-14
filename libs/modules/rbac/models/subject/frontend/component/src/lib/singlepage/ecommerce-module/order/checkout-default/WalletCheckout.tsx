"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Decimal from "decimal.js";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Select } from "@sps/ui-adapter";
import type {
  IAccountPayment,
  IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";

const renewalIntervals: Record<string, { en: string; ru: string }> = {
  minute: { en: "every minute", ru: "каждую минуту" },
  hour: { en: "every hour", ru: "каждый час" },
  day: { en: "every day", ru: "каждый день" },
  week: { en: "every week", ru: "каждую неделю" },
  four_weeks: { en: "every four weeks", ru: "каждые четыре недели" },
  month: { en: "every month", ru: "каждый месяц" },
  year: { en: "every year", ru: "каждый год" },
};

export function WalletCheckout({
  subjectId,
  orderId,
  currencyId,
  checkoutVersion,
  language,
  disabled,
}: {
  subjectId: string;
  orderId: string;
  currencyId: string;
  checkoutVersion: string;
  language: string;
  disabled?: boolean;
}) {
  const ru = language === "ru";
  const reading = api.walletRead({
    id: subjectId,
    data: { operation: "checkoutOptions", orderId, currencyId },
  });
  const options = reading.data;
  const [selected, setSelected] = useState("");
  const [offerId, setOfferId] = useState("");
  const account =
    options?.wallets.find((w) => w.walletId === selected) ??
    options?.wallets[0];
  const service = account?.bankOffers?.find(
    (offer) => offer.offerId === offerId,
  );
  const priced = api.walletRead({
    id: subjectId,
    data: {
      operation: "checkoutOptions",
      orderId,
      currencyId,
      offerId: service?.offerId,
    },
    enabled: Boolean(service),
  });
  const overview = api.walletAccounts({
    id: subjectId,
    enabled: Boolean(options?.wallets.length),
  });
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [prepared, setPrepared] = useState<
    | (IWalletCommandResults["preparePayment"] & {
        version: string;
        service?: { offerId: string; sku: string };
      })
    | null
  >(null);
  const accepted = prepared?.version === checkoutVersion ? prepared : null;
  const [readyVersion, setReadyVersion] = useState(checkoutVersion);
  const [failedVersion, setFailedVersion] = useState<string | null>(null);
  const latestVersion = useRef(checkoutVersion);
  latestVersion.current = checkoutVersion;
  const refreshing = disabled || readyVersion !== checkoutVersion;
  const refreshFailed = !disabled && failedVersion === checkoutVersion;
  const { refetch: refetchOptions } = reading;
  const { refetch: refetchPriced } = priced;
  const pricedOfferId = service?.offerId;
  const [payment, setPayment] = useState<IAccountPayment | null>(null);
  const retry = useRef<{
    paymentIntentId: string;
    walletId: string;
    operationKey: string;
  } | null>(null);
  const submitting = useRef(false);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (disabled || refreshFailed || readyVersion === checkoutVersion) {
      return;
    }
    let active = true;
    retry.current = null;
    setPrepared(null);
    setError("");
    const refresh = async () => {
      try {
        const reads = [refetchOptions({ throwOnError: true })];
        if (pricedOfferId) {
          reads.push(refetchPriced({ throwOnError: true }));
        }
        const results = await Promise.all(reads);
        if (!active) {
          return;
        }
        if (results.some((result) => result.isError)) {
          setFailedVersion(checkoutVersion);
          return;
        }
        setReadyVersion(checkoutVersion);
      } catch {
        if (active) {
          setFailedVersion(checkoutVersion);
        }
      }
    };
    void refresh();
    return () => {
      active = false;
    };
  }, [
    checkoutVersion,
    disabled,
    pricedOfferId,
    readyVersion,
    refreshFailed,
    refetchOptions,
    refetchPriced,
  ]);
  useEffect(() => {
    setExpired(false);
    if (!accepted) return;
    const remaining = Date.parse(accepted.expiresAt) - Date.now();
    if (remaining <= 0) {
      setExpired(true);
      return;
    }
    const timer = setTimeout(
      () => setExpired(true),
      Math.min(2147483647, remaining),
    );
    return () => clearTimeout(timer);
  }, [accepted]);
  if (payment)
    return (
      <p role="status" className="break-all p-4 text-sm">
        {ru ? "Оплачено. Квитанция" : "Paid. Receipt"} № {payment.receiptId} ·{" "}
        <Link
          className="underline"
          href={`/${language}/rbac/subjects/orders/${orderId}`}
        >
          {ru ? "Открыть заказ" : "View order"}
        </Link>
      </p>
    );
  if (refreshing) {
    if (!options?.wallets.length && !prepared && !refreshFailed) {
      return null;
    }
    return (
      <details className="rounded-md border p-4 text-sm">
        <summary className="cursor-pointer font-semibold">
          {ru ? "С кошелька" : "Pay from wallet"} ·{" "}
          {options?.storeTitle ?? prepared?.storeTitle}
        </summary>
        {refreshFailed ? (
          <div className="mt-4 grid gap-2">
            <p role="alert" className="text-destructive">
              {ru
                ? "Не удалось обновить условия оплаты."
                : "Could not update payment terms."}
            </p>
            <Button
              variant="ghost"
              type="button"
              className="w-fit rounded-md border px-3 py-2"
              onClick={() => setFailedVersion(null)}
            >
              {ru ? "Обновить условия" : "Refresh terms"}
            </Button>
          </div>
        ) : (
          <p role="status" className="mt-4">
            {ru ? "Обновляем условия оплаты…" : "Updating payment terms…"}
          </p>
        )}
      </details>
    );
  }
  if (
    (!accepted && !options?.wallets.length) ||
    !overview.data ||
    (!accepted && reading.isError) ||
    overview.isError
  )
    return null;
  const accounts = overview.data;
  const chosen =
    accepted ??
    (service
      ? priced.data?.wallets.find((w) => w.walletId === account?.walletId)
      : account);
  const terms = accepted ?? options;
  const walletId = accepted?.walletId ?? account?.walletId;
  if (!terms || !walletId) return null;
  const interval = terms.interval
    ? renewalIntervals[terms.interval]?.[ru ? "ru" : "en"]
    : undefined;
  const renewalInterval = terms.startsWalletSubscription ? interval : undefined;
  const money = (value: string) => formatCurrencyAmount(value, language);
  const code = (id: string) =>
    accounts.currencies.find((c) => c.id === id)?.code ?? id;
  const wallet = (id: string) => accounts.wallets.find((w) => w.id === id);
  const available = wallet(walletId)?.balances.find(
    (b) => b.currencyId === currencyId,
  )?.available;
  const insufficient =
    chosen &&
    available !== undefined &&
    new Decimal(available).lt(chosen.totalDebit);
  async function pay() {
    if (submitting.current || refreshing) return;
    if (!chosen || (insufficient && !retry.current)) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      if (!accepted) {
        const quote = await api.walletCommand({
          id: subjectId,
          data: {
            operation: "preparePayment",
            walletId: chosen.walletId,
            offerId: service?.offerId,
            orderId,
            currencyId,
          },
        });
        if (latestVersion.current === checkoutVersion) {
          setPrepared({ ...quote, service, version: checkoutVersion });
        }
        return;
      }
      retry.current ??= {
        walletId: accepted.walletId,
        paymentIntentId: accepted.paymentIntentId,
        operationKey: crypto.randomUUID(),
      };
      const result = await api.walletCommand({
        id: subjectId,
        data: { operation: "pay", orderId, currencyId, ...retry.current },
      });
      setPayment(result);
    } catch (e) {
      if (latestVersion.current !== checkoutVersion) {
        return;
      }
      setError(
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось оплатить."
            : "Payment failed.",
      );
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return (
    <details className="rounded-md border p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        {ru ? "С кошелька" : "Pay from wallet"} · {terms.storeTitle}
      </summary>
      <div className="mt-4 grid gap-3">
        <p className="break-all">
          {ru ? "Заказ" : "Order"} № {orderId}
        </p>
        <Select
          ui="shadcn"
          aria-label={ru ? "Счёт оплаты" : "Payment account"}
          value={walletId}
          disabled={pending || Boolean(accepted)}
          onValueChange={(id) => {
            setSelected(id);
            setOfferId("");
            setError("");
          }}
          options={(options?.wallets ?? (accepted ? [accepted] : [])).map(
            (w) => ({
              value: w.walletId,
              label: wallet(w.walletId)?.title || w.walletId,
            }),
          )}
        />
        {accepted ? (
          <p>
            {ru ? "Банковская услуга" : "Bank service"} ·{" "}
            {accepted.service?.sku ??
              (ru
                ? "Прямая оплата без комиссии"
                : "Direct payment without a fee")}
          </p>
        ) : (
          Boolean(account?.bankOffers?.length) && (
            <label className="grid gap-1">
              {ru ? "Банковская услуга" : "Bank service"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Банковская услуга" : "Bank service"}
                value={service?.offerId ?? "direct"}
                disabled={pending || Boolean(accepted)}
                onValueChange={(id) => {
                  setOfferId(id === "direct" ? "" : id);
                  setError("");
                }}
                options={[
                  {
                    value: "direct",
                    label: ru
                      ? "Прямая оплата без комиссии"
                      : "Direct payment without a fee",
                  },
                  ...(account?.bankOffers ?? []).map((offer) => ({
                    value: offer.offerId,
                    label: offer.sku,
                  })),
                ]}
              />
            </label>
          )
        )}
        {chosen ? (
          <dl className="grid gap-1">
            <div>
              {ru ? "Доступно" : "Available"} · {money(available ?? "—")}{" "}
              {code(currencyId)}
            </div>
            <div>
              {ru ? "Сумма заказа" : "Order total"} · {money(terms.amount)}{" "}
              {code(currencyId)}
            </div>
            {chosen.fees.map((fee, i) => (
              <div key={i}>
                {ru ? "Комиссия" : "Fee"} {money(fee.amount)}{" "}
                {code(fee.currencyId)} ·{" "}
                {fee.payer === "sender"
                  ? ru
                    ? "платит покупатель"
                    : "paid by buyer"
                  : ru
                    ? "платит магазин"
                    : "paid by store"}{" "}
                · {ru ? "получатель" : "recipient"}{" "}
                {fee.recipientStoreId || fee.recipientWalletId}
                {fee.refundable !== undefined && (
                  <>
                    {" "}
                    ·{" "}
                    {fee.refundable
                      ? ru
                        ? "возвратная"
                        : "refundable"
                      : ru
                        ? "невозвратная"
                        : "nonrefundable"}
                  </>
                )}
              </div>
            ))}
            {!chosen.fees.length && <div>{ru ? "Без комиссии" : "No fee"}</div>}
            <div>
              {ru ? "Магазину поступит" : "Store receives"} ·{" "}
              {money(chosen.netCredit)} {code(currencyId)}
            </div>
            <div className="font-semibold">
              {renewalInterval
                ? ru
                  ? "Первое списание"
                  : "First charge"
                : ru
                  ? "Итого спишется"
                  : "Total debit"}{" "}
              · {money(chosen.totalDebit)} {code(currencyId)}
            </div>
          </dl>
        ) : (
          <p role="status">
            {priced.isPending
              ? ru
                ? "Рассчитываем комиссию…"
                : "Calculating the fee…"
              : ru
                ? "Условия для этой услуги недоступны."
                : "Terms are unavailable for this service."}
          </p>
        )}
        {renewalInterval && (
          <p>
            {ru
              ? `Подписка продлевается автоматически ${renewalInterval}. Оплата за следующий период списывается с этого кошелька в ${code(currencyId)}. Отключить продление можно на странице заказа.`
              : `This subscription renews automatically ${renewalInterval}. We charge the next period to this wallet in ${code(currencyId)}. You can turn off renewal from the order page.`}
          </p>
        )}
        {interval && !renewalInterval && (
          <p>
            {ru ? "Период подписки" : "Subscription interval"} · {interval}
          </p>
        )}
        {insufficient && !retry.current && (
          <p role="status">
            {ru
              ? "Доступного остатка недостаточно для полного списания."
              : "The available balance does not cover the total debit."}
          </p>
        )}
        {accepted && (
          <p>
            {expired
              ? ru
                ? "Условия истекли"
                : "Terms expired"
              : ru
                ? "Условия действуют до"
                : "Terms valid until"}{" "}
            {new Date(accepted.expiresAt).toLocaleTimeString(language)}
          </p>
        )}
        {error && (
          <p role="alert" className="break-words text-destructive">
            {error}
          </p>
        )}
        <Button
          variant="ghost"
          type="button"
          className="min-h-11 w-fit rounded-md bg-[#173b26] px-4 font-semibold text-white disabled:opacity-45"
          disabled={
            pending ||
            disabled ||
            !chosen ||
            ((expired || Boolean(insufficient)) && !retry.current)
          }
          onClick={() => void pay()}
        >
          {retry.current && error
            ? ru
              ? "Проверить оплату"
              : "Retry payment"
            : accepted
              ? ru
                ? "Подтвердить оплату"
                : "Confirm payment"
              : ru
                ? "Получить условия оплаты"
                : "Review payment terms"}
        </Button>
        {(accepted || error) && (
          <Button
            variant="ghost"
            type="button"
            className="w-fit rounded-md border px-3 py-2"
            disabled={pending}
            onClick={() => {
              retry.current = null;
              setPrepared(null);
              setError("");
              void reading.refetch();
            }}
          >
            {ru ? "Обновить условия" : "Refresh terms"}
          </Button>
        )}
      </div>
    </details>
  );
}
