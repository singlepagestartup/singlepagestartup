"use client";

import { useEffect, useState } from "react";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { Select } from "@sps/ui-adapter";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import {
  storeWalletsSchema,
  type IAccountOffer,
  type IAccountWallet,
  type IStoreSettlementWallet,
  type IWalletOverview,
} from "@sps/rbac/models/subject/sdk/model";
import { WalletOperation } from "./WalletOperation";
import type { IWalletFundingRequest } from "./interface";

interface IProps extends IWalletFundingRequest {
  subjectId: string;
  language: string;
  overview: IWalletOverview;
  onSourceChange: (walletId: string, currencyId: string) => void;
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
  onSuccess,
  onReceipt,
}: IProps) {
  const ru = language === "ru";
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const stores = overview.stores.filter((store) => store.id !== storeId);
  const sourceStoreId = stores.find(
    (store) => store.id === selectedStoreId,
  )?.id;
  const request = { storeId } as const;
  const canRead = Boolean(
    recipientWalletId &&
    currencyId &&
    storeWalletsSchema.safeParse(request).success,
  );
  const storeWallets = subjectApi.storeWallets({
    id: subjectId,
    data: request,
    enabled: canRead,
  });
  const sourceWallets = subjectApi.storeWallets({
    id: subjectId,
    data: { storeId: sourceStoreId ?? "" },
    enabled: Boolean(sourceStoreId && canRead),
  });
  const status = (storeWallets.error as { status?: number } | null)?.status;
  const accessDenied = status === 401 || status === 403;
  const recipient = storeWallets.data?.find(
    (wallet) => wallet.id === recipientWalletId,
  );
  const currency = recipient?.balances.find(
    (balance) => balance.currencyId === currencyId && balance.roles.length > 0,
  );
  if (canRead && storeWallets.isPending) {
    return (
      <p role="status">
        {ru ? "Загружаем счёт магазина…" : "Loading store account…"}
      </p>
    );
  }
  if (!canRead || accessDenied || !recipient || !currency?.acceptsTransfers) {
    return (
      <p role="alert">
        {ru
          ? "Расчётный счёт магазина недоступен."
          : "The store settlement account is unavailable."}
      </p>
    );
  }

  const bank = recipient.bank;
  if (!bank) {
    return (
      <p role="status">
        {ru
          ? "У счёта магазина нет обслуживающего банка."
          : "The store account has no servicing bank."}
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
  const sources = possibleSources.filter(
    (wallet) =>
      wallet.actions.includes("store-funding:" + storeId) &&
      wallet.id !== recipient.id &&
      wallet.bank?.id === bank.id &&
      wallet.allowedCurrencyIds?.includes(currencyId),
  );
  if (!sources.length) {
    return (
      <>
        {" "}
        {selector}
        <p role="status">
          {ru
            ? `Для пополнения нужен счёт в ${currency.code} в банке «${bank.title}».`
            : `Choose an account in ${currency.code} at ${bank.title}.`}
        </p>
      </>
    );
  }
  const offers = overview.offers.filter(
    (offer) =>
      offer.storeId === bank.id &&
      offer.baseCurrencyId === currencyId &&
      offer.quoteCurrencyId === currencyId,
  );
  if (!offers.length) {
    return (
      <p role="status">
        {ru
          ? `Банк «${bank.title}» не предлагает переводы в ${currency.code}.`
          : `${bank.title} has no transfer offer in ${currency.code}.`}
      </p>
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
        recipient={recipient}
        currencyId={currencyId}
        currencyCode={currency.code}
        overview={overview}
        sources={sources}
        offers={offers}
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
  | "onSuccess"
  | "onReceipt"
> {
  recipient: IStoreSettlementWallet;
  currencyCode: string;
  sources: IAccountWallet[];
  offers: IAccountOffer[];
}

function FundingTransfer({
  subjectId,
  storeId,
  language,
  recipient,
  currencyId,
  currencyCode,
  overview,
  sources,
  offers,
  onSourceChange,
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
  const sourceLabel = ru ? "Списать со счёта" : "Pay from account";
  return (
    <WalletOperation
      key={JSON.stringify([source.id, source.actions])}
      subjectId={subjectId}
      language={language}
      wallet={source}
      wallets={sources}
      currencyId={currencyId}
      currencies={overview.currencies}
      kind="transfer"
      offers={offers}
      funding={{
        storeId,
        recipient,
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
