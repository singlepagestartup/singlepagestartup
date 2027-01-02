/**
 * BDD Scenario: от регистрации до первого сообщения сотруднику.
 * Given: новый покупатель подтверждает почту и получает доступ владельца тестового магазина.
 * When: он выбирает товар, проверяет баланс, нанимает сотрудника и пишет в служебный чат.
 * Then: владелец сразу видит чат. Сотрудник без ключа указывает, где подключить провайдера.
 */
import { expect, test } from "bun:test";
import { browserVisitors } from "../authentication/visitors.mjs";
import { addItem } from "../authentication/orders.mjs";
import { createCrmStore } from "../store-crm-fixture";
import { steps } from "./steps.mjs";

const visitors = browserVisitors();

test("registration.wallet · Покупатель получает счёт и сразу пишет новому сотруднику", async () => {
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
    const card = { chat: true, key: false, payouts: false };
    expect(await steps.readEmployeePage(page)).toEqual(card);
    await steps.sendQuestion(page, "Что ты умеешь?");
    const reply = await steps.readEmployeeReply(page, "API-ключ агента");
    expect(reply).toContain("Откройте настройки сотрудника");
    expect(reply).not.toContain("счёт");
    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await steps.readEmployeePage(page)).toEqual(card);
    await steps.openEmployeeKeySettings(page);
    await steps.waitForEmployeeKeyForm(page);
  } finally {
    await fixture.cleanup();
  }
}, 300000);
