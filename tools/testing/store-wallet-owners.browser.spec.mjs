/**
 * BDD Scenario: a store changes owners while its account is open.
 * Given two signed-in owners and two accounts in one company
 * When they open the account list and switch between accounts and their sections
 * Then the company header remains visible and account navigation stays within the selected account.
 *
 * Given two open sessions on one account
 * When one owner changes its name
 * Then both see the saved name without reloading and the account ID stays the same.
 *
 * Given both owners looking at the same funded wallet
 * When an administrator removes one owner and later restores access
 * Then only that session loses the balance, and the same account becomes visible again.
 *
 * Given two owners and a growing catalog
 * When the orders count fails and the owner retries it, then opens the product list
 * Then the other counts remain visible and one page read serves one or ten products.
 * The second owner sees both catalog changes without reloading the dashboard.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { RBAC_JWT_SECRET } from "@sps/shared-utils";
import { signJwt } from "@sps/backend-utils";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { route as storeRoute } from "@sps/ecommerce/models/store/sdk/model";
import { route as productRoute } from "@sps/ecommerce/models/product/sdk/model";
import { api as rbacModuleSubjectsToEcommerceModuleStoresApi } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/server";
import {
  cleanAccount,
  cleanWallet,
  purgeFixtureRecord,
} from "./browser-cleanup";
import { makeAccount } from "./wallet-deposit-fixture";
import { launchBrowser, newContext } from "./browser-chromium.mjs";
import { startBrowserServers } from "./browser-servers";

async function setup() {
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const { billing, ecommerce } = subjects.modules;
  const members = subjects.module.subjectsToEcommerceModuleStores;
  const db = getDrizzle({});
  const bySlug = (slug) => ({
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: slug }] },
    },
  });
  return withConsistencyTransaction(db, async () => {
    async function actor(role) {
      const [grant] = await subjects.module.role.find(bySlug(role));
      const account = await makeAccount(
        subjects,
        randomUUID() + "@example.test",
        grant.id,
      );
      const token = await signJwt(
        { subjectId: account.id, type: "access", lifetimeInSeconds: 1200 },
        RBAC_JWT_SECRET,
      );
      return { ...account, token };
    }
    const first = await actor("user"),
      second = await actor("user"),
      admin = await actor("admin");
    const { id: storeId, slug: storeSlug } = await ecommerce.store.create({
      data: {
        slug: randomUUID(),
        adminTitle: "Wallet test",
        title: { ru: "Мастерская" },
      },
    });
    const [userRole] = await subjects.module.role.find(bySlug("user"));
    const [ownedAssignment] = await subjects.module.subjectsToRoles.find({
      params: {
        filters: {
          and: [
            { column: "subjectId", method: "eq", value: second.id },
            { column: "roleId", method: "eq", value: userRole.id },
          ],
        },
      },
    });
    await purgeFixtureRecord(
      subjects.module.subjectsToRoles,
      ownedAssignment.id,
    );
    await subjects.recordAccess.createPublicReadPermission(storeRoute, storeId);
    const owner = (subjectId) => ({
      subjectId,
      ecommerceModuleStoreId: storeId,
      variant: "owner",
    });
    const link = await members.create({ data: owner(first.id) });
    await members.create({ data: owner(second.id) });
    const [currency] = await billing.currency.find(bySlug("rub"));
    const { id } =
      await subjects.ecommerceModuleStoreIdBillingModuleRevenueAccountCreate.execute(
        first.id,
        { storeId, currencyId: currency.id },
      );
    const { walletId } = await ecommerce.storesToBillingModuleWallets.findById({
      id,
    });
    const [usd] = await billing.currency.find(bySlug("usd"));
    const usdAccount =
      await subjects.ecommerceModuleStoreIdBillingModuleRevenueAccountCreate.execute(
        first.id,
        { storeId, currencyId: usd.id },
      );
    const { walletId: usdId } =
      await ecommerce.storesToBillingModuleWallets.findById({
        id: usdAccount.id,
      });
    await billing.walletsToCurrencies.applyDelta(
      walletId,
      currency.id,
      "609.25",
    );
    const options = { headers: { Authorization: "Bearer " + admin.token } };
    const products = [];
    const offers = [];
    return {
      first,
      storeSlug,
      second,
      storeId,
      walletId,
      usdId,
      async growCatalog(size) {
        const ids = await withConsistencyTransaction(db, async () => {
          const created = [];
          for (let i = products.length; i < size; i++) {
            const product = await ecommerce.product.create({
              data: {
                slug: randomUUID(),
                title: { ru: "Товар " + (i + 1) },
                kind: "digital",
                type: "one_off",
              },
            });
            const offer = await ecommerce.storesToProducts.create({
              data: { storeId, productId: product.id, sku: randomUUID() },
            });
            created.push(product.id);
            offers.push(offer.id);
          }
          return created;
        });
        products.push(...ids);
        return products;
      },
      async reduceCatalog(size) {
        await withConsistencyTransaction(db, async () => {
          for (const id of offers.slice(size))
            await ecommerce.storesToProducts.delete({ id });
        });
        offers.length = size;
      },
      change: (amount) =>
        withConsistencyTransaction(db, async () =>
          billing.walletsToCurrencies.applyDelta(walletId, currency.id, amount),
        ),
      checkClean: async () => {
        const ids = [
          await ecommerce.store.findById({ id: storeId }),
          await billing.wallet.findById({ id: walletId }),
          await billing.wallet.findById({ id: usdId }),
          ...(await Promise.all(
            [first, second, admin].map((actor) =>
              subjects.findById({ id: actor.id }),
            ),
          )),
        ];

        expect(ids.filter(Boolean).length).toBe(0);
      },
      revoke: () =>
        rbacModuleSubjectsToEcommerceModuleStoresApi.delete({
          id: link.id,
          options,
        }),
      restore: () =>
        rbacModuleSubjectsToEcommerceModuleStoresApi.create({
          data: owner(first.id),
          options,
        }),
      cleanup: () =>
        withConsistencyTransaction(db, async () => {
          await cleanWallet(walletId);
          await cleanWallet(usdId);
          await subjects.protectedContent.removeRecordPermissions([
            storeRoute + "/" + storeId,
            ...products.map((id) => productRoute + "/" + id),
          ]);
          await purgeFixtureRecord(ecommerce.store, storeId);
          for (const id of products)
            await purgeFixtureRecord(ecommerce.product, id);
          for (const account of [first, second, admin])
            await cleanAccount(subjects, account);
        }),
    };
  });
}

test("revokes a balance in one open store session without interrupting the other", async () => {
  const servers = await startBrowserServers();
  let fixture, browser;
  const pages = [];
  try {
    fixture = await setup();
    browser = await launchBrowser();
    const url = `/ru/rbac/subjects/ecommerce-module/stores/${fixture.storeId}/billing-module/wallets/${fixture.walletId}`;
    const listUrl = url.slice(0, url.lastIndexOf("/"));
    async function company(page) {
      await page
        .getByRole("heading", { name: "Мастерская", level: 1, exact: true })
        .waitFor();
      const nav = page.getByRole("navigation", { name: "Разделы магазина" });
      const accounts = nav.getByRole("link", { name: "Счета", exact: true });
      await accounts.waitFor();
      expect(await accounts.getAttribute("href")).toBe(listUrl);
      expect(await accounts.getAttribute("aria-current")).toBe("page");
      return accounts;
    }
    const accountNav = (page) =>
      page.getByRole("navigation", { name: "Разделы счёта" });
    async function open(account, width) {
      const context = await newContext(browser, servers);
      await context.grantPermissions(["clipboard-write"], {
        origin: servers.host,
      });
      await context.addCookies([
        { name: "rbac.subject.jwt", value: account.token, url: servers.host },
      ]);
      const page = await context.newPage();
      pages.push(page);
      await page.setViewportSize({ width, height: 900 });
      page.setDefaultTimeout(45000);
      await page.goto(listUrl, {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      await company(page);
      const usd = page
        .getByRole("link", { name: "Счёт компании" })
        .filter({ hasText: fixture.usdId });
      const rub = page
        .getByRole("link", { name: "Счёт компании" })
        .filter({ hasText: fixture.walletId });
      await usd.waitFor();
      await rub.waitFor();
      expect(await accountNav(page).count()).toBe(0);
      expect(
        await page.getByRole("button", { name: /Отключить/ }).count(),
      ).toBe(0);
      expect(await usd.getAttribute("href")).toBe(
        listUrl + "/" + fixture.usdId,
      );
      expect(await rub.getAttribute("href")).toBe(url);
      if (process.env.SPS_BROWSER_OUTPUT)
        await page.screenshot({
          path: process.env.SPS_BROWSER_OUTPUT + "/accounts-" + width + ".png",
        });
      await usd.click();
      await page.waitForURL(listUrl + "/" + fixture.usdId);
      await page.getByRole("heading", { name: "Счёт компании" }).waitFor();
      await page.getByText(fixture.usdId, { exact: true }).waitFor();
      const back = await company(page);
      expect(
        await accountNav(page)
          .getByRole("link", { name: "Транзакции" })
          .getAttribute("href"),
      ).toBe(listUrl + "/" + fixture.usdId + "/transactions");
      await back.click();
      await page.waitForURL(listUrl);
      await rub.click();
      await page.waitForURL(url);
      await company(page);
      await page.getByRole("heading", { name: "Счёт компании" }).waitFor();
      await page.getByText(fixture.walletId, { exact: true }).waitFor();
      const code = page.getByText(fixture.walletId, { exact: true });
      expect(
        await code.evaluate(
          (node) =>
            node.clientHeight <=
            parseFloat(getComputedStyle(node).lineHeight) + 1,
        ),
      ).toBe(true);
      const balance = page.getByText(/^На счёте 609[,.]25 RUB · В резерве/);
      await balance.waitFor();
      expect(
        await page.getByRole("heading", { name: "Последние операции" }).count(),
      ).toBe(0);
      await page.getByRole("button", { name: "Скопировать ID счёта" }).click();
      await page
        .getByText("ID счёта скопирован", { exact: true })
        .waitFor({ state: "attached" });
      expect(await page.locator('a[href="' + url + '/settings"]').count()).toBe(
        1,
      );
      expect(
        await page.locator('a[href="' + url + '/transactions"]').count(),
      ).toBe(1);
      if (process.env.SPS_BROWSER_OUTPUT)
        await page.screenshot({
          animations: "disabled",
          path: process.env.SPS_BROWSER_OUTPUT + "/balance-" + width + ".png",
        });
      return { page, balance };
    }
    const a = await open(fixture.first, 390);
    const b = await open(fixture.second, 1440);
    for (const { page } of [a, b]) {
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await page.getByRole("link", { name: "Транзакции", exact: true }).click();
      await page.waitForURL(url + "/transactions");
      await company(page);
      await page
        .getByRole("heading", { name: "Транзакции", exact: true })
        .waitFor();
      expect(
        await accountNav(page).getByRole("link", { name: "Обмен" }).count(),
      ).toBe(0);
      await page.getByText("Операций пока нет.").waitFor();
      await company(page);
      expect(await page.locator('a[href="' + url + '/settings"]').count()).toBe(
        1,
      );
      expect(await page.locator('a[href="' + listUrl + '"]').count()).toBe(1);
      await accountNav(page)
        .getByRole("link", { name: "Настройки счёта", exact: true })
        .click();
      await page.waitForURL(url + "/settings");
      await company(page);
      const name = page.getByRole("textbox", { name: "Название счёта" });
      await name.waitFor();
      if (page === b.page) {
        await name.fill("Основной счёт мастерской");
        await page.getByRole("button", { name: "Сохранить название" }).click();
        for (const owner of [a, b])
          await owner.page
            .getByRole("heading", { name: "Основной счёт мастерской" })
            .waitFor();
        await page.getByText(fixture.walletId, { exact: true }).waitFor();
      }
      if (process.env.SPS_BROWSER_OUTPUT)
        await page.screenshot({
          path:
            process.env.SPS_BROWSER_OUTPUT +
            "/settings-" +
            page.viewportSize().width +
            ".png",
        });

      await accountNav(page)
        .getByRole("link", { name: "Баланс", exact: true })
        .click();
      await page.waitForURL(url);
    }
    await fixture.change("3");
    for (const session of [a, b]) {
      session.balance = session.page.getByText(
        /^На счёте 612[,.]25 RUB · В резерве/,
      );
      await session.balance.waitFor();
    }
    const accessFailures = [];
    b.page.on("response", (response) => {
      const path = new URL(response.url()).pathname;
      if (
        path.includes(
          "/stores/" + fixture.storeId + "/billing-module/wallets",
        ) &&
        [401, 403].includes(response.status())
      )
        accessFailures.push(path);
    });
    await fixture.revoke();
    await a.page
      .getByRole("alert")
      .filter({ hasText: "Доступ к счетам магазина запрещён." })
      .waitFor();
    expect(await a.balance.count()).toBe(0);
    await b.balance.waitFor();
    expect(accessFailures).toEqual([]);
    await a.page.reload({ waitUntil: "domcontentloaded" });
    await a.page
      .getByRole("alert")
      .filter({ hasText: "Доступ к счетам магазина запрещён." })
      .waitFor();
    expect(await a.balance.count()).toBe(0);
    await fixture.restore();
    await a.balance.waitFor();
    await b.balance.waitFor();
    expect(accessFailures).toEqual([]);
    const shop = "/ru/ecommerce/stores/" + fixture.storeSlug;
    const base =
      "/api/rbac/subjects/" +
      fixture.first.id +
      "/ecommerce-module/stores/" +
      fixture.storeId;
    const page = a.page;
    await page
      .getByRole("navigation", { name: "Разделы магазина" })
      .getByRole("link", { name: "Настройки", exact: true })
      .click();
    await page.waitForURL(shop + "/settings");
    const settings = page.getByRole("tablist", { name: "Настройки компании" });
    await settings.getByRole("tab", { name: "Оплата работ" }).click();
    await page
      .getByRole("heading", { name: "Подключить существующий счёт" })
      .waitFor();
    await settings.getByRole("tab", { name: "Банковские услуги" }).click();
    await page
      .getByRole("heading", { name: "Предложения и тарифы банка" })
      .waitFor();
    expect(await accountNav(page).count()).toBe(0);
    const cards = page.getByRole("region", { name: "Показатели магазина" });
    const orders = (u) =>
      u.origin === servers.api && u.pathname === base + "/order-count";
    let failure = 403;
    let siblingRequests = 0;
    page.on("request", (r) => {
      const path = new URL(r.url()).pathname;
      if (
        r.method() === "GET" &&
        [base + "/product-count", base + "/crm-module/task-count"].includes(
          path,
        )
      )
        siblingRequests++;
    });
    await page.route(orders, async (route) => {
      if (!failure || route.request().method() !== "GET")
        return route.continue();
      await route.fulfill({
        status: failure,
        headers: {
          "Access-Control-Allow-Origin": servers.host,
          "Access-Control-Allow-Credentials": "true",
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
        },
        body: JSON.stringify({ error: "Orders unavailable", status: failure }),
      });
    });
    await page.goto(shop, { waitUntil: "domcontentloaded", timeout: 120000 });
    await cards.getByText(/У вас нет доступа к этому показателю/).waitFor();
    await cards.getByText("0", { exact: true }).nth(1).waitFor();
    expect(await cards.getByRole("link").count()).toBe(3);
    failure = 500;
    await page.reload({ waitUntil: "domcontentloaded" });
    await cards.getByText("0", { exact: true }).nth(1).waitFor();
    const retry = cards.getByRole("button", { name: "Повторить" });
    await retry.waitFor();
    const before = siblingRequests;
    failure = 0;
    await retry.click();
    await cards.getByText("0", { exact: true }).nth(2).waitFor();
    expect(siblingRequests).toBe(before);
    const reads = [];
    const attempts = [];
    page.on("request", (request) => {
      const { origin, pathname } = new URL(request.url());
      if (
        origin === servers.api &&
        request.method() === "GET" &&
        [base + "/products", productRoute].some(
          (path) => pathname === path || pathname.startsWith(path + "/"),
        )
      ) {
        attempts.push(request);
      }
    });
    page.on("response", (response) => {
      if (attempts.includes(response.request())) {
        reads.push([new URL(response.url()).pathname, response.status()]);
      }
    });
    // Keep the real API and journal. Hold only the second owner's next
    // connection so a committed deletion falls into the replay window.
    let socket;
    let paused = false;
    const resume = Promise.withResolvers();
    await b.page.routeWebSocket("**/ws/revalidation", async (connection) => {
      if (paused) await resume.promise;
      connection.connectToServer();
      socket = connection;
    });
    await b.page.goto(shop, { waitUntil: "domcontentloaded", timeout: 120000 });
    const counters = b.page.getByRole("region", {
      name: "Показатели магазина",
    });
    await counters.getByText("0", { exact: true }).nth(2).waitFor();
    for (const size of [1, 10]) {
      await page.goto("about:blank");
      const start = Date.now();
      const ids = await fixture.growCatalog(size);
      await counters.getByText(String(size), { exact: true }).waitFor();
      expect(await counters.getByText("0", { exact: true }).count()).toBe(2);
      if (process.env.SPS_BROWSER_OUTPUT)
        console.log("Catalog live", size, Date.now() - start, "ms");
      reads.length = 0;
      attempts.length = 0;
      await page.goto(shop + "/products", {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      await Promise.all(
        ids.map((id) =>
          page
            .locator(`[data-model="product"][data-id="${id}"]`)
            .first()
            .waitFor(),
        ),
      );
      if (process.env.SPS_BROWSER_OUTPUT)
        console.log(
          "Catalog",
          size,
          "attempts",
          attempts.length,
          "responses",
          reads.map(([, status]) => status),
        );
      expect(reads).toEqual([[base + "/products", 200]]);
    }
    const items = page.locator('[data-model="product"][data-id]');
    const interrupted = socket;
    expect(interrupted).toBeDefined();
    paused = true;
    await interrupted.close({ code: 1001 });
    try {
      await fixture.reduceCatalog(1);
      await items.nth(1).waitFor({ state: "detached" });
      expect(await items.count()).toBe(1);
      expect(await counters.getByText("10", { exact: true }).isVisible()).toBe(
        true,
      );
    } finally {
      paused = false;
      resume.resolve();
    }
    const restored = Date.now();
    await counters.getByText("1", { exact: true }).waitFor();
    expect(socket).not.toBe(interrupted);
    if (process.env.SPS_BROWSER_OUTPUT)
      console.log("Catalog after reconnect", Date.now() - restored, "ms");
    await fixture.reduceCatalog(0);
    await counters.getByText("0", { exact: true }).nth(2).waitFor();
    await items.first().waitFor({ state: "detached" });
    await b.page.reload({ waitUntil: "domcontentloaded" });
    await counters.getByText("0", { exact: true }).nth(2).waitFor();
    expect(await items.count()).toBe(0);
  } catch (error) {
    if (process.env.SPS_BROWSER_OUTPUT)
      for (const page of pages)
        await Bun.write(
          process.env.SPS_BROWSER_OUTPUT +
            "/owner-" +
            page.viewportSize().width +
            ".txt",
          await page.locator("body").ariaSnapshot(),
        );
    throw error;
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await fixture?.cleanup();
        await fixture?.checkClean();
      } finally {
        await servers.stop();
      }
    }
  }
}, 360000);
