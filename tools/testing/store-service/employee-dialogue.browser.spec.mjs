/**
 * BDD Suite: один сотрудник ведёт личный диалог и платную переписку.
 * Given: владелец создаёт магазин, оплачивает работу и подключает ИИ-сотрудника.
 * When: он пишет до создания воронки, публикует бессрочную услугу и приглашает
 * того же сотрудника в новый чат. Другой посетитель оформляет заказ и возвращается после паузы.
 * Then: магазин оплачивает личные ответы. Клиент оплачивает только свои обращения,
 * остаётся в том же обсуждении и не видит личную переписку владельца.
 */
import { test, expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { launchBrowser } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import { credentials, visit } from "../authentication/session.mjs";
import { steps } from "./steps.mjs";
import {
  testAccounts,
  newPage,
  prepareStore,
  hireEmployee,
} from "./merchant.mjs";
import { startRepositoryBrowser } from "./repository-browser.mjs";

async function ask(page, prefix, code) {
  const input = `Напиши только одно слово без пробелов. Соедини «${prefix}» и «${code}».`;
  await steps.sendQuestion(page, input);
  const expected = prefix + code;
  const reply = await steps.readEmployeeReply(page, expected);
  expect(reply).toContain(expected);
  return expected;
}

if (process.env.LIVE_EMPLOYEE_DIALOGUE === "1") {
  test("employee.dialogue · владелец общается напрямую, заказчик платит за два обращения в одном обсуждении", async () => {
    const { admin, key } = testAccounts();
    const run = randomUUID().slice(0, 8);
    const browser = await launchBrowser();
    let servers, mcp;
    try {
      mcp = await startRepositoryBrowser(browser);
      servers = await startBrowserServers({ mcpUrl: mcp.url });
      const owner = await newPage(browser, servers);
      console.info("Создание магазина", run);
      await steps.adminSignIn(owner, admin);
      const store = await prepareStore(owner, {
        run,
        bank: "Демо-банк обложек",
        email: admin.email,
      });
      const name = "Копирайтер " + run;
      console.info("Подключаем сотрудника", name);
      const employee = await hireEmployee(owner, store, {
        run,
        key,
        employee: {
          name,
          description: "Отвечай кратко по-русски. Следуй заданному формату.",
        },
      });
      console.info("Личный диалог без воронки", employee.employeeUrl);
      const secret = await ask(owner, "ЛИЧНО", run);
      await owner.reload({ waitUntil: "domcontentloaded" });
      expect(await steps.readEmployeeReply(owner, secret)).toContain(secret);
      const paid = await steps.readStoreCashDeskBalance(owner, store.work);
      expect(paid).toBeLessThan(store.workBalance);
      expect(paid).toBeGreaterThan(0);
      console.info(
        "Магазин оплатил ответ, USD",
        (store.workBalance - paid) / 1e8,
      );
      await visit(owner, employee.employeeUrl);
      const workflow = await steps.createIndividualServiceFunnel(owner, {
        name: "Постоянный диалог " + run,
        employeeName: name,
        goal: "Вести переписку с клиентом столько, сколько ему нужно.",
        stages: [
          {
            name: "Диалог",
            instruction:
              "Дай короткий ответ в формате клиента. Не раскрывай чужую переписку.",
            ongoingChat: true,
          },
        ],
      });
      const product = await steps.createService(owner, {
        storeSlug: store.storeSlug,
        title: "Беседы с копирайтером " + run,
        price: 5,
      });
      await steps.setMeteredPrice(owner, product, 0.1);
      await steps.assignFunnel(owner, product, workflow);
      console.info("Заказ владельца через новую задачу");
      const task = await steps.orderServiceAsOwner(owner, store, product);
      expect(await steps.readVisibleMessages(owner)).not.toContain(secret);
      console.info("Задача создана", task);
      await steps.openEmployeeInNewChat(owner, name, "Личная переписка " + run);
      await ask(owner, "ВЛАДЕЛЕЦ", run);
      const personal = new URL(owner.url()).pathname;
      const afterSecond = await steps.readStoreCashDeskBalance(
        owner,
        store.work,
      );
      expect(afterSecond).toBeLessThan(paid);

      const buyer = await newPage(browser, servers);
      const account = credentials();
      const visitor = await steps.session(buyer, false);
      await steps.register(buyer, servers, account);
      expect(await steps.session(buyer, true)).toBe(visitor);
      const wallet = await steps.fundPersonalWallet(buyer, {
        title: "Клиент " + run,
        bank: store.bank,
        email: account.email,
        cents: 10000,
        currencies: ["RUB", "USD"],
      });
      const usd = await steps.exchangeRubleToUSD(buyer, wallet, 10000);
      expect(usd.usdAfter).toBe(1e8);
      console.info("Оформление клиентом", product.slug);
      await steps.openStoreProduct(buyer, product);
      await steps.orderOngoingChat(buyer, product, store.storeTitle);
      const order = new URL(buyer.url()).pathname;
      expect(order).not.toBe(personal);
      const statement = await buyer.context().newPage();
      try {
        expect(
          await steps.readPersonalWalletBalance(statement, wallet, "USD"),
        ).toBe(usd.usdAfter);
      } finally {
        await statement.close();
      }
      const first = await ask(buyer, "КЛИЕНТ", randomUUID().slice(0, 8));
      const balance = await steps.readPersonalWalletBalance(
        buyer,
        wallet,
        "USD",
      );
      expect(balance).toBeLessThan(usd.usdAfter);
      await visit(buyer, order);
      expect(await steps.readEmployeeReply(buyer, first)).toContain(first);
      await ask(buyer, "СНОВА", randomUUID().slice(0, 8));
      expect(new URL(buyer.url()).pathname).toBe(order);
      expect(await steps.readVisibleMessages(buyer)).not.toContain(secret);
      const remaining = await steps.readPersonalWalletBalance(
        buyer,
        wallet,
        "USD",
      );
      expect(remaining).toBeLessThan(balance);
      expect(remaining).toBeGreaterThan(0);
      console.info(
        "Списания клиента, USD",
        (usd.usdAfter - balance) / 1e8,
        (balance - remaining) / 1e8,
      );
      await visit(owner, personal);
      expect(
        await steps.readEmployeeReply(owner, "ВЛАДЕЛЕЦ" + run),
      ).not.toContain(first);
      expect(await steps.readVisibleMessages(owner)).not.toContain(first);
      await visit(buyer, personal);
      const main = buyer.getByRole("main");
      await main.getByText("Чат недоступен.", { exact: true }).waitFor();
      expect(await main.innerText()).not.toContain("ВЛАДЕЛЕЦ" + run);
      expect(
        await main
          .getByRole("textbox", { name: "Сообщение", exact: true })
          .count(),
      ).toBe(0);
    } finally {
      try {
        await servers?.stop();
      } finally {
        try {
          await mcp?.stop();
        } finally {
          await browser.close();
        }
      }
    }
  }, 1500000);
}
