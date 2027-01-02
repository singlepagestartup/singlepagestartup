/**
 * BDD Scenario: от регистрации до первого сообщения сотруднику.
 * Given: новый покупатель подтверждает почту и получает доступ владельца тестового магазина.
 * When: он выбирает товар, проверяет баланс, нанимает сотрудника и пишет в служебный чат.
 * Then: оба счёта уже готовы. Сотрудник без ключа просит подключить только провайдера.
 */
import { expect, test } from "bun:test";
import { browserVisitors } from "../authentication/visitors.mjs";
import { addItem } from "../authentication/orders.mjs";
import { createCrmStore } from "../store-crm-fixture";
import { steps } from "./steps.mjs";

const visitors = browserVisitors();

test("registration.wallet · Покупатель и новый сотрудник получают разные счета автоматически", async () => {
  const { page, id } = await visitors.arrive();
  await steps.register(page, visitors.servers, visitors.account());
  expect(await steps.session(page, true)).toBe(id);
  const selected = await addItem(page);
  const primary = await steps.readRegistrationWallet(page, selected.bank);
  expect(primary).toMatchObject({ rub: 0, usd: 0 });

  const fixture = await createCrmStore(visitors.servers.api);
  try {
    await fixture.prepareHiring();
    await fixture.restoreOwner(id);
    await steps.openHiringForm(page, fixture.store.slug);
    await steps.submitEmployee(page, "Копирайтер");
    const payout = await steps.readAutomaticPayout(page);
    expect(payout).toEqual({
      id: expect.any(String),
      actions: 0,
      selectors: 0,
    });
    expect(payout.id).not.toBe(primary.walletId);
    await steps.sendQuestion(page, "Что ты умеешь?");
    const reply = await steps.readEmployeeReply(page, "API-ключ агента");
    expect(reply).toContain("Подключите ключ провайдера");
    expect(reply).not.toContain("счёт");
    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await steps.readPayoutAccount(page)).toBe(payout.id);
  } finally {
    await fixture.cleanup();
  }
}, 300000);
