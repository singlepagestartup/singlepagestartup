"use client";
import { useRef, useState } from "react";
import Decimal from "decimal.js";
import { CheckCircle2, Wallet } from "lucide-react";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Input } from "@sps/shared-ui-shadcn/input";
import { Select } from "@sps/ui-adapter";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  walletTransferRecipientSchema,
  type IAccountOffer,
  type IAccountPayment,
  type IAccountQuote,
  type IAccountWallet,
  type IStoreSettlementWallet,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { WalletTransferReview } from "./WalletTransferReview";

interface ITransferProps {
  subjectId: string;
  language: string;
  wallet: IAccountWallet;
  currencyId: string;
  currencies: IWalletOverview["currencies"];
  offers: IAccountOffer[];
  onConfirmed: (
    quote: IAccountQuote,
    receipt: IAccountPayment,
    recipientWalletId: string,
  ) => void;
  onDenied?: (message: string) => void;
}

export function WalletTransfer({
  subjectId,
  language,
  wallet,
  currencyId: initialCurrencyId,
  currencies,
  offers: bankOffers,
  onConfirmed,
  onDenied,
}: ITransferProps) {
  const ru = language === "ru";
  const [currencyId, setCurrencyId] = useState(initialCurrencyId);
  const [address, setAddress] = useState("");
  const [quantity, setQuantity] = useState("");
  const [purpose, setPurpose] = useState("");
  const [offerId, setOfferId] = useState("");
  const [mode, setMode] = useState<"debit" | "credit">("credit");
  const [quote, setQuote] = useState<IAccountQuote>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const sources = wallet.storeId
    ? (wallet as IStoreSettlementWallet).balances.filter(
        (row) => row.roles.length,
      )
    : wallet.balances;
  const transferCurrencies = currencies.filter((row) =>
    sources.some((balance) => balance.currencyId === row.id),
  );
  const currency = transferCurrencies.find((row) => row.id === currencyId);
  const offers = bankOffers.filter(
    (row) =>
      row.baseCurrencyId === currencyId && row.quoteCurrencyId === currencyId,
  );
  const code = currency?.code ?? "";
  const available =
    wallet.balances.find((row) => row.currencyId === currencyId)?.available ??
    "0";
  const money = (n: string) => formatCurrencyAmount(n, language) + " " + code;
  const offer = offers.find((item) => item.id === offerId) ?? offers[0];
  const hasFees = offer?.fees?.some((fee) => new Decimal(fee.value).gt(0));
  const recipientWalletId = address.trim().toLowerCase();
  const self = recipientWalletId === wallet.id.toLowerCase();
  const validId =
    !!currency &&
    !self &&
    walletTransferRecipientSchema.shape.recipientWalletId.safeParse(
      recipientWalletId,
    ).success;
  const source = { id: subjectId, billingModuleWalletId: wallet.id };
  const query = {
    ...source,
    billingModuleRecipientWalletId: validId ? recipientWalletId : "",
    params: { currencyId },
  };
  const personal =
    subjectApi.billingModuleWalletFindByIdTransferRecipientFindById({
      ...query,
      enabled: validId && !wallet.storeId,
    });
  const company =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferRecipientFindById(
      {
        ...query,
        ecommerceModuleStoreId: wallet.storeId ?? "",
        enabled: validId && !!wallet.storeId,
      },
    );
  const recipient = wallet.storeId ? company : personal;
  const sameBank =
    validId &&
    !!wallet.bank &&
    !recipient.isError &&
    recipient.data?.bankId === wallet.bank.id;
  const value = quantity
    .trim()
    .replace(/[ \u00a0\u202f]/g, "")
    .replace(",", ".");
  const validAmount =
    /^(0|[1-9]\d{0,25})(?:\.\d+)?$/.test(value) &&
    /[1-9]/.test(value) &&
    new Decimal(value).dp() <= (currency?.precision ?? 0);
  const insufficient = validAmount && new Decimal(value).gt(available);
  const ready = !!offer && sameBank && validAmount && !insufficient;
  const feeLabel = (item: IAccountOffer) =>
    item.fees
      ?.map((fee) =>
        fee.kind === "fixed"
          ? money(fee.value)
          : formatCurrencyAmount(fee.value, language) + " %",
      )
      .join(" + ") || (ru ? "Без комиссии" : "No fee");

  function deny(message: string) {
    setQuote(undefined);
    setAddress("");
    setQuantity("");
    setPurpose("");
    (onDenied ?? setError)(message);
  }

  async function prepare() {
    if (!ready || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const data = {
        recipientWalletId,
        currencyId,
        targetCurrencyId: currencyId,
        offerId: offer.id,
        quantity: value,
        mode: hasFees ? mode : ("credit" as const),
        purpose:
          purpose.trim() || (ru ? "Перевод по ID счёта" : "Account transfer"),
      };
      const result = wallet.storeId
        ? await subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferQuote(
            {
              ...source,
              ecommerceModuleStoreId: wallet.storeId,
              data,
            },
          )
        : await subjectApi.billingModuleWalletFindByIdTransferQuote({
            ...source,
            data,
          });
      if (
        result.storeId !== wallet.bank?.id ||
        result.debit.currencyId !== currencyId ||
        result.credit.currencyId !== currencyId
      ) {
        setError(
          ru
            ? "Проверьте банк и валюту счёта. Обновите страницу."
            : "Check the account bank and currency. Refresh the page.",
        );
        return;
      }
      setQuote(result);
    } catch (reason) {
      const status = (reason as { status?: number })?.status;
      if (status === 401 || status === 403) {
        deny(
          ru
            ? "Не удалось проверить доступ к счетам."
            : "Could not verify access to the accounts.",
        );
      } else {
        setError(
          ru
            ? "Не удалось рассчитать перевод. Проверьте сумму и счёт получателя."
            : "Could not calculate the transfer. Check the amount and recipient account.",
        );
        void recipient.refetch();
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (quote)
    return (
      <WalletTransferReview
        key={quote.id}
        language={language}
        subjectId={subjectId}
        wallet={wallet}
        quote={quote}
        recipientWalletId={recipientWalletId}
        purpose={purpose.trim()}
        currencyCode={code}
        onEdit={() => setQuote(undefined)}
        onConfirmed={(accepted, payment) =>
          onConfirmed(accepted, payment, recipientWalletId)
        }
        onDenied={deny}
      />
    );
  const field = "grid min-w-0 gap-1.5 text-sm font-medium";
  const canChooseCurrency = transferCurrencies.some(
    (row) => row.id !== currencyId,
  );
  const sourceAccount = (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/40 p-4">
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-sm font-medium">
          <Wallet aria-hidden className="size-4 text-muted-foreground" />
          {ru ? "Со счёта" : "From"} ·· {wallet.id.slice(-4)}
        </span>
        {currency && (
          <span
            className="flex min-w-0 flex-wrap items-baseline gap-x-2 break-all"
            aria-live="polite"
          >
            <span className="text-sm text-muted-foreground">
              {ru ? "Доступно" : "Available"}
            </span>
            <strong className="text-lg font-semibold tabular-nums">
              {money(available)}
            </strong>
          </span>
        )}
      </div>
      {canChooseCurrency && (
        <label className="flex w-full items-center justify-between gap-3 border-t pt-3 text-sm font-medium">
          {ru ? "Валюта перевода" : "Transfer currency"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Валюта перевода" : "Transfer currency"}
            value={currency?.id ?? ""}
            placeholder={ru ? "Выберите валюту" : "Choose a currency"}
            disabled={pending}
            onValueChange={(id) => {
              if (id === currencyId) return;
              setCurrencyId(id);
              setQuantity("");
              setOfferId("");
              setMode("credit");
              setError("");
            }}
            options={transferCurrencies.map(({ id, code }) => ({
              value: id,
              label: code,
            }))}
          />
        </label>
      )}
    </div>
  );
  if (!currency)
    return (
      <>
        {sourceAccount}
        <p role="alert">
          {canChooseCurrency
            ? ru
              ? "Выберите валюту перевода."
              : "Choose the transfer currency."
            : ru
              ? "Пополните счёт, чтобы отправить перевод."
              : "Fund this account to make a transfer."}
        </p>
      </>
    );
  return (
    <form
      className="mx-auto grid w-full min-w-0 max-w-xl gap-5 py-1 sm:py-3"
      onSubmit={(event) => {
        event.preventDefault();
        void prepare();
      }}
      onChange={() => setError("")}
    >
      <h3 className="text-xl font-semibold">
        {ru ? "Перевод по ID счёта" : "Transfer by account ID"}
      </h3>
      {sourceAccount}
      {!offer && (
        <p role="status" className="text-sm">
          {ru
            ? "У банка нет тарифа на перевод в этой валюте."
            : "The bank has no transfer offer in this currency."}
        </p>
      )}
      <fieldset className="grid min-w-0 gap-4" disabled={pending}>
        <div className="grid min-w-0 gap-1.5">
          <label className={field}>
            {ru ? "ID счёта получателя" : "Recipient account ID"}
            <Input
              required
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={ru ? "Вставьте ID счёта" : "Paste account ID"}
              className="min-h-12 rounded-xl min-w-0 px-2 font-mono text-[11px] sm:px-3 sm:text-sm"
            />
          </label>
          <div className="text-sm text-muted-foreground" aria-live="polite">
            {!recipientWalletId ? (
              ru ? (
                "Переводы внутри одного банка"
              ) : (
                "Transfers within the same bank"
              )
            ) : self ? (
              ru ? (
                "Укажите другой счёт."
              ) : (
                "Choose a different account."
              )
            ) : !validId ? (
              ru ? (
                "Вставьте ID счёта целиком."
              ) : (
                "Enter the full account ID."
              )
            ) : recipient.isError ? (
              <>
                {ru
                  ? "Не удалось проверить счёт."
                  : "Could not check the account."}{" "}
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => void recipient.refetch()}
                >
                  {ru ? "Повторить" : "Retry"}
                </Button>
              </>
            ) : recipient.isPending ? (
              ru ? (
                "Проверяем счёт…"
              ) : (
                "Checking account…"
              )
            ) : sameBank ? (
              <span className="flex items-center gap-1.5 text-foreground">
                <CheckCircle2
                  aria-hidden
                  className="size-4 shrink-0 text-emerald-700"
                />
                {ru ? "Банк получателя" : "Recipient bank"} ·{" "}
                {wallet.bank?.title}
              </span>
            ) : ru ? (
              "Этот счёт недоступен для перевода в " +
              code +
              " внутри вашего банка."
            ) : (
              "This account cannot receive " + code + " within your bank."
            )}
          </div>
        </div>
        {offers.length > 1 && (
          <label className={field}>
            {ru ? "Тариф перевода" : "Transfer tariff"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Тариф перевода" : "Transfer tariff"}
              value={offer.id}
              onValueChange={(id) => {
                setError("");
                setOfferId(id);
                setMode("credit");
              }}
              options={offers.map((item) => ({
                value: item.id,
                label: [item.sku, feeLabel(item)].filter(Boolean).join(" · "),
              }))}
            />
          </label>
        )}
        <div className="grid gap-1.5">
          <label className={field}>
            {!hasFees
              ? ru
                ? "Сумма перевода"
                : "Transfer amount"
              : mode === "credit"
                ? ru
                  ? "Получатель получит"
                  : "Recipient gets"
                : ru
                  ? "Со счёта спишется"
                  : "You pay"}{" "}
            · {code}
            <Input
              required
              inputMode="decimal"
              autoComplete="off"
              maxLength={100}
              value={quantity}
              className="h-12 rounded-xl text-lg tabular-nums md:text-lg"
              placeholder={ru ? "0,00" : "0.00"}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          {insufficient && (
            <p role="alert" className="text-sm text-destructive">
              {ru
                ? "Недостаточно средств на счёте."
                : "Insufficient available balance."}
            </p>
          )}
          {value && !validAmount && (
            <p className="text-sm text-destructive">
              {ru
                ? "Введите сумму больше нуля. Максимум знаков после запятой — " +
                  currency?.precision +
                  "."
                : "Enter a positive amount with up to " +
                  currency?.precision +
                  " decimal places."}
            </p>
          )}
          {hasFees && (
            <div className="flex flex-wrap justify-between gap-1 text-sm text-muted-foreground">
              <span>
                {ru ? "Комиссия" : "Fee"} · {feeLabel(offer)}
              </span>
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() => {
                  setError("");
                  setMode(mode === "credit" ? "debit" : "credit");
                }}
              >
                {mode === "credit"
                  ? ru
                    ? "Указать сумму списания"
                    : "Set debit amount"
                  : ru
                    ? "Указать сумму зачисления"
                    : "Set received amount"}
              </Button>
            </div>
          )}
        </div>
        <label className={field}>
          {ru ? "Назначение перевода" : "Payment reference"}
          <Input
            className="min-h-12 rounded-xl"
            value={purpose}
            maxLength={180}
            placeholder={ru ? "Необязательно" : "Optional"}
            onChange={(event) => setPurpose(event.target.value)}
          />
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        className="min-h-11 w-full rounded-xl"
        type="submit"
        disabled={!ready || pending}
      >
        {pending
          ? ru
            ? "Рассчитываем…"
            : "Calculating…"
          : ru
            ? "Продолжить"
            : "Continue"}
      </Button>
    </form>
  );
}
