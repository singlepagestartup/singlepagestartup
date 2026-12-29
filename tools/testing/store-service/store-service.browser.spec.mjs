/**
 * BDD Suite: покупатель заказывает ответ о модулях SinglePageStartup.
 * Given: администратор публикует страницу товара, переводит деньги в магазин и подключает исполнителя без воронки.
 * When: он пишет сотруднику, проверяет ответ после перезагрузки и назначает его исполнителем услуги.
 * Then: расход на личный ответ покрывает магазин, переписка остаётся приватной.
 * When: другой посетитель регистрируется, пополняет кошелёк и задаёт вопрос в чате заказа.
 * Then: исполнитель читает GitHub через MCP, показывает черновик и выдаёт ответ после оплаты 5 ₽.
 */
import { test, expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { launchBrowser } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import { credentials } from "../authentication/session.mjs";
import { steps } from "./steps.mjs";
import { frameworkEmployeeScenario } from "../store-employee/scenario.mjs";
import {
  testAccounts,
  newPage,
  publishPage,
  prepareStore,
  hireEmployee,
  offerExpert,
} from "./merchant.mjs";
import { startRepositoryBrowser } from "./repository-browser.mjs";

function verifyNamesAndSource(answer, read) {
  const names = new Set(answer.match(/[a-z0-9]+(?:-[a-z0-9]+)*/gi));
  expect(read.modules.filter((name) => !names.has(name))).toEqual([]);
  expect(answer.replace(/\s/g, "")).toContain(read.source);
}

async function orderAnswer(
  page,
  servers,
  mcp,
  { run, record, store, product },
) {
  const account = credentials();
  const guest = await steps.session(page, false);
  await steps.register(page, servers, account);
  expect(await steps.session(page, true)).toBe(guest);
  const wallet = await steps.fundPersonalWallet(page, {
    title: "Покупатель " + run,
    bank: store.bank,
    email: account.email,
    cents: 1000,
  });
  expect(wallet.after).toBe(1000);
  await steps.openPublishedProduct(page, record, product);
  await steps.addServiceToCart(page, product, store.storeTitle);

  const start = mcp.reads.length;
  const summary = await steps.askForModules(page);
  expect(await steps.readVisibleMessages(page)).not.toContain("ОК" + run);
  const read = mcp.reads.slice(start).find((event) => event.subject === guest);
  expect(read).toBeDefined();
  expect(read.modules.length).toBeGreaterThan(0);
  expect(summary.match(/\d+/g)).toContain(String(read.modules.length));
  console.info(
    "Сотрудник прочитал GitHub через MCP. Число модулей",
    read.modules.length,
  );
  await steps.requestDraft(page, product.price);
  // A draft alone must never charge the customer.
  const balance = await page.context().newPage();
  try {
    expect(await steps.readPersonalWalletBalance(balance, wallet)).toBe(
      wallet.after,
    );
    console.info("Черновик доступен. Оплата со счёта покупателя");
    await steps.payForResult(page, { wallet, price: product.price });
    const answer = await steps.readAnswer(page);
    verifyNamesAndSource(answer, read);
    console.info(
      "Проверили скачанный PDF. Модулей из GitHub",
      read.modules.length,
    );
    expect(await steps.readPersonalWalletBalance(balance, wallet)).toBe(
      wallet.after - product.price * 100,
    );
    const followUpStart = mcp.reads.length;
    const details = await steps.askForDetails(
      page,
      frameworkEmployeeScenario.employee.name,
    );
    const latest = mcp.reads
      .slice(followUpStart)
      .findLast((event) => event.subject === guest);
    expect(latest).toBeDefined();
    verifyNamesAndSource(details, latest);
    console.info("Проверили перечень в чате после оплаты");
  } finally {
    await balance.close();
  }
}

if (process.env.SPS_LIVE_STORE_SERVICE === "1") {
  /**
   * BDD Scenario: платный ответ сотрудника на опубликованной странице.
   * Given: на странице есть услуга с оплатой за результат, а у покупателя 10 ₽.
   * When: покупатель получает черновик в чате и подтверждает оплату счёта на 5 ₽.
   * Then: ответ содержит названия из реального запроса к GitHub и ссылку на источник. У покупателя осталось 5 ₽, в кассе магазина стало 55 ₽.
   */
  test("store.service · Администратор публикует услугу, покупатель получает проверенный ответ за 5 ₽", async () => {
    const { admin, key } = testAccounts();
    const run = randomUUID().slice(0, 8);
    const browser = await launchBrowser();
    let servers, mcp;
    try {
      mcp = await startRepositoryBrowser(browser);
      servers = await startBrowserServers({ mcpUrl: mcp.url });
      const owner = await newPage(browser, servers);
      console.info("Публикация страницы", run);
      const record = await publishPage(owner, run, admin);
      console.info("Создание магазина и перевод на кассу");
      const store = await prepareStore(owner, {
        run,
        bank: "Демо-банк обложек",
        email: admin.email,
      });
      console.info("Прямое сообщение сотруднику без воронки", store.storeSlug);
      const employee = await hireEmployee(owner, store, {
        run,
        key,
        employee: frameworkEmployeeScenario.employee,
      });
      await steps.sendQuestion(
        owner,
        `Ответь одним словом без пробелов. Соедини «ОК» и «${run}».`,
      );
      const reply = "ОК" + run;
      expect(await steps.readEmployeeReply(owner, reply)).toContain(reply);
      await owner.reload({ waitUntil: "domcontentloaded" });
      expect(await steps.readEmployeeReply(owner, reply)).toContain(reply);
      const after = await steps.readStoreCashDeskBalance(owner, store.work);
      expect(after).toBeLessThan(store.workBalance);
      expect(after).toBeGreaterThan(0);
      console.info(
        "Прямой ответ оплачен магазином, расход USD",
        (store.workBalance - after) / 1e8,
      );
      console.info("Настройка воронки и товара");
      const product = await offerExpert(owner, store, {
        run,
        employee,
        price: 5,
      });
      // Share the public offer with repeat purchases without saving sessions,
      // provider settings, the administrator or any wallet identifiers.
      if (process.env.SPS_STORE_SERVICE_ARTIFACTS) {
        const { slug, title, price } = product;
        const { storeTitle, storeSlug, bank } = store;
        await Bun.write(
          join(process.env.SPS_STORE_SERVICE_ARTIFACTS, "target.json"),
          JSON.stringify(
            {
              record: { slug: record.slug },
              product: { slug, title, price },
              store: { storeTitle, storeSlug, bank },
            },
            null,
            2,
          ),
        );
      }
      await owner.goto("about:blank");
      console.info("Оформление заказа и получение ответа", product.slug);
      const buyer = await newPage(browser, servers);
      await orderAnswer(buyer, servers, mcp, { run, record, store, product });
      await buyer.context().close();
      expect(await steps.readStoreCashDeskBalance(owner, store.revenue)).toBe(
        store.openingBalance + product.price * 100,
      );
      console.info("Проверили поступление платежа в кассу магазина");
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
