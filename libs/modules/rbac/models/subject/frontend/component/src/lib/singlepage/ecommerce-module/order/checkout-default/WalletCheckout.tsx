"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Decimal from "decimal.js";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Select } from "@sps/ui-adapter";
import { subscriptionIntervalLabel } from "@sps/ecommerce/models/order/sdk/model";
import type {
  IAccountPayment,
  IWalletResults,
} from "@sps/rbac/models/subject/sdk/model";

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
  const reading = api.ecommerceModuleOrderFindByIdWalletOptions({
    id: subjectId,
    ecommerceModuleOrderId: orderId,
    params: { currencyId },
  });
  const options = reading.data;
  const sourceKey = (source: { walletId: string; storeId?: string }) =>
    source.storeId
      ? [source.storeId, source.walletId].join("/")
      : source.walletId;

  const [selected, setSelected] = useState("");
  const [offerId, setOfferId] = useState("");
  const account =
    options?.wallets.find((w) => sourceKey(w) === selected) ??
    options?.wallets[0];
  const sourceAccounts =
    api.ecommerceModuleStoreFindByIdBillingModuleWalletFind({
      id: subjectId,
      ecommerceModuleStoreId: account?.storeId ?? "",
      enabled: Boolean(account?.storeId),
    });
  const service = account?.bankOffers?.find(
    (offer) => offer.offerId === offerId,
  );
  const priced = api.ecommerceModuleOrderFindByIdWalletOptions({
    id: subjectId,
    ecommerceModuleOrderId: orderId,
    params: { currencyId, offerId: service?.offerId },
    enabled: Boolean(service),
  });
  const overview = api.billingModuleWalletFind({
    id: subjectId,
    enabled: Boolean(options?.wallets.length),
  });
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [prepared, setPrepared] = useState<
    | (IWalletResults["preparePayment"] & {
        sourceStoreId?: string;
        version: string;
        service?: { offerId: string; sku: string };
      })
    | null
  >(null);
  const selectedSource =
    prepared &&
    options?.wallets.find(
      (source) =>
        source.walletId === prepared.walletId &&
        source.storeId === prepared.sourceStoreId,
    );
  const sourceBalances = account?.storeId
    ? sourceAccounts.data
    : overview.data?.wallets;
  const stillAvailable = Boolean(
    prepared &&
    selectedSource &&
    sourceBalances?.some(
      (source) =>
        source.id === prepared.walletId &&
        source.storeId === prepared.sourceStoreId,
    ) &&
    (!prepared.service ||
      priced.data?.wallets.some(
        (source) => sourceKey(source) === sourceKey(selectedSource),
      )),
  );
  const accepted =
    stillAvailable && prepared?.version === checkoutVersion ? prepared : null;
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
    operationKey: string;
  } | null>(null);
  useEffect(() => {
    if (prepared && !stillAvailable && !reading.isPending) {
      setPrepared(null);
      retry.current = null;
      setSelected("");
      setOfferId("");
      setError(
        ru
          ? "Счёт больше недоступен. Выберите другой счёт."
          : "This wallet is no longer available. Choose another wallet.",
      );
    }
  }, [prepared, stillAvailable, reading.isPending, ru]);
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
  const rejected = [
    reading.error,
    overview.error,
    sourceAccounts.error,
    priced.error,
  ].some((error) => {
    const status = (error as { status?: number } | null)?.status;
    return status === 401 || status === 403;
  });
  if (rejected || (error && !options?.wallets.length)) {
    return (
      <p role="alert" className="mt-4 text-sm text-destructive">
        {rejected
          ? ru
            ? "Доступ к оплате со счёта запрещён."
            : "Access denied for wallet payments."
          : error}
      </p>
    );
  }
  if (refreshing) {
    if (!options?.wallets.length && !accepted && !refreshFailed) {
      return null;
    }
    return (
      <details className="rounded-md border p-4 text-sm">
        <summary className="cursor-pointer font-semibold">
          {ru ? "С кошелька" : "Pay from wallet"} ·{" "}
          {options?.storeTitle ?? accepted?.storeTitle}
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
      ? priced.data?.wallets.find(
          (w) => account && sourceKey(w) === sourceKey(account),
        )
      : account);
  const terms = accepted ?? options;
  const walletId = accepted?.walletId ?? account?.walletId;
  if (!terms || !walletId) return null;
  const interval = subscriptionIntervalLabel(terms.interval, language);
  const renewalInterval = terms.startsWalletSubscription ? interval : undefined;
  const money = (value: string) => formatCurrencyAmount(value, language);
  const code = (id: string) =>
    accounts.currencies.find((c) => c.id === id)?.code ?? id;
  const wallet = (id: string) => accounts.wallets.find((w) => w.id === id);
  const sourceWallet = sourceBalances?.find((row) => row.id === walletId);
  const available = sourceWallet?.balances.find(
    (b) => b.currencyId === currencyId,
  )?.available;
  const insufficient =
    chosen &&
    available !== undefined &&
    new Decimal(available).lt(chosen.totalDebit);
  async function pay() {
    if (submitting.current || refreshing) return;
    if (!chosen || !sourceWallet || (insufficient && !retry.current)) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      if (!accepted) {
        const data = {
          offerId: service?.offerId,

          currencyId,
        };
        const quote = chosen.storeId
          ? await api.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentPrepare(
              {
                id: subjectId,
                ecommerceModuleStoreId: chosen.storeId,
                billingModuleWalletId: chosen.walletId,
                ecommerceModuleOrderId: orderId,
                data,
              },
            )
          : await api.billingModuleWalletFindByIdOrderFindByIdPaymentPrepare({
              id: subjectId,
              billingModuleWalletId: chosen.walletId,
              ecommerceModuleOrderId: orderId,
              data,
            });
        if (latestVersion.current === checkoutVersion) {
          setPrepared({
            ...quote,
            sourceStoreId: chosen.storeId,
            service,
            version: checkoutVersion,
          });
        }
        return;
      }
      retry.current ??= {
        paymentIntentId: accepted.paymentIntentId,
        operationKey: crypto.randomUUID(),
      };
      const data = { currencyId, ...retry.current };
      const result = accepted.sourceStoreId
        ? await api.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdOrderFindByIdPaymentConfirm(
            {
              id: subjectId,
              ecommerceModuleStoreId: accepted.sourceStoreId,
              billingModuleWalletId: accepted.walletId,
              ecommerceModuleOrderId: orderId,
              data,
            },
          )
        : await api.billingModuleWalletFindByIdOrderFindByIdPaymentConfirm({
            id: subjectId,
            billingModuleWalletId: accepted.walletId,
            ecommerceModuleOrderId: orderId,
            data,
          });
      setPayment(result);
    } catch (e) {
      const status = (e as { status?: number } | null)?.status;
      if (status === 401 || status === 403) {
        setPrepared(null);
        retry.current = null;
        setSelected("");
        setOfferId("");
        setError(
          ru
            ? "Сервер отклонил оплату. Доступ запрещён."
            : "Access denied when submitting this payment.",
        );
        return;
      }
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
          value={account ? sourceKey(account) : ""}
          disabled={pending || Boolean(accepted)}
          onValueChange={(id) => {
            setSelected(id);
            setOfferId("");
            setError("");
          }}
          options={(options?.wallets ?? (accepted ? [accepted] : [])).map(
            (w) => ({
              value: sourceKey(w),
              label: w.storeId
                ? (accounts.stores.find((s) => s.id === w.storeId)?.title ??
                    w.storeId) +
                  " · " +
                  (sourceAccounts.data?.find(
                    (source) =>
                      source.id === w.walletId && source.storeId === w.storeId,
                  )?.title || w.walletId)
                : wallet(w.walletId)?.title || w.walletId,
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
            !sourceWallet ||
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
