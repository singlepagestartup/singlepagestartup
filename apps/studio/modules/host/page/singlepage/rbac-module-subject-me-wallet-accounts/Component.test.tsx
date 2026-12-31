import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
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
      : "/rbac/subjects/billing-module/wallets";
    for (const view of Object.keys(screens) as (keyof typeof screens)[]) {
      if (company && view === "exchange") continue;
      const html = renderToStaticMarkup(
        <Page variant={variant} company={company} view={view} />,
      );
      const path =
        root +
        (view === "list" ? "" : "/[billing.wallets.id]") +
        screens[view][0];
      expect(html).toContain('data-ds-route="' + path + '"');
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain(screens[view][1]);
      if (company) expect(html).not.toContain("Обменять");
      if (company && view === "settings") {
        expect(html).toContain("Назначения счёта");
        expect(html).toContain("Назначить для оплаты работ");
      }
      if (view !== "list") expect(html).toContain("Скопировать ID счёта");
    }
  }
});
