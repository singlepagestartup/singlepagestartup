"use client";

import { ArrowDownToLine } from "lucide-react";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { useEffect, useRef, useState } from "react";
import { Component as SharedIcon } from "../../../../shared/icon";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { AccountOperationPreview } from "./AccountOperationPreview";
import { StoreHeader, storeTitle } from "../shared/StoreHeader";
import { CreateRevenueAccount } from "./CreateRevenueAccount";
import { AccountAssignments } from "./AccountAssignments";
import { CopyIdentifier } from "./CopyIdentifier";
import { AccountSettings } from "./AccountSettings";
import { WalletList } from "./WalletList";
import {
  banks,
  currencies,
  formatted,
  initialWallets,
  personalWallet,
  type Wallet,
} from "./fixture";
import { styles } from "./styles";
import type { IComponentProps } from "./interface";

export function Component({
  variant = "subject-me-wallet-accounts",
  view = "balance",
  language = "ru",
  scenario,
  funded,
  company = false,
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
      : store || scenario || longValues || funded
        ? initialWallets(en, store, longValues)
        : [personalWallet(en)],
  );
  const [account, setAccount] = useState(
    view === "list"
      ? null
      : view === "no-bank" && wallets.length > 1
        ? "2064"
        : wallets[0]?.id,
  );
  const [unavailable, setUnavailable] = useState(
    scenario === "access-denied" || role === "revoked",
  );
  const [currency, setCurrency] = useState("RUB");
  const [detail, setDetail] = useState<string | null>(
    scenario === "access-revoked"
      ? "transfer"
      : view === "transaction"
        ? (wallets[0]?.history[0]?.id ?? "transaction")
        : view === "settings" ||
            view === "transactions" ||
            view === "transfer" ||
            (view === "exchange" && !store)
          ? view
          : null,
  );
  const [message, setMessage] = useState("");
  const wallet = wallets.find((w) => w.id === account);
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
      : wallet && !unavailable
        ? wallet.title
        : store
          ? en
            ? "Company accounts"
            : "Счета компании"
          : en
            ? "Personal accounts"
            : "Личные счета";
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
    if (detail && !editing && heading.current) {
      heading.current.focus();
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
  }, [account, detail, editing, unavailable]);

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
    open(null);
    onNavigate?.(next ? "balance" : "list");
  }
  function update(next: Wallet) {
    setWallets((current) => current.map((w) => (w.id === next.id ? next : w)));
  }
  function save(next: Wallet) {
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
  const backLink = wallet && !store && !unavailable && (
    <button
      type="button"
      className={settingsFormStyles.plain}
      onClick={() => select()}
    >
      {en ? "Personal accounts" : "Личные счета"}
    </button>
  );
  const action =
    !unavailable &&
    (wallet ? (
      <div className="flex flex-wrap items-center gap-3">
        <CopyIdentifier key={wallet.id} id={wallet.id} language={language} />
        {store && (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => select()}
          >
            <SharedIcon variant="phosphor" name="arrow-left" size={20} />
            {en ? "All accounts" : "Все счета"}
          </button>
        )}
      </div>
    ) : editing ? null : store ? (
      <CreateRevenueAccount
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
    <p role="alert" className={styles.panel + " text-sm text-destructive"}>
      {en
        ? "Access to the store account is closed."
        : "Доступ к счёту магазина закрыт."}
    </p>
  );
  const records = exchange
    ? wallet?.history.filter((item) => item.icon === "currency-circle-dollar")
    : wallet?.history;
  const history = records?.length ? (
    <ul className="divide-y divide-border">
      {records.map((item) => (
        <li
          key={item.id}
          data-module="billing"
          data-model="transaction"
          data-id={item.id}
          data-variant={variant}
        >
          <button
            type="button"
            className={styles.row + " py-3"}
            onClick={(event) => open(item.id, event.currentTarget)}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
              <SharedIcon variant="phosphor" name={item.icon} size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block text-sm font-medium">{item.name}</strong>
              <span className="block text-xs text-muted-foreground">
                {item.detail}
              </span>
            </span>
            <span className="max-w-1/2 text-end text-sm font-semibold tabular-nums">
              {item.icon === "arrow-down" ? item.credit : item.debit}
              {item.icon === "currency-circle-dollar" && (
                <span className="block text-xs font-medium text-muted-foreground">
                  {item.credit}
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-muted-foreground">
      {exchange
        ? en
          ? "No exchanges yet."
          : "Обменов пока нет."
        : en
          ? "No transactions yet."
          : "Операций пока нет."}
    </p>
  );
  const currenciesList = wallet?.balances.map((balance) => {
    const item = currencies.find((c) => c.code === balance.code)!;
    const selected = active?.code === balance.code;
    return (
      <button
        type="button"
        className={styles.row + " aria-pressed:bg-muted"}
        key={balance.code}
        aria-pressed={selected}
        data-id={balance.code}
        data-model="currency"
        data-module="billing"
        data-variant={variant}
        onClick={() => {
          setCurrency(balance.code);
          setDetail(null);
          setMessage("");
        }}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-lg font-semibold">
          {item.symbol}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-sm font-semibold">
            {item.code}{" "}
            {selected && (
              <SharedIcon variant="phosphor" name="check" size={20} />
            )}
          </span>
          <span className="block text-xs text-muted-foreground">
            {item[language]}
          </span>
        </span>
        <span className="max-w-1/2 text-end text-sm font-medium tabular-nums">
          {amount(balance.available)}&nbsp;{balance.code}
        </span>
      </button>
    );
  });
  const balance = wallet && active && (
    <>
      {!store && (
        <h2 className="mb-5 text-sm font-semibold">
          {bank ?? (en ? "No servicing bank" : "Без обслуживающего банка")}
        </h2>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          {!store && (
            <p className="text-sm text-muted-foreground">
              {en ? "Available" : "Доступно"}
            </p>
          )}
          <p className="my-2 break-words text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
            {amount(active.available)} {active.code}
          </p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {en ? "Balance" : "На счёте"}{" "}
            {amount(active.available + active.reserved)} {active.code} ·{" "}
            {en ? "Held" : "В резерве"} {amount(active.reserved)} {active.code}
          </p>
        </div>
        {bank ? (
          <div className="flex flex-wrap items-center gap-2">
            {!store && (
              <a
                href={depositHref}
                target={linkTarget}
                className={styles.primary}
              >
                <ArrowDownToLine aria-hidden className="size-5" />
                {en ? "Top up" : "Пополнить"}
              </a>
            )}
            <button
              type="button"
              className={store ? styles.primary : styles.secondary}
              onClick={(event) => open("transfer", event.currentTarget)}
            >
              {en ? "Transfer" : "Перевести"}
            </button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {en
              ? "Choose a bank in account settings to top up this account."
              : "Чтобы пополнить счёт, выберите банк в настройках счёта."}
          </p>
        )}
      </div>
      {!store && bank && !canExchange && (
        <p className="mt-4 text-sm text-muted-foreground">
          {bidOnly && active.code === "RUB"
            ? en
              ? "The bank is not selling USD right now."
              : "Банк временно не продаёт USD."
            : en
              ? "This account has no currency pair available for exchange."
              : "Для этой валюты счёта нет доступной пары для обмена."}
        </p>
      )}
    </>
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
            className="text-xl font-semibold tracking-tight"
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
          <>
            <div className="mt-4">
              <CopyIdentifier
                id={receipt.id}
                key={receipt.id}
                language={language}
                transaction
              />
            </div>
            <dl className="mt-4 divide-y divide-border text-sm">
              {[
                [en ? "Bank" : "Исполнитель", receipt.bank],
                [en ? "Debited" : "Списано", receipt.debit],
                [en ? "Credited" : "Поступило", receipt.credit],
                [en ? "Fee" : "Комиссия", receipt.fee],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-end font-semibold tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <AccountOperationPreview
            key={active.code + detail}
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
    <section className={styles.panel} aria-label={historyTitle}>
      <h2
        className="mb-3 text-xl font-semibold tracking-tight"
        tabIndex={-1}
        ref={transactions || (exchange && !canExchange) ? heading : undefined}
      >
        {historyTitle}
      </h2>
      {history}
    </section>
  );
  const content =
    notice ||
    (!wallet ? (
      editing ? (
        <AccountSettings
          language={language}
          onClose={() => select()}
          onSave={save}
        />
      ) : (
        <WalletList
          wallets={wallets}
          language={language}
          onSelect={(next) => {
            previousRow.current = next.id;
            select(next);
          }}
        />
      )
    ) : (
      <div
        data-module="billing"
        data-model="wallet"
        data-id={wallet.id}
        data-variant={variant}
        className="grid min-w-0 gap-6"
      >
        <nav
          className="flex flex-wrap gap-x-3 border-b border-border sm:gap-x-5"
          aria-label={en ? "Account sections" : "Разделы счёта"}
        >
          {tabs.map((tab) => (
            <button
              type="button"
              key={tab.key ?? "balance"}
              aria-current={
                (receipt || detail === "transaction"
                  ? "transactions"
                  : detail) === tab.key
                  ? "page"
                  : undefined
              }
              className="min-h-11 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 border-b-2 border-transparent py-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
              onClick={(event) => open(tab.key, event.currentTarget)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        {editing ? (
          <>
            <AccountSettings
              language={language}
              wallet={wallet}
              onClose={() => open(null)}
              onSave={(next) => {
                update(next);
                setMessage(en ? "Saved." : "Сохранено.");
              }}
            />
            {store && (
              <AccountAssignments
                wallet={wallet}
                update={update}
                language={language}
              />
            )}
          </>
        ) : transactions ? (
          <>
            {!store && (
              <section className={styles.panel}>
                <h2 className="mb-3 text-xl font-semibold">
                  {en ? "Scheduled transfers" : "Плановые переводы"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {en
                    ? "Scheduling requires an account with an available transfer rate."
                    : "Для планирования нужен счёт с доступным тарифом на перевод."}
                </p>
              </section>
            )}
            {historyPanel}
          </>
        ) : exchange && !canExchange ? (
          historyPanel
        ) : detail === "transaction" || (detail === "transfer" && !bank) ? (
          <p className={styles.panel}>
            {detail === "transaction"
              ? en
                ? "Transaction unavailable."
                : "Транзакция недоступна."
              : en
                ? "This operation is unavailable for this account."
                : "Операция недоступна для этого счёта."}
          </p>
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
            <section
              className={styles.panel}
              aria-label={en ? "Account balance" : "Остаток счёта"}
            >
              {balance}
              {wallet.balances.length > 1 && (
                <div className="mt-5 grid gap-2 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3">
                  {currenciesList}
                </div>
              )}
            </section>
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
      ref={root}
    >
      {store ? (
        <section className="mx-auto grid w-full min-w-0 max-w-7xl gap-6 px-4 py-8 text-foreground [overflow-wrap:anywhere] sm:px-6 lg:px-8">
          <StoreHeader
            language={language}
            title={storeTitle(storeId, en)}
            storeId={storeId}
            role={role}
            section="wallets"
          />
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
          backLink={backLink}
          title={title}
          language={language}
          action={action}
        >
          {content}
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
