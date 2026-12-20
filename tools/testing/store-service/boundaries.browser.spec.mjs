/**
 * BDD Suite: покупатель платит за проверенный ответ только один раз.
 * Given: опубликована услуга «Модули SPS» за 5 ₽, магазин оплачивает работу сотрудника.
 * When: покупатель заказывает ответ, проверяет условия оплаты и открывает оригинал.
 * Then: отказы видны покупателю, деньги и файл доступны только законному получателю.
 */
import { test, expect, beforeAll, afterAll } from "bun:test";
import { randomUUID } from "node:crypto";
import { launchBrowser, newContext } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import { credentials, visit } from "../authentication/session.mjs";
import { frameworkEmployeeScenario } from "../store-employee/scenario.mjs";
import { startRepositoryBrowser } from "./repository-browser.mjs";
import { steps } from "./steps.mjs";

const employee = frameworkEmployeeScenario.employee.name;

async function customer(browser, servers) {
  const context = await newContext(browser, servers);
  context.setDefaultTimeout(90000);
  const page = await context.newPage();
  if (process.env.SPS_STORE_SERVICE_ARTIFACTS)
    await page.setViewportSize({ width: 1320, height: 1320 });
  const account = credentials();
  const subject = await steps.session(page, false);
  await steps.register(page, servers, account);
  expect(await steps.session(page, true)).toBe(subject);
  return { context, page, subject, email: account.email };
}

async function order(customer, target, cents) {
  const { page, email } = customer;
  const { product, record, store } = target;
  const wallet = await steps.fundPersonalWallet(page, {
    title: "Заказ " + randomUUID().slice(0, 8),
    bank: store.bank,
    email,
    cents,
  });
  expect(wallet.after).toBe(cents);
  await steps.openPublishedProduct(page, record, product);
  await steps.addServiceToCart(page, product, store.storeTitle);
  return wallet;
}

async function publishedOffer() {
  const path = process.env.SPS_STORE_SERVICE_TARGET;
  if (!path)
    throw new Error(
      "Set SPS_STORE_SERVICE_TARGET to the published service's target.json",
    );
  const target = await Bun.file(path).json();
  expect(target.product.price).toBe(5);
  for (const slug of [target.product.slug, target.record.slug]) {
    expect(slug).toMatch(/^[a-z0-9-]+$/);
  }
  expect(target.product.title).toBeTruthy();
  expect(target.store.storeTitle).toBeTruthy();
  expect(target.store.bank).toBeTruthy();
  return target;
}

if (process.env.SPS_LIVE_STORE_EDGES === "1") {
  let browser, servers, mcp, target;
  const unavailableFor = new Set();

  beforeAll(async () => {
    target = await publishedOffer();
    browser = await launchBrowser();
    mcp = await startRepositoryBrowser(browser, { unavailableFor });
    servers = await startBrowserServers({ mcpUrl: mcp.url });
  }, 300000);

  afterAll(async () => {
    try {
      await servers?.stop();
    } finally {
      try {
        await mcp?.stop();
      } finally {
        await browser?.close();
      }
    }
  }, 90000);

  /**
   * BDD Scenario: отказ GitHub и повторный вопрос в той же переписке.
   * Given: у покупателя есть 10 ₽, GitHub отвечает 503 для его запроса.
   * When: покупатель просит сотрудника проверить состав модулей.
   * Then: сотрудник объясняет отказ без списка, файла и счёта. После восстановления покупатель получает проверенный ответ.
   */
  test("store.github-unavailable · Сотрудник сообщает о сбое GitHub, покупатель ничего не платит", async () => {
    const buyer = await customer(browser, servers);
    try {
      unavailableFor.add(buyer.subject);
      const wallet = await order(buyer, target, 1000);
      const page = buyer.page;
      const failure = await steps.askWhileOffline(page, employee);
      const attempts = mcp.attempts.filter((r) => r.subject === buyer.subject);
      expect(attempts.length).toBeGreaterThan(0);
      expect(attempts.every((r) => r.status === 503)).toBe(true);
      expect(failure.reply).toMatch(
        /не удалось|не смог|не могу|недоступ|ошибк|не получ|нет доступа|не откры|сбой|не отвеч|503/iu,
      );
      expect(mcp.reads.some((event) => event.subject === buyer.subject)).toBe(
        false,
      );
      expect(failure.invoice).toBe(false);
      expect(failure.file).toBe(false);
      expect(failure.payment).toBe(false);
      unavailableFor.delete(buyer.subject);
      const recovered = await steps.retryLookup(page, employee);
      const read = mcp.reads.find((event) => event.subject === buyer.subject);
      expect(read).toBeDefined();
      expect(recovered.match(/\d+/g)).toContain(String(read.modules.length));
      expect(recovered).toContain(read.source);
      expect(failure.reply).not.toMatch(
        /\d+\s*(?:модул|каталог)|(?:модул[а-яё]*|каталог[а-яё]*)\s*[:—-]?\s*\d+/iu,
      );
      const words = new Set(
        failure.reply.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g),
      );
      expect(read.modules.filter((name) => words.has(name))).toEqual([]);
      expect(await steps.readPersonalWalletBalance(page, wallet)).toBe(1000);
      console.info("GitHub 503, повторное чтение и остаток 10 ₽ проверены");
    } finally {
      unavailableFor.delete(buyer.subject);
      await buyer.context.close();
    }
  }, 720000);

  /**
   * BDD Scenario: замена черновика PDF по прежней цене.
   * Given: у покупателя 10 ₽, он открыл условия оплаты первого PDF за 5 ₽.
   * When: во второй вкладке он получает исправленный PDF до того, как сервер примет подтверждение из первой.
   * Then: прежнее подтверждение отклонено. После нового подтверждения списано 5 ₽ и выдан только исправленный оригинал.
   */
  test("store.same-price-revision · Покупатель заново подтверждает оплату исправленного PDF за 5 ₽", async () => {
    const buyer = await customer(browser, servers);
    const { context, page } = buyer;
    try {
      const wallet = await order(buyer, target, 1000);
      const price = target.product.price;
      await steps.askForModules(page);
      const invoice = await steps.requestDraft(page, price);
      const otherTab = await context.newPage();
      await visit(otherTab, page.url());
      const [original] = await Promise.all([
        steps.paymentTerms(page),
        steps.preparePayment(page, { wallet, price }),
      ]);
      const marker = "SPS-" + randomUUID().slice(0, 8);
      const stale = await steps.confirmAfter(page, () =>
        steps.requestRevision(otherTab, invoice, marker),
      );
      expect(stale.result).toContain(marker);
      expect(stale.result).toContain("ПРЕДПРОСМОТР");
      expect(stale.orderId).toBe(original.orderId);
      expect(stale.paymentIntentId).toBe(original.paymentIntentId);
      expect(stale.status).toBe(409);
      expect(Date.parse(original.expiresAt)).toBeGreaterThan(Date.now());
      expect(await steps.readPersonalWalletBalance(otherTab, wallet)).toBe(
        1000,
      );
      expect(await steps.inspectReplacement(page, invoice)).toEqual({
        previousCanPay: false,
        canConfirm: false,
        canReview: true,
        payments: 0,
        originals: 0,
        files: 2,
      });
      const [revised] = await Promise.all([
        steps.paymentTerms(page),
        steps.payForResult(page, { wallet, price }),
      ]);
      expect(revised.orderId).toBe(original.orderId);
      expect(revised.paymentIntentId).not.toBe(original.paymentIntentId);
      expect(await steps.paidOrder(page, "revised-paid")).toEqual({
        payments: 1,
        receipts: 1,
        originals: 1,
        canPay: false,
      });
      expect(await steps.readPersonalWalletBalance(otherTab, wallet)).toBe(500);
      expect(await steps.readOrderDebits(otherTab)).toEqual([-500]);
      const answer = await steps.readAnswer(page, "revised-modules.pdf");
      expect(answer).toContain(marker);
      expect(answer).not.toContain("ПРЕДПРОСМОТР");
      const read = mcp.reads.findLast(
        (event) => event.subject === buyer.subject,
      );
      expect(read).toBeDefined();
      const names = new Set(answer.match(/[a-z0-9]+(?:-[a-z0-9]+)*/gi));
      expect(read.modules.filter((name) => !names.has(name))).toEqual([]);
      expect(answer.replace(/\s/g, "")).toContain(read.source);
    } finally {
      await context.close();
    }
  }, 1200000);

  /**
   * BDD Scenario: не хватает копейки, пополнение и повторная оплата в двух вкладках.
   * Given: у покупателя 4,99 ₽ и счёт на 5 ₽, у другого пользователя свой аккаунт.
   * When: покупатель пополняет тот же счёт до 10 ₽ и подтверждает оплату из двух вкладок.
   * Then: до пополнения оригинала нет. После него одно списание и один оригинал, доступный только покупателю.
   */
  test("store.payment · Нехватка 1 копейки, повторное подтверждение и доступ к оригиналу", async () => {
    const buyer = await customer(browser, servers);
    const { context, page } = buyer;
    try {
      const wallet = await order(buyer, target, 499);
      const thread = page.url();
      const price = target.product.price;
      const summary = await steps.askForModules(page);
      const read = mcp.reads.find((event) => event.subject === buyer.subject);
      expect(read).toBeDefined();
      expect(summary.match(/\d+/g)).toContain(String(read.modules.length));
      const invoice = await steps.requestDraft(page, price);
      const payment = await steps.selectPayment(page, { wallet, price });
      expect(await steps.inspectShortfall(page, payment)).toEqual({
        disabled: true,
        canConfirm: false,
        delivered: false,
        paid: false,
      });
      const balance = await context.newPage();
      expect(await steps.readPersonalWalletBalance(balance, wallet)).toBe(499);
      console.info("4,99 ₽ сохранены, получить оригинал через оплату нельзя");
      await steps.submitDeposit(balance, wallet, buyer.email, 501);
      expect(await steps.readPersonalWalletBalance(balance, wallet)).toBe(1000);
      const otherTab = await context.newPage();
      for (const tab of [page, otherTab]) {
        await visit(tab, thread);
        await steps.preparePayment(tab, { wallet, price });
        await tab.getByText(invoice, { exact: true }).waitFor();
      }
      const result = await steps.confirmTwice(page, otherTab);
      expect(result.orders[0]).toBeTruthy();
      expect(result.orders[1]).toBe(result.orders[0]);
      expect(result.status[0]).toBe(200);
      expect([200, 409]).toContain(result.status[1]);
      await visit(page, thread);
      const paid = { payments: 1, receipts: 1, originals: 1, canPay: false };
      expect(await steps.paidOrder(page)).toEqual(paid);
      expect(await steps.readPersonalWalletBalance(balance, wallet)).toBe(500);
      console.info(
        "Два подтверждения одного заказа",
        result.status,
        "остаток 5 ₽",
      );
      expect(await steps.readOrderDebits(balance)).toEqual([-500]);
      await balance.close();
      await otherTab.close();
      const ownerResult = await steps.downloadResult(page, steps.readAnswer);
      const names = new Set(
        ownerResult.text.match(/[a-z0-9]+(?:-[a-z0-9]+)*/gi),
      );
      expect(read.modules.filter((name) => !names.has(name))).toEqual([]);
      expect(ownerResult.text.replace(/\s/g, "")).toContain(read.source);
      const other = await customer(browser, servers);
      try {
        expect(other.subject).not.toBe(buyer.subject);
        const denied = await steps.inspectPrivateResult(
          other.page,
          other.subject,
          {
            orderId: result.orders[0],
            ownerId: buyer.subject,
            artifactUrl: ownerResult.url,
            thread,
          },
        );
        expect(denied.orderVisible).toBe(false);
        expect(denied.chatVisible).toBe(false);
        expect(denied.files).toHaveLength(2);
        for (const file of denied.files) {
          expect([401, 403, 404]).toContain(file.status);
          expect(file.bytes).toBe(0);
          expect(file.filename).toBe(false);
        }
        expect(await steps.session(other.page, true)).toBe(other.subject);
        console.info(
          "Второй пользователь не видит заказ. Ссылки на файл",
          denied.files.map((f) => f.status),
        );
      } finally {
        await other.context.close();
      }
    } finally {
      await context.close();
    }
  }, 1200000);
}
