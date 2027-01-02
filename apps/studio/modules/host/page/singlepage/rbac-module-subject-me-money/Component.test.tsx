import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { banks, currencies, personalWallet } from "../../../../billing/wallet";
import { Component as Page } from "../..";
import { variant } from "./interface";

test("each personal and company account screen is directly accessible with the Host path and matching controls", () => {
  const screens = {
    list: ["", "Создать счёт"],
    balance: ["", "Перевести"],
    transactions: ["/transactions", "Борис К."],
    transaction: [
      "/transactions/[billing.transactions.id]",
      "Квитанция № 0418",
    ],
    settings: ["/settings", "Настройки счёта"],
    transfer: ["/transfer", "Получить котировку"],
    exchange: ["/exchange", "Котировка банка"],
  };
  for (const company of [false, true]) {
    const root = company
      ? "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets"
      : "/rbac/subjects/money";
    for (const view of Object.keys(screens) as (keyof typeof screens)[]) {
      if (company && view === "exchange") continue;
      const html = renderToStaticMarkup(
        company && view !== "exchange" ? (
          <Page
            variant="rbac-module-subject-me-crm-module-store-workspace"
            walletView={view}
          />
        ) : (
          <Page variant={variant} view={view} />
        ),
      );
      const path =
        root +
        (view === "list" ? "" : "/[billing.wallets.id]") +
        screens[view][0];
      expect(html).toContain('data-ds-route="' + path + '"');
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain(screens[view][1]);
      expect(html.includes('data-ds-block="host.layout.profile"')).toBe(
        !company,
      );
      if (company) expect(html).not.toContain("Обменять");
      if (company && view === "settings") {
        expect(html).toContain("Назначения счёта");
        expect(html).toContain("Назначить для оплаты работ");
      }
      if (view !== "list") expect(html).toContain("Скопировать ID счёта");
    }
  }
});

test("a new personal wallet exposes the Host sections without inventing banking access", () => {
  for (const [view, expected] of [
    ["list", "•••• 8ca3"],
    ["balance", "0 RUB"],
    ["transactions", "Операций пока нет."],
    ["transaction", "Транзакция недоступна."],
    ["transfer", "Для перевода подключите банк"],
    ["exchange", "Обменов пока нет."],
    ["settings", "Подключить банк"],
  ] as const) {
    const html = renderToStaticMarkup(
      <Page variant={variant} view={view} funded={false} />,
    );
    expect(html).toContain(expected);
    expect(html).not.toContain("Котировка банка");
    expect(html).not.toContain("Борис К.");
  }
});

test("Money opens the wallet directory and binds each detail to the requested wallet", () => {
  const list = renderToStaticMarkup(<Page variant={variant} language="en" />);
  expect(list).toContain("<table");
  expect(list).toContain("Savings");
  expect(list).not.toContain("Account sections");
  for (const view of [
    "balance",
    "transactions",
    "exchange",
    "settings",
    "transfer",
  ] as const) {
    const html = renderToStaticMarkup(
      <Page variant={variant} language="en" walletId="7819" view={view} />,
    );
    expect(html).toContain("All wallets");
    expect(html).toContain("Savings");
    expect(html).toContain("Address");
    expect(html).toContain("7819");
    expect(html).toContain("84,000.00 RUB");
    if (view === "transactions") expect(html).not.toContain("Boris K.");
    expect(html).not.toContain("Choose wallet");
  }
  const receipt = renderToStaticMarkup(
    <Page
      variant={variant}
      walletId="4821"
      view="transaction"
      transactionId="0417"
    />,
  );
  expect(receipt).toContain("Квитанция № 0417");
  const missing = renderToStaticMarkup(
    <Page
      variant={variant}
      walletId="7819"
      view="transaction"
      transactionId="0417"
    />,
  );
  expect(missing).toContain("Транзакция недоступна.");
  expect(missing).not.toContain("Квитанция № 0417");
});

test("a new personal wallet starts with all supported currencies and only auto-selects an unambiguous bank", () => {
  const account = personalWallet(true, [banks[1]]);
  expect(account.bank).toBe(banks[1].id);
  expect(account.balances).toEqual(
    currencies.map(({ code }) => ({ code, available: 0n, reserved: 0n })),
  );
  expect(personalWallet(false, []).bank).toBe("");
  expect(personalWallet(false, banks).bank).toBe("");
});
