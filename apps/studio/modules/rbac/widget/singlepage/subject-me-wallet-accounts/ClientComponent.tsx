"use client";

import { Component as BillingModuleWallet } from "../../../../billing/wallet";
import { Component as BillingModuleTransaction } from "../../../../billing/transaction";

import { WorkspaceNotice } from "../../../../shared/record-table";
import { LockKeyhole, Landmark, Receipt, ArrowDownToLine } from "lucide-react";
import { useWorkspaceHistory } from "../../../useWorkspaceHistory";
import { useEffect, useRef, useState } from "react";
import { Component as SharedIcon } from "../../../../shared/icon";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";

import { StoreTab, StoreTabs } from "../shared/StoreTabs";
import { Component as EcommerceModuleStore } from "../../../../ecommerce/store";
import { storeTitle } from "../../../../ecommerce/store/shared/sections";

import { CopyIdentifier } from "../../../../billing/wallet/shared/CopyIdentifier";

import {
  banks,
  formatted,
  initialWallets,
  personalWallet,
  type Wallet,
} from "./fixture";
import { styles } from "../../../../billing/wallet/shared/styles";
import type { IComponentProps } from "./interface";

export function Component({
  variant = "subject-me-wallet-accounts",
  language = "ru",
  scenario,
  funded,
  company = false,
  walletId,
  transactionId,
  view = scenario || company || walletId ? "balance" : "list",
  storeId,
  role,
  onNavigate,
  empty,
  longValues,
  depositHref = "/ecommerce",
  linkTarget = "_self",
}: IComponentProps) {
  const en = language === "en";
  const store =
    company ||
    Boolean(
      scenario && scenario !== "bid-only" && scenario !== "lost-response",
    );
  const [wallets, setWallets] = useState<Wallet[]>(() =>
    empty || role === "revoked" || (company && storeId && storeId !== "forma")
      ? []
      : store || scenario || longValues || funded !== false
        ? initialWallets(en, store, longValues)
        : [personalWallet(en)],
  );
  const [account, setAccount] = useState<string | null>(() =>
    view === "list"
      ? null
      : (walletId ??
        (view === "no-bank" && wallets.length > 1
          ? "2064"
          : (wallets[0]?.id ?? null))),
  );
  const wallet = wallets.find((w) => w.id === account);
  const [unavailable, setUnavailable] = useState(
    scenario === "access-denied" || role === "revoked",
  );
  const [currency, setCurrency] = useState("RUB");
  const [detail, setDetail] = useState<string | null>(
    scenario === "access-revoked"
      ? "transfer"
      : view === "transaction"
        ? ((transactionId
            ? wallet?.history.find((item) => item.id === transactionId)
            : wallet?.history[0]
          )?.id ?? "transaction")
        : view === "settings" ||
            view === "transactions" ||
            view === "transfer" ||
            (view === "exchange" && !store)
          ? view
          : null,
  );
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const previousRow = useRef<string | null>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const navigated = useRef(false);
  const editing = detail === "create" || detail === "settings";
  const create = en ? "Create account" : "Создать счёт";
  const settings = en ? "Account settings" : "Настройки счёта";
  const title =
    editing && !wallet
      ? create
      : store
        ? wallet && !unavailable
          ? wallet.title
          : en
            ? "Company accounts"
            : "Счета компании"
        : en
          ? "Money"
          : "Деньги";
  const active =
    wallet?.balances.find((b) => b.code === currency) ?? wallet?.balances[0];
  const bank = banks.find((b) => b.id === wallet?.bank)?.[language];
  const receipt = wallet?.history.find((item) => item.id === detail);
  const exchange = detail === "exchange";
  const bidOnly = scenario === "bid-only";
  const pair =
    wallet?.balances.some((b) => b.code === "RUB") &&
    wallet?.balances.some((b) => b.code === "USD");
  const canExchange = Boolean(
    !store &&
    bank &&
    pair &&
    (active?.code === "USD" || (active?.code === "RUB" && !bidOnly)),
  );
  const amount = (value: bigint) => formatted(value, en);

  useEffect(() => {
    if (!navigated.current) return;
    navigated.current = false;
    const node = root.current;
    if (!node) return;
    // A previous tab can be scrolled well past the sticky wallet header.
    const insideWallet = Boolean(account && !store);
    if (insideWallet) node.scrollIntoView?.({ block: "start" });
    if (detail && !editing && heading.current) {
      heading.current.focus({ preventScroll: insideWallet });
      return;
    }
    if (editing) return;
    if (!account && previousRow.current) {
      const row = node.querySelector<HTMLButtonElement>(
        '[data-id="' + previousRow.current + '"] button',
      );
      previousRow.current = null;
      if (row) {
        row.focus();
        return;
      }
    }
    if (returnFocus.current?.isConnected) {
      returnFocus.current.focus();
      returnFocus.current = null;
      return;
    }
    const h1 = node.querySelector("h1");
    if (h1) {
      h1.tabIndex = -1;
      h1.focus();
    }
  }, [account, detail, editing, store, unavailable]);

  function open(value: string | null, source?: HTMLButtonElement) {
    setMessage("");
    navigated.current = true;
    if (source) returnFocus.current = source;
    setDetail(value);
    if (value === "create") return;
    if (
      value === "settings" ||
      value === "transactions" ||
      value === "transfer" ||
      value === "exchange"
    )
      onNavigate?.(value);
    else onNavigate?.(value ? "transaction" : "balance");
  }
  function select(next?: Wallet) {
    setAccount(next?.id ?? null);
    setCurrency(next?.balances[0].code ?? "RUB");
    returnFocus.current = null;
    setDetail(null);
    setMessage("");
    navigated.current = true;
    onNavigate?.(next ? "balance" : "list");
  }
  function update(next: Wallet) {
    setWallets((current) => current.map((w) => (w.id === next.id ? next : w)));
  }
  const record = useWorkspaceHistory(account, (id) =>
    select(wallets.find((item) => item.id === id)),
  );
  function save(next: Wallet) {
    if (!wallet) {
      previousRow.current = next.id;
      record(next.id);
    }
    if (wallet) update(next);
    else setWallets((current) => [...current, next]);
    const previousCurrency = currency;
    select(next);
    if (wallet && next.balances.some((b) => b.code === previousCurrency))
      setCurrency(previousCurrency);
    setMessage(
      wallet
        ? en
          ? "Changes saved."
          : "Изменения сохранены."
        : en
          ? "Account created."
          : "Счёт создан.",
    );
  }
  function showWallets() {
    previousRow.current = wallet?.id ?? null;
    record(null);
    select();
  }
  const action =
    !unavailable &&
    (wallet ? (
      store && (
        <CopyIdentifier key={wallet.id} id={wallet.id} language={language} />
      )
    ) : editing ? null : store ? (
      <BillingModuleWallet
        variant="money-create-revenue"
        language={language}
        wallets={wallets}
        onCreate={save}
      />
    ) : (
      <div className="flex min-w-0 flex-wrap gap-2">
        {wallets.length > 0 && (
          <a
            href={depositHref}
            target={linkTarget}
            className={styles.secondary}
          >
            <ArrowDownToLine aria-hidden className="size-5" />
            {en ? "Top up" : "Пополнить"}
          </a>
        )}
        <button
          type="button"
          className={styles.primary}
          onClick={(event) => open("create", event.currentTarget)}
        >
          <SharedIcon variant="phosphor" name="plus" size={20} />
          {create}
        </button>
      </div>
    ));
  const notice = unavailable && (
    <WorkspaceNotice
      icon={LockKeyhole}
      role="alert"
      title={
        en
          ? "Access to the store account is closed."
          : "Доступ к счёту магазина закрыт."
      }
    />
  );
  const connectBank = {
    label: en ? "Open account settings" : "Открыть настройки счёта",
    onClick: () => open("settings"),
  };
  const noExchange = !bank
    ? en
      ? "Connect a bank to exchange currencies."
      : "Для обмена валют подключите банк."
    : bidOnly && active?.code === "RUB"
      ? en
        ? "The bank is not selling USD right now."
        : "Банк временно не продаёт USD."
      : en
        ? "Choose a wallet with RUB and USD to exchange currencies."
        : "Для обмена выберите кошелёк с RUB и USD.";
  const records = exchange
    ? wallet?.history.filter((item) => item.icon === "currency-circle-dollar")
    : wallet?.history;
  const history = (
    <BillingModuleTransaction
      variant="money-list"
      records={records}
      language={language}
      exchange={exchange}
      onOpen={open}
      description={exchange && !canExchange ? noExchange : undefined}
      action={exchange && !bank ? connectBank : undefined}
    />
  );
  const rates = bank ? (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{bank} · USD / RUB</p>
      <dl className="grid grid-cols-2 divide-x divide-border rounded-xl bg-muted py-4 text-center">
        <div>
          <dt className="text-xs text-muted-foreground">
            {en ? "Bank buys" : "Банк покупает"}
          </dt>
          <dd className="mt-2 text-xl font-semibold tabular-nums">
            {amount(9000n)} ₽
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {en ? "Bank sells" : "Банк продаёт"}
          </dt>
          <dd className="mt-2 text-xl font-semibold tabular-nums">
            {bidOnly ? "—" : amount(9100n) + " ₽"}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        {en ? "Price per 1 USD · version 24" : "Цена за 1 USD · версия 24"}
      </p>
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">
      {en
        ? "Rates appear when you connect a bank."
        : "Курсы появятся после подключения банка."}
    </p>
  );
  const operation = detail &&
    !editing &&
    detail !== "transactions" &&
    wallet &&
    active &&
    bank && (
      <>
        <div className="flex items-center justify-between gap-3">
          <h2
            tabIndex={-1}
            ref={heading}
            className="scroll-mt-64 text-xl font-semibold tracking-tight"
          >
            {receipt
              ? (en ? "Receipt #" : "Квитанция № ") + receipt.id
              : exchange
                ? en
                  ? "Bank quote"
                  : "Котировка банка"
                : en
                  ? "Transfer terms"
                  : "Условия перевода"}
          </h2>
          <button
            type="button"
            aria-label={en ? "Close details" : "Закрыть детали"}
            className={styles.close}
            onClick={() => open(receipt ? "transactions" : null)}
          >
            <SharedIcon variant="phosphor" name="x" size={20} />
          </button>
        </div>
        {receipt ? (
          <BillingModuleTransaction
            variant="money-receipt"
            receipt={receipt}
            language={language}
          />
        ) : (
          <BillingModuleWallet
            variant="money-operation"
            key={wallet.id + active.code + detail}
            language={language}
            bank={bank}
            kind={exchange ? "exchange" : "transfer"}
            currency={active.code}
            available={amount(active.available)}
            confirmationError={
              scenario === "history-only" && detail === "transfer"
                ? en
                  ? "You do not have permission to confirm this transfer."
                  : "У вас нет права подтвердить перевод."
                : undefined
            }
            revokeAccess={
              scenario === "access-revoked"
                ? () => {
                    open(null);
                    setUnavailable(true);
                  }
                : undefined
            }
            lostResponse={scenario === "lost-response"}
            onComplete={({
              id,
              debit,
              credit,
              creditCode,
              purpose,
              recipientName,
              fee,
            }) => {
              update({
                ...wallet,
                balances: wallet.balances.map((b) => ({
                  ...b,
                  available:
                    b.available -
                    (b.code === active.code ? debit : 0n) +
                    (exchange && b.code === creditCode ? credit : 0n),
                })),
                history: [
                  {
                    id,
                    name: exchange
                      ? (en ? "Exchange " : "Обмен ") +
                        active.code +
                        " → " +
                        creditCode
                      : recipientName,
                    detail: purpose,
                    icon: exchange
                      ? "currency-circle-dollar"
                      : "paper-plane-tilt",
                    debit: "−" + amount(debit) + " " + active.code,
                    credit: "+" + amount(credit) + " " + creditCode,
                    fee: amount(fee) + " " + active.code,
                    bank,
                  },
                  ...wallet.history,
                ],
              });
            }}
          />
        )}
      </>
    );
  const tabs = [
    { key: null, label: en ? "Balance" : "Баланс" },
    { key: "transactions", label: en ? "Transactions" : "Транзакции" },
    ...(!store
      ? [{ key: "exchange", label: en ? "Currency exchange" : "Обмен" }]
      : []),
    { key: "settings", label: settings },
  ];
  const transactions = detail === "transactions";
  const historyTitle = exchange
    ? en
      ? "Exchange history"
      : "История обменов"
    : transactions
      ? en
        ? "Transactions"
        : "Транзакции"
      : en
        ? "Recent transactions"
        : "Последние операции";
  const historyPanel = (
    <section className="grid min-w-0 gap-4" aria-label={historyTitle}>
      <h2
        className="scroll-mt-64 text-xl font-semibold tracking-tight"
        tabIndex={-1}
        ref={transactions || (exchange && !canExchange) ? heading : undefined}
      >
        {historyTitle}
      </h2>
      {history}
    </section>
  );
  const accountTabs =
    wallet && !notice ? (
      <StoreTabs label={en ? "Account sections" : "Разделы счёта"}>
        {tabs.map((tab) => (
          <StoreTab
            key={tab.key ?? "balance"}
            aria-current={
              (receipt || detail === "transaction"
                ? "transactions"
                : detail === "transfer"
                  ? null
                  : detail) === tab.key
                ? "page"
                : undefined
            }
            onClick={(event) => open(tab.key, event.currentTarget)}
          >
            {tab.label}
          </StoreTab>
        ))}
      </StoreTabs>
    ) : null;
  const content =
    notice ||
    (account && !wallet ? (
      <WorkspaceNotice
        icon={Landmark}
        role="alert"
        title={en ? "Wallet not found" : "Кошелёк не найден"}
        action={{
          label: en ? "All wallets" : "Все кошельки",
          onClick: showWallets,
        }}
      />
    ) : !wallet ? (
      editing ? (
        <BillingModuleWallet
          variant="money-settings"
          language={language}
          onClose={() => select()}
          onSave={save}
        />
      ) : (
        <BillingModuleWallet
          variant="money-list"
          personal={!store}
          wallets={wallets}
          language={language}
          onSelect={(next) => {
            previousRow.current = next.id;
            record(next.id);
            select(next);
          }}
        />
      )
    ) : (
      <div data-wallet-id={wallet.id} className="grid min-w-0 gap-6">
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        {editing ? (
          <>
            <BillingModuleWallet
              variant="money-settings"
              language={language}
              key={wallet.id}
              wallet={wallet}
              onClose={() => open(null)}
              onSave={(next) => {
                update(next);
                setMessage(en ? "Saved." : "Сохранено.");
              }}
            />
            {store && (
              <BillingModuleWallet
                variant="money-assignments"
                key={wallet.id}
                wallet={wallet}
                update={update}
                language={language}
              />
            )}
          </>
        ) : transactions || (exchange && !canExchange) ? (
          historyPanel
        ) : detail === "transaction" ? (
          <WorkspaceNotice
            icon={Receipt}
            role="alert"
            title={en ? "Transaction unavailable." : "Транзакция недоступна."}
            description={
              en
                ? "This wallet has no matching transaction."
                : "В этом кошельке такой операции нет."
            }
            action={{
              label: en ? "All transactions" : "Все транзакции",
              onClick: () => open("transactions"),
            }}
          />
        ) : detail === "transfer" && !bank ? (
          <WorkspaceNotice
            icon={Landmark}
            title={
              en
                ? "Connect a bank to make a transfer"
                : "Для перевода подключите банк"
            }
            description={
              en
                ? "Choose a bank in wallet settings or switch to another wallet."
                : "Выберите банк в настройках или переключитесь на другой кошелёк."
            }
            action={connectBank}
          />
        ) : detail ? (
          <>
            <section
              className={styles.panel + " mx-auto w-full max-w-2xl"}
              aria-label={en ? "Transaction details" : "Детали операции"}
            >
              {operation || (
                <p role="status" className="text-sm text-muted-foreground">
                  {en
                    ? "Connect a bank to continue."
                    : "Чтобы продолжить, выберите банк в настройках счёта."}
                </p>
              )}
            </section>
            {exchange && (
              <section className={styles.panel + " mx-auto w-full max-w-2xl"}>
                {rates}
              </section>
            )}
            {(exchange ||
              scenario === "history-only" ||
              scenario === "lost-response") &&
              historyPanel}
          </>
        ) : (
          <>
            <BillingModuleWallet
              variant="money-balance"
              wallet={wallet}
              active={active}
              language={language}
              store={store}
              bank={bank}
              noExchange={canExchange ? undefined : noExchange}
              depositHref={depositHref}
              linkTarget={linkTarget}
              onTransfer={(trigger) => open("transfer", trigger)}
              onSettings={() => open("settings")}
              onCurrency={(code) => {
                setCurrency(code);
                setMessage("");
              }}
            />
            {(scenario === "history-only" || scenario === "lost-response") &&
              historyPanel}
          </>
        )}
      </div>
    ));
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant={variant}
      data-ds-block="rbac.widget.subject-me-wallet-accounts"
      className="scroll-mt-20"
      ref={root}
    >
      {store ? (
        <section className="mx-auto grid w-full min-w-0 max-w-7xl gap-6 px-4 py-8 text-foreground [overflow-wrap:anywhere] sm:px-6 lg:px-8">
          <EcommerceModuleStore
            variant="store-header"
            language={language}
            title={storeTitle(storeId, en)}
            storeId={storeId}
            section="wallets"
          >
            {accountTabs}
          </EcommerceModuleStore>
          {(scenario === "first-owner" || scenario === "second-owner") && (
            <p className="text-sm text-muted-foreground">
              {en ? "Owner" : "Владелец"} ·{" "}
              {scenario === "first-owner"
                ? en
                  ? "Anna K."
                  : "Анна К."
                : en
                  ? "Boris K."
                  : "Борис К."}
            </p>
          )}
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
            {action}
          </header>
          {content}
        </section>
      ) : (
        <WebsiteBuilderModuleWidget
          variant="content-wallet-accounts"
          title={title}
          language={language}
          action={action}
          walletHeader={
            wallet && active && !notice ? (
              <BillingModuleWallet
                variant="money-header"
                wallet={wallet}
                balance={active}
                bank={bank}
                language={language}
                onBack={showWallets}
              />
            ) : undefined
          }
          tabs={accountTabs}
        >
          {content}
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
