"use client";
import { variant as widgetVariant } from "./interface";
import { useState } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IAccountOffer,
  IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import type { IBankFee } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { Button, Input } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { BankFeeFields } from "./BankFeeFields";

type Currencies = IWalletOverview["currencies"];
interface IProps {
  subjectId: string;
  storeId: string;
  language: string;
  currencies: Currencies;
  onDenied?: (message: string) => void;
  offer?: { id: string; sku: string };
}
const field = "grid min-w-0 content-start gap-1 text-sm";
const primary =
  "min-h-11 w-fit rounded-md bg-[#173b26] px-4 font-semibold text-white";
export function BankOfferEditor(props: IProps) {
  return (
    <section className="grid min-w-0 gap-4 border-t border-border pt-5">
      <h3 className="text-base font-semibold">
        {props.language === "ru"
          ? "Предложения и тарифы банка"
          : "Bank offers and tariffs"}
      </h3>
      {props.offer ? (
        <BankOffer key={props.offer.id} {...props} offer={props.offer} />
      ) : (
        <StoreOfferPicker {...props} />
      )}
    </section>
  );
}

function StoreOfferPicker(props: IProps) {
  const ru = props.language === "ru";
  const catalog = subjectApi.ecommerceModuleCatalogContext({
    id: props.subjectId,
  });
  const [selectedId, setSelectedId] = useState("");
  if (catalog.isError)
    return (
      <p role="alert">
        {ru ? "Не удалось загрузить каталог." : "Could not load catalog."}
      </p>
    );
  if (!catalog.data)
    return (
      <p role="status">{ru ? "Загружаем предложения…" : "Loading offers…"}</p>
    );
  const eligible = new Set(
    catalog.data.products
      .filter((p) => p.kind === "service" && p.type === "one_off")
      .map((p) => p.id),
  );
  const options = catalog.data.offers.filter(
    (o) => o.storeId === props.storeId && eligible.has(o.productId),
  );
  const offer = options.find((o) => o.id === selectedId) ?? options[0];
  if (!offer)
    return (
      <p className="mt-4 text-sm">
        {ru
          ? "Для публикации добавьте в каталог разовую услугу с SKU."
          : "Add a one-off service SKU to the catalog to publish a tariff."}
      </p>
    );
  return (
    <div
      data-module="ecommerce"
      data-relation="stores-to-products"
      data-id={offer.id}
      data-variant={widgetVariant}
      className="mt-4 space-y-3"
    >
      <label className={field}>
        SKU
        <Select
          ui="shadcn"
          aria-label="SKU"
          value={offer.id}
          onValueChange={setSelectedId}
          options={options.map((o) => ({ value: o.id, label: o.sku }))}
        />
      </label>
      <BankOffer key={offer.id} {...props} offer={offer} />
    </div>
  );
}

function BankOffer(props: IProps & { offer: { id: string; sku: string } }) {
  const { subjectId, storeId, offer, language, currencies } = props;
  const ru = language === "ru";
  const [published, setPublished] = useState("");
  const history =
    subjectApi.ecommerceModuleStoreFindByIdOfferFindByIdPriceHistory({
      id: subjectId,
      ecommerceModuleStoreId: storeId,
      ecommerceModuleOfferId: offer.id,
    });
  const historyStatus = (history.error as { status?: number } | null)?.status;
  const terms =
    historyStatus === 401 || historyStatus === 403
      ? []
      : (history.data ?? (history.isError ? [] : undefined));
  if (!terms)
    return <p role="status">{ru ? "Загружаем условия…" : "Loading terms…"}</p>;
  const code = (id: string) => currencies.find((c) => c.id === id)?.code ?? id;
  return (
    <div className="mt-4 space-y-4">
      <BankTerms
        key={offer.id + (terms[0]?.versionId ?? "")}
        {...props}
        latest={terms[0]}
        refresh={(id) => {
          setPublished(id);
          void history.refetch();
        }}
      />
      {published && (
        <p role="status">
          {ru ? "Опубликована версия" : "Published version"} {published}
        </p>
      )}
      {history.isError && (
        <p role="alert">
          {historyStatus === 401 || historyStatus === 403
            ? ru
              ? "Доступ к истории тарифов запрещён."
              : "Access denied to the pricing history."
            : ru
              ? "Не удалось загрузить историю условий банка."
              : "Could not read the bank’s pricing history."}
        </p>
      )}
      {terms.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-semibold">
            {ru ? "История условий" : "Terms history"}
          </h3>
          {terms.map((v) => {
            const endsAt = [v.endsAt, v.validUntil]
              .filter((end): end is string => Boolean(end))
              .sort()[0];
            return (
              <article
                key={v.versionId}
                className="space-y-1 break-words border-t py-2 text-sm"
              >
                <strong>
                  {v.sku ?? offer.sku} · {ru ? "Версия" : "Version"}{" "}
                  {v.versionId}
                </strong>
                <p>
                  {v.startsAt && new Date(v.startsAt).toLocaleString(language)}{" "}
                  –{" "}
                  {endsAt
                    ? new Date(endsAt).toLocaleString(language)
                    : ru
                      ? "без срока"
                      : "open-ended"}
                </p>
                {v.baseCurrencyId !== v.quoteCurrencyId && (
                  <p>
                    {code(v.quoteCurrencyId)} / {code(v.baseCurrencyId)} ·{" "}
                    {ru ? "Покупка" : "Bid"} {v.bid ?? "—"} ·{" "}
                    {ru ? "Продажа" : "Ask"} {v.ask ?? "—"}
                  </p>
                )}
                {v.fees?.length === 0 && (
                  <p>{ru ? "Без комиссии" : "No fee"}</p>
                )}
                {v.fees?.map((fee, i) => (
                  <p key={i}>
                    {v.baseCurrencyId !== v.quoteCurrencyId &&
                      (fee.side
                        ? `${code(fee.side === "ask" ? v.quoteCurrencyId : v.baseCurrencyId)} → ${code(fee.side === "ask" ? v.baseCurrencyId : v.quoteCurrencyId)} · `
                        : ru
                          ? "Оба направления · "
                          : "Both directions · ")}
                    {fee.value}{" "}
                    {fee.kind === "percentage"
                      ? "%"
                      : ru
                        ? "ед. валюты"
                        : "currency units"}{" "}
                    ·{" "}
                    {fee.basis === "source"
                      ? ru
                        ? "со списания"
                        : "on debit"
                      : ru
                        ? "с зачисления"
                        : "on credit"}{" "}
                    ·{" "}
                    {fee.payer === "sender"
                      ? ru
                        ? "платит отправитель"
                        : "paid by sender"
                      : ru
                        ? "платит получатель"
                        : "paid by recipient"}{" "}
                    · {ru ? "получатель комиссии" : "fee recipient"}{" "}
                    {fee.recipientStoreId || v.storeTitle} ·{" "}
                    {fee.refundable
                      ? ru
                        ? "возвратная"
                        : "refundable"
                      : ru
                        ? "невозвратная"
                        : "nonrefundable"}
                  </p>
                ))}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

function BankTerms({
  subjectId,
  storeId,
  language,
  currencies,
  offer,
  latest,
  refresh,
  onDenied,
}: IProps & {
  offer: { id: string; sku: string };
  latest?: IAccountOffer;
  refresh: (id: string) => void;
}) {
  const ru = language === "ru";
  const [kind, setKind] = useState(
    latest && latest.baseCurrencyId !== latest.quoteCurrencyId
      ? "exchange"
      : "transfer",
  );
  const [currencyId, setCurrencyId] = useState(
    latest?.baseCurrencyId ?? currencies[0]?.id ?? "",
  );
  const [quoteCurrencyId, setQuoteCurrencyId] = useState(
    latest && latest.quoteCurrencyId !== currencyId
      ? latest.quoteCurrencyId
      : (currencies.find((c) => c.id !== currencyId)?.id ?? ""),
  );
  const [bid, setBid] = useState(latest?.bid ?? "");
  const [ask, setAsk] = useState(latest?.ask ?? "");
  const [seconds, setSeconds] = useState(String(latest?.quoteSeconds ?? 60));
  const [validUntil, setValidUntil] = useState(() => {
    if (!latest?.validUntil) return "";
    const expiry = new Date(latest.validUntil);
    if (expiry.getTime() <= Date.now()) return "";
    return new Date(expiry.getTime() - expiry.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 19);
  });
  const [fees, setFees] = useState<{ key: string; fee: IBankFee }[]>(() =>
    (latest?.fees ?? []).map((fee, i) => ({ key: String(i), fee })),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const code = (id: string) => currencies.find((c) => c.id === id)?.code ?? id;
  const decimal = (s: string) => s.trim().replace(",", ".");
  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const saved =
        await subjectApi.ecommerceModuleStoreFindByIdOfferFindByIdPriceCreate({
          id: subjectId,
          ecommerceModuleStoreId: storeId,
          ecommerceModuleOfferId: offer.id,
          data: {
            ...(kind === "exchange"
              ? {
                  baseCurrencyId: currencyId,
                  quoteCurrencyId,
                  bid: decimal(bid) || null,
                  ask: decimal(ask) || null,
                }
              : { currencyId }),
            quoteSeconds: Number(seconds),
            ...(validUntil
              ? { validUntil: new Date(validUntil).toISOString() }
              : {}),
            fees: fees.map(({ fee }) => ({
              ...fee,
              ...(kind === "transfer" && { side: undefined }),
              value: decimal(fee.value),
            })),
          },
        });
      refresh(saved.id);
    } catch (e) {
      const status = (e as { status?: number } | null)?.status;
      if (status === 401 || status === 403) {
        (onDenied ?? setError)(
          ru
            ? "Сервер отклонил публикацию тарифа. Доступ запрещён."
            : "Access denied when publishing these prices.",
        );
        return;
      }
      setError(
        e instanceof Error
          ? e.message
          : ru
            ? "Не удалось опубликовать."
            : "Publication failed.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={publish} className="grid gap-3 text-sm">
      <strong>{offer.sku}</strong>
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <label className={field}>
          {ru ? "Услуга" : "Service"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Услуга" : "Service"}
            value={kind}
            onValueChange={setKind}
            options={[
              { value: "transfer", label: ru ? "Перевод" : "Transfer" },
              { value: "exchange", label: ru ? "Обмен" : "Exchange" },
            ]}
          />
        </label>
        {kind === "transfer" ? (
          <label className={field}>
            {ru ? "Валюта перевода" : "Transfer currency"}
            <Select
              ui="shadcn"
              aria-label={ru ? "Валюта перевода" : "Transfer currency"}
              value={currencyId}
              onValueChange={setCurrencyId}
              options={currencies.map((c) => ({ value: c.id, label: c.code }))}
            />
          </label>
        ) : (
          <>
            <label className={field}>
              {ru ? "Базовая валюта" : "Base currency"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Базовая валюта" : "Base currency"}
                value={currencyId}
                onValueChange={(id) => {
                  setCurrencyId(id);
                  if (id === quoteCurrencyId)
                    setQuoteCurrencyId(
                      currencies.find((c) => c.id !== id)?.id ?? "",
                    );
                }}
                options={currencies.map((c) => ({
                  value: c.id,
                  label: c.code,
                }))}
              />
            </label>
            <label className={field}>
              {ru ? "Валюта цены" : "Quote currency"}
              <Select
                ui="shadcn"
                aria-label={ru ? "Валюта цены" : "Quote currency"}
                value={quoteCurrencyId}
                onValueChange={setQuoteCurrencyId}
                options={currencies
                  .filter((c) => c.id !== currencyId)
                  .map((c) => ({ value: c.id, label: c.code }))}
              />
            </label>
            {(
              [
                [ru ? "Банк покупает" : "Bank buys", bid, setBid],
                [ru ? "Банк продаёт" : "Bank sells", ask, setAsk],
              ] as const
            ).map(([label, price, change]) => (
              <label key={label} className={field}>
                {label}{" "}
                {quoteCurrencyId &&
                  currencyId &&
                  `(${code(quoteCurrencyId)} / ${code(currencyId)})`}
                <Input
                  inputMode="decimal"
                  pattern="[0-9]+([.,][0-9]+)?"
                  value={price}
                  onChange={(e) => change(e.target.value)}
                  placeholder={ru ? "Сторона закрыта" : "Side closed"}
                />
              </label>
            ))}
          </>
        )}
        <label className={field}>
          {ru ? "Срок котировки, секунд" : "Quote validity, seconds"}
          <Input
            type="number"
            min="1"
            max="86400"
            required
            value={seconds}
            onChange={(e) => setSeconds(e.target.value)}
          />
        </label>
        <label className={field}>
          {ru ? "Предложение действует до" : "Offer expires on"}
          <Input
            type="datetime-local"
            step="1"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
          />
        </label>
      </fieldset>
      {fees.map(({ key, fee }) => (
        <BankFeeFields
          key={key}
          fee={fee}
          language={language}
          currencies={currencies}
          baseId={currencyId}
          quoteId={kind === "exchange" ? quoteCurrencyId : currencyId}
          disabled={pending}
          onChange={(fee) =>
            setFees((rows) =>
              rows.map((r) => (r.key === key ? { key, fee } : r)),
            )
          }
          onRemove={() => setFees((rows) => rows.filter((r) => r.key !== key))}
        />
      ))}
      {!fees.length && <p>{ru ? "Без комиссии" : "No fee"}</p>}
      <Button
        type="button"
        variant="outline"
        className="w-fit rounded-md"
        disabled={pending || fees.length >= 16}
        onClick={() =>
          setFees([
            ...fees,
            {
              key: crypto.randomUUID(),
              fee: {
                kind: "fixed",
                value: "",
                payer: "sender",
                basis: "source",
                refundable: false,
              },
            },
          ])
        }
      >
        {ru ? "Добавить комиссию" : "Add fee"}
      </Button>
      <Button
        className={primary}
        disabled={
          pending ||
          !currencyId ||
          (kind === "exchange" &&
            (!quoteCurrencyId || quoteCurrencyId === currencyId))
        }
      >
        {ru ? "Опубликовать условия" : "Publish terms"}
      </Button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
