"use client";

import { useEffect, useState } from "react";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { Select } from "@sps/ui-adapter";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  storeWalletsSchema,
  type IAccountWallet,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { WalletOperation } from "./WalletOperation";
import type { IWalletFundingRequest } from "./interface";

interface IProps extends IWalletFundingRequest {
  subjectId: string;
  language: string;
  overview: IWalletOverview;
  onSourceChange: (walletId: string, currencyId: string) => void;
  onDenied?: (message: string) => void;
  onSuccess: () => void;
  onReceipt: (storeId: string, walletId: string, receiptId: string) => void;
}

export function WalletFunding({
  subjectId,
  storeId,
  recipientWalletId,
  currencyId,
  language,
  overview,
  onSourceChange,
  onDenied,
  onSuccess,
  onReceipt,
}: IProps) {
  const ru = language === "ru";
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const stores = (overview.stores ?? []).filter(
    (store) => store.id !== storeId,
  );
  const sourceStoreId = stores.find(
    (store) => store.id === selectedStoreId,
  )?.id;
  const sourceWallets = subjectApi.storeWallets({
    id: subjectId,
    data: { storeId: sourceStoreId ?? "" },
    enabled: Boolean(sourceStoreId),
  });
  const currency = overview.currencies.find((row) => row.id === currencyId);
  if (
    !recipientWalletId ||
    !currency ||
    !storeWalletsSchema.safeParse({ storeId }).success
  ) {
    return (
      <p role="alert">
        {ru
          ? "Проверьте реквизиты для пополнения счёта магазина."
          : "Check the store funding details."}
      </p>
    );
  }
  const selector = stores.length > 0 && (
    <Select
      ui="shadcn"
      aria-label={ru ? "Источник пополнения" : "Funding source"}
      className="w-fit rounded-md"
      value={sourceStoreId ?? "personal"}
      onValueChange={(value) =>
        setSelectedStoreId(value === "personal" ? "" : value)
      }
      options={[
        { value: "personal", label: ru ? "Личные счета" : "Personal accounts" },
        ...stores.map((store) => ({ value: store.id, label: store.title })),
      ]}
    />
  );
  const possibleSources = sourceStoreId
    ? (sourceWallets.data ?? [])
    : overview.wallets;
  const candidates = possibleSources.filter(
    (wallet) =>
      wallet.id !== recipientWalletId &&
      wallet.bank &&
      wallet.allowedCurrencyIds?.includes(currencyId),
  );
  if (sourceStoreId && sourceWallets.isError)
    return (
      <>
        {selector}
        <p role="alert">
          {ru
            ? "Не удалось открыть счета для списания."
            : "Could not read the source accounts."}
        </p>
      </>
    );
  if (sourceStoreId && sourceWallets.isPending)
    return (
      <>
        {selector}
        <p role="status">{ru ? "Загружаем счета…" : "Loading accounts…"}</p>
      </>
    );
  if (!candidates.length)
    return (
      <>
        {selector}
        <p role="status">
          {ru
            ? `Выберите другой источник или подключите к банку счёт в ${currency.code}.`
            : `Choose another source or connect a ${currency.code} account to a bank.`}
        </p>
      </>
    );
  const offers = overview.offers.filter(
    (offer) =>
      offer.baseCurrencyId === currencyId &&
      offer.quoteCurrencyId === currencyId,
  );
  const sources = candidates.filter((wallet) =>
    offers.some((offer) => offer.storeId === wallet.bank?.id),
  );
  if (!sources.length) {
    const matchingBank = candidates.find((wallet) =>
      overview.offers.some((offer) => offer.storeId === wallet.bank?.id),
    )?.bank;
    if (matchingBank)
      return (
        <>
          {selector}
          <p role="status">
            {ru
              ? `У банка «${matchingBank.title}» нет тарифа на перевод в ${currency.code}.`
              : `${matchingBank.title} has no transfer offer in ${currency.code}.`}
          </p>
        </>
      );
    return (
      <>
        {selector}
        <p role="status">
          {ru
            ? `У выбранных банков нет тарифа на перевод в ${currency.code}.`
            : `No transfer offer is available in ${currency.code} from these banks.`}
        </p>
      </>
    );
  }
  return (
    <>
      {selector}
      <FundingTransfer
        key={sourceStoreId ?? subjectId}
        subjectId={subjectId}
        storeId={storeId}
        language={language}
        recipientWalletId={recipientWalletId}
        currencyId={currencyId}
        overview={overview}
        sources={sources}
        offers={offers}
        onDenied={onDenied}
        onSourceChange={onSourceChange}
        onSuccess={onSuccess}
        onReceipt={onReceipt}
      />
    </>
  );
}

interface IFundingTransferProps extends Pick<
  IProps,
  | "subjectId"
  | "storeId"
  | "language"
  | "currencyId"
  | "overview"
  | "onSourceChange"
  | "onDenied"
  | "onSuccess"
  | "onReceipt"
> {
  recipientWalletId: string;
  sources: IAccountWallet[];
  offers: IWalletOverview["offers"];
}

function FundingTransfer({
  subjectId,
  storeId,
  language,
  recipientWalletId,
  currencyId,
  overview,
  sources,
  offers,
  onSourceChange,
  onDenied,
  onSuccess,
  onReceipt,
}: IFundingTransferProps) {
  const ru = language === "ru";
  const available = (wallet: IAccountWallet) =>
    wallet.balances.find((balance) => balance.currencyId === currencyId)
      ?.available ?? "0";
  const fundedSources = sources.filter(
    (wallet) => Number(available(wallet)) > 0,
  );
  const preferred =
    fundedSources.find((wallet) => wallet.id === overview.preferredWalletId) ??
    fundedSources[0] ??
    sources[0];
  const [selectedId, setSelectedId] = useState(preferred.id);
  const source =
    sources.find((wallet) => wallet.id === selectedId) ?? preferred;
  const sourceId = source.id;
  useEffect(
    () => onSourceChange(sourceId, currencyId),
    [sourceId, currencyId, onSourceChange],
  );
  const bankOffers = offers.filter(
    (offer) => offer.storeId === source.bank?.id,
  );
  const currencyCode = overview.currencies.find(
    (currency) => currency.id === currencyId,
  )?.code;
  const sourceLabel = ru ? "Списать со счёта" : "Pay from account";
  return (
    <WalletOperation
      key={source.id}
      onDenied={onDenied}
      subjectId={subjectId}
      language={language}
      wallet={source}
      wallets={sources}
      currencyId={currencyId}
      currencies={overview.currencies}
      kind="transfer"
      offers={bankOffers}
      funding={{
        storeId,
        recipient: { id: recipientWalletId, title: recipientWalletId },
        hasAvailableFunds: Number(available(source)) > 0,
        sourceSelector: (
          <label className="grid min-w-0 content-start gap-1 text-sm font-medium">
            {sourceLabel}
            <Select
              ui="shadcn"
              aria-label={sourceLabel}
              className="rounded-md"
              value={source.id}
              onValueChange={setSelectedId}
              options={sources.map((wallet) => ({
                value: wallet.id,
                label: `${wallet.title} · ${formatCurrencyAmount(available(wallet), language)} ${currencyCode}`,
              }))}
            />
          </label>
        ),
      }}
      onSuccess={onSuccess}
      onReceipt={(receiptId) =>
        onReceipt(source.storeId ?? "", source.id, receiptId)
      }
    />
  );
}
