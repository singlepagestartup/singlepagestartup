/**
 * BDD Scenario: профиль и история покупок при переключении аккаунтов (#240, 0856-02, 0848-01).
 * Given: два зарегистрированных покупателя с разными именами профиля и оплаченными заказами.
 * When: первый покупатель выходит из аккаунта, второй входит в той же вкладке.
 * Then: профиль, почта, покупки и строки заказов принадлежат текущему владельцу,
 *       в гостевой сессии список пуст. Повторное открытие страниц сохраняет эти результаты.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { addItem, pay } from "./orders.mjs";
import { register } from "./registration.mjs";
import { session } from "./session.mjs";
import { leaveAccount } from "./sign-out.mjs";
import { steps } from "./steps.mjs";

async function createBuyer(visitors, rub) {
  const account = visitors.account();
  const { page, id } = await visitors.arrive();
  await register(page, visitors.servers, account);
  assert.equal(await session(page, true), id);
  const selected = await addItem(page, rub);
  const order = await pay(page, id, account.email, selected);
  const name = "Покупатель " + randomUUID();
  await steps.openAccountSettings(page);
  await steps.saveSwitchAccountName(page, name);
  return { page, id, account, name, selected, order };
}

function checkOrderRead(read, api, owner, orders) {
  assert.equal(read.status, 200);
  assert.equal(read.origin, api);
  assert.equal(read.subjectId, owner);
  assert.deepEqual(
    read.orders.map(({ id }) => id),
    orders,
  );
}

async function checkAccount(page, buyer, paths, api) {
  assert.equal(await steps.readSwitchAccountName(page), buyer.name);
  assert.equal(
    (await steps.readAccountEmail(page)) === buyer.account.email,
    true,
    "Settings email belongs to another account",
  );

  const [purchaseRead] = await Promise.all([
    steps.observeSwitchAccountOrders(page, "purchases"),
    steps.openSwitchAccountPurchases(page),
  ]);
  checkOrderRead(purchaseRead, api, buyer.id, [buyer.order.order]);
  const total = { amount: Number(buyer.selected.rub), currency: "RUB" };
  // The RUB wallet deposit sells one unit per kopeck.
  const quantity = Math.round(total.amount * 100);
  assert.deepEqual(await steps.readSwitchAccountPurchases(page), [
    {
      title: buyer.selected.product,
      reference: purchaseRead.orders[0].reference,
      total,
    },
  ]);

  const [orderRead, opened] = await Promise.all([
    steps.observeSwitchAccountOrders(page, "orders"),
    steps.openAccountSettingsLink(page, "orders"),
  ]);
  assert.equal(opened.path, paths.orders);
  checkOrderRead(orderRead, api, buyer.id, [buyer.order.order]);
  const history = await steps.readSwitchAccountOrders(page);
  assert.deepEqual(history, {
    signIn: false,
    empty: false,
    orders: [
      {
        path: buyer.order.path,
        lines: [
          {
            title: buyer.selected.product,
            quantity,
            total,
          },
        ],
      },
    ],
  });
}

async function checkGuest(page, visitors, buyers, paths) {
  await steps.reopenAccountSettings(page, paths.settings);
  const { guestId } = await leaveAccount(page, visitors);
  assert.ok(buyers.every(({ id }) => id !== guestId));

  const [guestRead] = await Promise.all([
    steps.observeSwitchAccountOrders(page, "orders"),
    steps.reopenSwitchAccountOrders(page, paths.orders),
  ]);
  checkOrderRead(guestRead, visitors.servers.api, guestId, []);
  assert.deepEqual(await steps.readSwitchAccountOrders(page), {
    orders: [],
    empty: true,
    signIn: true,
  });
}

export async function switchAccount(visitors) {
  const second = await createBuyer(visitors, "163.42");
  await second.page.context().close();
  const first = await createBuyer(visitors, "219.37");
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.order.order, second.order.order);
  const { page } = first;
  const paths = steps.accountSettingsRoutes();
  const { api } = visitors.servers;

  await checkAccount(page, first, paths, api);
  await checkGuest(page, visitors, [first, second], paths);
  await steps.signInForSwitchAccount(page, second.account);
  await steps.openAccountSettings(page);
  await checkAccount(page, second, paths, api);
  await steps.reopenAccountSettings(page, paths.settings);
  await checkAccount(page, second, paths, api);
}
