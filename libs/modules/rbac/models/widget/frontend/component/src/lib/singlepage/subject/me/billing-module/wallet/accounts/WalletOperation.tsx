"use client";
import { Button } from "@sps/shared-ui-shadcn/button";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAccountOffer,
  IAccountPayment,
  IAccountQuote,
  IAccountWallet,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";

const field = "grid min-w-0 content-start gap-1 text-sm font-medium";
const input =
  "h-11 w-full rounded-md border border-[#dce2d8] bg-white px-3 text-sm";
const primary =
  "min-h-11 w-fit rounded-md bg-[#173b26] px-4 py-2 text-sm font-semibold text-white disabled:opacity-45";
interface IProps {
  subjectId: string;
  language: string;
  kind: "transfer" | "exchange";
  wallet: IAccountWallet;
  wallets: IAccountWallet[];
  currencyId: string;
  offers: IAccountOffer[];
  currencies: IWalletOverview["currencies"];
  onSuccess: () => void;
  onReceipt: (id: string) => void;
}

export function WalletOperation({
  subjectId,
  language,
  kind,
  wallet,
  wallets,
  currencyId,
  offers,
  currencies,
  onSuccess,
  onReceipt,
}: IProps) {
  const ru = language === "ru",
    exchange = kind === "exchange";
  const [offerId, setOfferId] = useState(offers[0]?.id ?? "");
  const offer = offers.find((o) => o.id === offerId);
  const targetCurrencyId =
    exchange && offer
      ? offer.baseCurrencyId === currencyId
        ? offer.quoteCurrencyId
        : offer.baseCurrencyId
      : currencyId;
  const amount = (value: string) => formatCurrencyAmount(value, language);
  const code = (id: string) => currencies.find((c) => c.id === id)?.code ?? id;
  const [mode, setMode] = useState<"debit" | "credit">("debit");
  const [quantity, setQuantity] = useState("");
  const [purpose, setPurpose] = useState(
    exchange ? (ru ? "Обмен валюты" : "Currency exchange") : "",
  );
  const [recipient, setRecipient] = useState("");
  const [recipientChoice, setRecipientChoice] = useState("external");
  const savedRecipients = wallets.filter((w) => w.id !== wallet.id);
  const knownRecipient = savedRecipients.find((w) => w.id === recipientChoice);
  const [quote, setQuote] = useState<IAccountQuote | null>(null);
  const [receipt, setReceipt] = useState<IAccountPayment | null>(null);
  const [expired, setExpired] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const key = useRef("");
  const form = useRef<HTMLFormElement>(null);
  const [refreshQuote, setRefreshQuote] = useState(false);
  useEffect(() => {
    if (!refreshQuote) return;
    const timer = setTimeout(() => {
      if (form.current?.checkValidity()) form.current.requestSubmit();
    }, 450);
    return () => clearTimeout(timer);
  }, [
    refreshQuote,
    quantity,
    mode,
    purpose,
    recipient,
    recipientChoice,
    offerId,
  ]);
  const submitting = useRef(false);
  useEffect(() => {
    if (!quote) return;
    const remaining = Date.parse(quote.expiresAt) - Date.now();
    const timer = setTimeout(() => setExpired(true), Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [quote]);
  function changed() {
    if (quote) setRefreshQuote(true);
    setQuote(null);
    setSent(false);
    setExpired(false);
    setError("");
    key.current = "";
  }
  async function submit(confirm: boolean) {
    if (submitting.current) return;
    submitting.current = true;
    setRefreshQuote(false);
    setPending(true);
    setError("");
    try {
      if (confirm && quote) {
        setSent(true);
        const result = await api.walletCommand({
          id: subjectId,
          data: {
            operation: "confirm",
            quoteId: quote.id,
            walletId: wallet.id,
            operationKey: key.current,
          },
        });
        setReceipt(result);
        onSuccess();
      } else {
        const result = await api.walletCommand({
          id: subjectId,
          data: {
            operation: "quote",
            kind,
            walletId: wallet.id,
            recipientWalletId: exchange
              ? wallet.id
              : (knownRecipient?.id ?? recipient.trim()),
            offerId: offer?.id,
            currencyId,
            targetCurrencyId,
            quantity: quantity.trim().replace(",", "."),
            mode,
            purpose: purpose.trim(),
          },
        });
        key.current = crypto.randomUUID();
        setQuote(result);
        setSent(false);
        setExpired(Date.parse(result.expiresAt) <= Date.now());
      }
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось выполнить операцию."
            : "The operation failed.";
      const acceptedCurrencies =
        /Recipient wallet accepts: ([A-Z0-9_ ,.-]+)/i.exec(message);
      if (ru && acceptedCurrencies)
        setError(
          "Счёт получателя принимает только " +
            acceptedCurrencies[1].trim().replace(/\.$/, "") +
            ".",
        );
      else if (
        ru &&
        message.includes("Recipient wallet has no configured currencies")
      )
        setError("Получатель ещё не настроил валюты счёта.");
      else setError(message);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  if (receipt && quote)
    return (
      <article aria-live="polite" className="space-y-2 break-words">
        <h3 className="text-xl font-semibold">
          {ru ? "Квитанция" : "Receipt"} № {receipt.receiptId}
        </h3>
        <p>{wallet.bank?.title}</p>
        <p>
          {ru ? "Списано" : "Debited"} {amount(quote.debit.amount)}{" "}
          {code(quote.debit.currencyId)} · {ru ? "Поступило" : "Credited"}{" "}
          {amount(quote.credit.amount)} {code(quote.credit.currencyId)}
        </p>
        <Button
          variant="ghost"
          type="button"
          className="w-fit rounded-md border px-3 py-2"
          onClick={() => onReceipt(receipt.receiptId)}
        >
          {ru ? "Открыть квитанцию" : "View receipt"}
        </Button>
        {receipt.orderId && (
          <Link
            className="underline"
            href={`/${language}/rbac/subjects/orders/${receipt.orderId}`}
          >
            {ru ? "Заказ на обмен" : "Exchange order"}
          </Link>
        )}
      </article>
    );
  return (
    <form
      ref={form}
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(Boolean(quote) && (!expired || sent));
      }}
    >
      <h3 className="text-xl font-semibold">
        {exchange
          ? ru
            ? "Обменять валюту"
            : "Exchange currency"
          : ru
            ? "Перевести"
            : "Transfer"}
      </h3>
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        {!exchange && savedRecipients.length > 0 && (
          <label className={field}>
            {ru ? "Получатель" : "Recipient"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Получатель" : "Recipient"}
              value={knownRecipient?.id ?? "external"}
              onValueChange={(id) => {
                setRecipientChoice(id);
                changed();
              }}
              options={[
                {
                  value: "external",
                  label: ru ? "Другой получатель" : "Other recipient",
                },
                ...savedRecipients.map((w) => ({
                  value: w.id,
                  label: w.title,
                })),
              ]}
            />
          </label>
        )}
        {!exchange && !knownRecipient && (
          <label className={field}>
            {ru ? "Счёт получателя" : "Recipient account"}
            <input
              className={input}
              value={recipient}
              required
              onChange={(e) => {
                setRecipient(e.target.value);
                changed();
              }}
            />
          </label>
        )}
        {offers.length > 0 && (
          <label className={field}>
            {ru ? "Предложение банка" : "Bank offer"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Предложение банка" : "Bank offer"}
              className="rounded-md"
              value={offerId}
              onValueChange={(v) => {
                setOfferId(v);
                changed();
              }}
              options={offers.map((o) => ({
                value: o.id,
                label: `${o.sku ?? o.storeTitle} · ${code(o.baseCurrencyId)}${o.baseCurrencyId !== o.quoteCurrencyId ? "/" + code(o.quoteCurrencyId) : ""} · ${o.versionId}`,
              }))}
            />
          </label>
        )}
        <label className={field}>
          {ru ? "Сумма операции" : "Amount mode"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Сумма операции" : "Amount mode"}
            className="rounded-md"
            value={mode}
            onValueChange={(v) => {
              setMode(v === "credit" ? "credit" : "debit");
              changed();
            }}
            options={[
              { value: "debit", label: ru ? "Списать ровно" : "Debit exactly" },
              {
                value: "credit",
                label: ru ? "Получить ровно" : "Receive exactly",
              },
            ]}
          />
        </label>
        <label className={field}>
          {ru ? "Сумма" : "Amount"} ·{" "}
          {code(mode === "debit" ? currencyId : targetCurrencyId)}
          <input
            className={input}
            inputMode="decimal"
            value={quantity}
            pattern="[0-9]+([.,][0-9]+)?"
            maxLength={100}
            required
            onChange={(e) => {
              setQuantity(e.target.value);
              changed();
            }}
          />
        </label>
        <label className={field}>
          {ru ? "Основание" : "Purpose"}
          <input
            className={input}
            value={purpose}
            required
            maxLength={180}
            onChange={(e) => {
              setPurpose(e.target.value);
              changed();
            }}
          />
        </label>
      </fieldset>
      {quote && (
        <dl className="grid gap-2 rounded-xl bg-[#f4f6ef] p-4 text-sm">
          {[
            [ru ? "Исполнитель" : "Bank", wallet.bank?.title || quote.storeId],
            ...(quote.sku ? [["SKU", quote.sku]] : []),
            [ru ? "Версия предложения" : "Offer version", quote.versionId],
            ...(quote.sourceAmount && quote.targetAmount
              ? [
                  [
                    ru ? "Сумма до комиссии" : "Debit before fees",
                    amount(quote.sourceAmount) +
                      " " +
                      code(quote.debit.currencyId),
                  ],
                  [
                    ru ? "Зачисление до комиссии" : "Credit before fees",
                    amount(quote.targetAmount) +
                      " " +
                      code(quote.credit.currencyId),
                  ],
                ]
              : []),
            ...(quote.quantity
              ? [
                  [
                    ru ? "Запрошенная сумма" : "Requested amount",
                    amount(quote.quantity) +
                      " " +
                      code(mode === "debit" ? currencyId : targetCurrencyId),
                  ],
                ]
              : []),
            ...(exchange && quote.side
              ? [
                  [
                    ru ? "Сторона банка" : "Bank side",
                    quote.side === "bid"
                      ? ru
                        ? "Покупка"
                        : "Buy"
                      : ru
                        ? "Продажа"
                        : "Sell",
                  ],
                ]
              : []),
            ...(exchange && offer
              ? [
                  [
                    ru ? "Курс предложения" : "Offer price",
                    `${quote.rate ? amount(quote.rate) : "—"} ${code(offer.quoteCurrencyId)} / ${code(offer.baseCurrencyId)}`,
                  ],
                ]
              : []),
            [
              ru ? "Спишется" : "Debit",
              amount(quote.debit.amount) + " " + code(quote.debit.currencyId),
            ],
            [
              ru ? "Поступит" : "Credit",
              amount(quote.credit.amount) + " " + code(quote.credit.currencyId),
            ],
            [
              ru ? "Действует до" : "Valid until",
              new Date(quote.expiresAt).toLocaleTimeString(language),
            ],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-2">
              <dt>{label}</dt>
              <dd className="break-all font-semibold">{value}</dd>
            </div>
          ))}
          {!quote.fees.length && <div>{ru ? "Без комиссии" : "No fee"}</div>}
          {quote.fees.map((fee, i) => (
            <div key={i}>
              <dt>
                {ru ? "Комиссия" : "Fee"} {amount(fee.amount)}{" "}
                {code(fee.currencyId)}
              </dt>
              <dd>
                {ru ? "Плательщик" : "Payer"} ·{" "}
                {fee.payer === "sender"
                  ? ru
                    ? "отправитель"
                    : "sender"
                  : ru
                    ? "получатель"
                    : "recipient"}{" "}
                · {ru ? "Получатель комиссии" : "Fee recipient"} ·{" "}
                {fee.recipientStoreId ||
                  fee.recipientWalletId ||
                  wallet.bank?.title}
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
                {fee.formula && (
                  <span className="block">
                    {fee.formula}
                    {fee.quantity
                      ? " · " + fee.quantity + " " + code(fee.currencyId)
                      : ""}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {error && (
        <p role="alert" className="break-words text-sm text-red-800">
          {error}
        </p>
      )}
      {expired && !sent && (
        <p role="status">
          {ru
            ? "Котировка истекла. Запросите новые условия."
            : "The quote has expired. Request a new quote."}
        </p>
      )}
      <Button
        variant="ghost"
        type="submit"
        className={primary}
        disabled={pending || !offer}
      >
        {sent
          ? ru
            ? "Проверить операцию"
            : "Retry confirmation"
          : quote && !expired
            ? ru
              ? "Подтвердить"
              : "Confirm"
            : ru
              ? "Получить котировку"
              : "Get quote"}
      </Button>
      {sent && error && (
        <Button
          variant="ghost"
          type="button"
          className="ml-2 min-h-11 rounded-md border px-3 text-sm"
          onClick={changed}
        >
          {ru ? "Новая котировка" : "New quote"}
        </Button>
      )}
    </form>
  );
}
