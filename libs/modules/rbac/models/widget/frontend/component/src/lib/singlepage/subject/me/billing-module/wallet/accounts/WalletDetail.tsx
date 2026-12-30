"use client";
import { useState } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { useRouter } from "next/navigation";
import { Button } from "@sps/shared-ui-shadcn/button";
import {
  walletHref,
  type IAccountWallet,
  type IStoreSettlementWallet,
  type IWalletOverview,
  type IWalletLocation,
} from "@sps/rbac/models/subject/sdk/model";
import { WalletPlans } from "./WalletPlans";
import { WalletHistory } from "./WalletHistory";
import { WalletBalance } from "./WalletBalance";
import { AccountPolicy } from "./AccountPolicy";
import { Skeleton } from "./Skeleton";
import { BankRates } from "./BankRates";
import { WalletOperation } from "./WalletOperation";

import { variant } from "./interface";
import { WalletAssignments } from "../../../ecommerce-module/store/wallets/WalletAssignments";

interface IDetailProps extends IWalletLocation {
  wallet: IAccountWallet;
  settlement?: IStoreSettlementWallet;
  subjectId: string;
  overview?: IWalletOverview;
  overviewPending: boolean;
  onRefresh: () => void;
}

export function WalletDetail({
  subjectId,
  language,
  storeId,
  wallet,
  settlement,
  overview,
  overviewPending,
  section,
  transactionId,
  currencyId,
  onRefresh,
}: IDetailProps) {
  const ru = language === "ru";
  const router = useRouter();
  const [denial, setDenial] = useState("");
  const location = { language, storeId, walletId: wallet.id };
  const settings =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletOptions({
      id: subjectId,
      ecommerceModuleStoreId: storeId ?? "",
      enabled: Boolean(storeId && section === "settings"),
    });
  const transfers =
    subjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind(
      {
        id: subjectId,
        ecommerceModuleStoreId: storeId ?? "",
        billingModuleWalletId: wallet.id,
        enabled: Boolean(storeId && section === "transfer" && wallet.bank),
      },
    );
  const companyRead = section === "settings" ? settings : transfers;
  const options = storeId
    ? section === "settings" && !settings.isError
      ? settings.data
      : undefined
    : overview;
  const currencies = (options?.currencies ?? []).filter(
    (row) => row.code.toUpperCase() !== "TOKEN",
  );
  for (const {
    code,
    currencyTitle,
    precision,
    currencyId: id,
  } of settlement?.balances ?? []) {
    if (!currencies.some((c) => c.id === id) && code.toUpperCase() !== "TOKEN")
      currencies.push({ id, code, precision, title: currencyTitle ?? code });
  }
  const accountBalances =
    settlement && section
      ? settlement.balances.filter((row) => row.roles.length > 0)
      : wallet.balances;
  const balances = accountBalances.filter((b) =>
    currencies.some((c) => c.id === b.currencyId),
  );
  const bankOffers = storeId
    ? section === "transfer" && !transfers.isError
      ? transfers.data
      : undefined
    : overview?.offers;
  const offers = (bankOffers ?? []).filter(
    (o) => o.storeId === wallet.bank?.id,
  );
  const rates = offers.filter((o) => o.baseCurrencyId !== o.quoteCurrencyId);
  const [selected, setSelected] = useState(currencyId);
  const balance = selected
    ? balances.find((row) => row.currencyId === selected)
    : balances[0];

  const historyProps = {
    ...location,
    subjectId,
    currencies,
    walletTitle: wallet.title,
    bank: wallet.bank,
    offers: overview?.offers,
  };
  const panel = "min-w-0 rounded-2xl border border-border bg-card p-5";
  function receipt(storeId: string, walletId: string, transactionId: string) {
    router.push(walletHref({ language, storeId, walletId, transactionId }));
  }
  function content() {
    if (section === "transactions")
      return (
        <>
          {!storeId && !transactionId && (
            <WalletPlans
              language={language}
              subjectId={subjectId}
              wallet={wallet}
              currencies={currencies}
              offers={offers.filter(
                (offer) => offer.baseCurrencyId === offer.quoteCurrencyId,
              )}
            />
          )}
          <WalletHistory
            {...historyProps}
            view="transactions"
            transactionId={transactionId}
          />
        </>
      );
    if (!section)
      return (
        <WalletBalance
          wallet={wallet}
          settlement={settlement}
          language={language}
          currencies={currencies}
          balance={balance}
          onCurrencyChange={setSelected}
        />
      );
    const unavailable = (storeId ? companyRead.isPending : overviewPending) ? (
      <Skeleton />
    ) : (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
        {ru
          ? "Не удалось загрузить список валют и тарифы банка."
          : "Could not load available currencies and bank rates."}
        <Button
          type="button"
          onClick={() => (storeId ? void companyRead.refetch() : onRefresh())}
          variant="outline"
        >
          {ru ? "Повторить" : "Retry"}
        </Button>
      </div>
    );
    if (section === "settings") {
      const bankSettlement = settlement?.balances.some(({ roles }) =>
        roles.includes("bank-settlement"),
      );
      const servicingBanks = (options?.servicingBanks ?? []).filter(
        (bank) =>
          !bankSettlement || bank.id !== storeId || bank.id === wallet.bank?.id,
      );
      return (
        <div className={panel + " grid gap-5"}>
          <h2 className="text-xl font-semibold">
            {ru ? "Настройки счёта" : "Account settings"}
          </h2>
          {options ? (
            <AccountPolicy
              key={JSON.stringify([
                wallet.id,
                wallet.title,
                wallet.currencyIds,
                wallet.bank?.assignmentId,
              ])}
              variant={variant}
              subjectId={subjectId}
              wallet={wallet}
              currencies={currencies}
              servicingBanks={servicingBanks}
              language={language}
              onSuccess={onRefresh}
              onDenied={setDenial}
            />
          ) : (
            unavailable
          )}
          {settlement && (
            <WalletAssignments
              subjectId={subjectId}
              language={language}
              wallet={settlement}
            />
          )}
        </div>
      );
    }
    const exchange = section === "exchange";
    if (!wallet.bank)
      return exchange ? (
        <WalletHistory {...historyProps} view="exchange" />
      ) : (
        <p className={panel}>
          {ru
            ? "Операция недоступна для этого счёта."
            : "This operation is unavailable for this account."}
        </p>
      );
    if (!bankOffers)
      return (
        <>
          <div className={panel}>{unavailable}</div>
          {exchange && <WalletHistory {...historyProps} view="exchange" />}
        </>
      );
    if (exchange) {
      return (
        <>
          {rates.length && balances.length ? (
            <section className={panel + " mx-auto w-full max-w-[32rem]"}>
              <WalletOperation
                kind="exchange"
                key={wallet.id}
                subjectId={subjectId}
                language={language}
                wallet={wallet}
                offers={rates}
                currencies={currencies}
                exchangeSources={balances.map((row) => row.currencyId)}
                currencyId={selected ?? ""}
                onSuccess={onRefresh}
                onReceipt={(id) => receipt(storeId ?? "", wallet.id, id)}
                onDenied={setDenial}
              />
            </section>
          ) : (
            <BankRates
              language={language}
              offers={rates}
              currencies={currencies}
              notice={
                ru
                  ? "Банк не предлагает обмен из доступных валют счёта."
                  : "The bank has no exchange offers for the available source currencies."
              }
            />
          )}
          <WalletHistory {...historyProps} view="exchange" />
        </>
      );
    }
    return (
      <section className={panel + " mx-auto grid w-full max-w-2xl gap-4"}>
        <WalletOperation
          kind="transfer"
          key={wallet.id}
          subjectId={subjectId}
          language={language}
          wallet={wallet}
          currencies={currencies}
          currencyId={balance?.currencyId ?? selected ?? ""}
          offers={offers.filter(
            (offer) => offer.baseCurrencyId === offer.quoteCurrencyId,
          )}
          onSuccess={onRefresh}
          onReceipt={(id) => receipt(storeId ?? "", wallet.id, id)}
          onDenied={setDenial}
        />
      </section>
    );
  }
  return (
    <div
      data-module="billing"
      data-model="wallet"
      data-id={wallet.id}
      data-variant={variant}
      className="grid min-w-0 gap-6"
    >
      {denial && (
        <p role="alert" className="text-sm text-destructive">
          {denial}
        </p>
      )}
      {content()}
    </div>
  );
}
