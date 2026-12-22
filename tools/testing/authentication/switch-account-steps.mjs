import { button, link, login, visit } from "./session-ui.mjs";

const profile = (page) => page.getByRole("region", { name: "Профиль" });
const profileName = (page) => profile(page).getByLabel("Имя", { exact: true });
const purchaseHistory = (page) => page.getByRole("region", { name: "Покупки" });
const orderLinks = (page) => page.getByRole("link", { name: /^Заказ №/ });
const money = /^\d[\d\s.,]*\s+(?:\p{Sc}|[A-Z]{3})$/u;

async function readAmount(row) {
  const text = await row.getByText(money).filter({ visible: true }).innerText();
  const parts = text.trim().split(/\s+/u);
  const currency = parts.pop();
  return {
    amount: Number(parts.join("").replace(",", ".")),
    currency: currency === "₽" ? "RUB" : currency,
  };
}

export async function saveSwitchAccountName(page, name) {
  await profileName(page).fill(name);
  await button(profile(page), "Сохранить профиль").click();
  await page.getByText("Профиль сохранён", { exact: true }).waitFor();
}

export async function readSwitchAccountName(page) {
  return profileName(page).inputValue();
}

export async function openSwitchAccountPurchases(page) {
  await button(
    page.getByRole("navigation", { name: "Настройки" }),
    "Покупки",
  ).click();
  await purchaseHistory(page).waitFor();
}

export async function observeSwitchAccountOrders(page, kind) {
  const flag = {
    purchases: "includePurchaseDetails",
    orders: "includeCustomerDetails",
  }[kind];
  const response = await page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === "GET" &&
      /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/orders$/.test(
        url.pathname,
      ) &&
      url.searchParams.get(flag) === "true"
    );
  });
  const url = new URL(response.url());
  const { data } = await response.json();
  return {
    status: response.status(),
    origin: url.origin,
    subjectId: url.pathname.split("/")[4],
    orders: data?.map(({ id, receipt }) => ({
      id,
      reference: String(receipt || id),
    })),
  };
}

export async function readSwitchAccountPurchases(page) {
  const history = purchaseHistory(page).getByRole("list", {
    name: "История заказов",
  });
  const empty = purchaseHistory(page)
    .getByRole("status")
    .filter({ hasText: "Покупок пока нет." });
  await history.or(empty).waitFor();
  const purchases = [];
  for (const row of await history.locator(":scope > li").all()) {
    purchases.push({
      title: await row.getByRole("link").first().innerText(),
      reference: (await row.getByRole("paragraph").nth(1).innerText()).split(
        " · ",
      )[0],
      total: await readAmount(row),
    });
  }
  return purchases;
}

export async function readSwitchAccountOrders(page) {
  const cards = page.getByRole("article").filter({ has: orderLinks(page) });
  const empty = page
    .getByRole("status")
    .filter({ hasText: "Заказов пока нет." });
  await cards.first().or(empty).waitFor();
  const orders = [];
  for (const card of await cards.all()) {
    const lines = [];
    for (const line of await card.getByRole("article").all()) {
      lines.push({
        title: await line.getByRole("heading").innerText(),
        quantity: Number(
          (await line.getByText(/^\d+ шт\.$/).innerText()).split(" ")[0],
        ),
        total: await readAmount(line),
      });
    }
    orders.push({ path: await orderLinks(card).getAttribute("href"), lines });
  }
  return {
    orders,
    empty: await empty.isVisible(),
    signIn: await link(page, "Войти в аккаунт").isVisible(),
  };
}

export async function reopenSwitchAccountOrders(page, path) {
  await visit(page, path);
}

export async function signInForSwitchAccount(page, account) {
  await link(page, "Войти в аккаунт").click();
  await login(page, account);
}
