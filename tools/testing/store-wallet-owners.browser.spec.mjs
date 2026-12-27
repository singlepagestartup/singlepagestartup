/**
 * BDD Scenario: a store changes owners while its account is open.
 * Given two signed-in owners looking at the same funded wallet
 * When an administrator removes one owner and later restores access
 * Then only that session loses the balance, and the same account becomes visible again.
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
    const { id: storeId } = await ecommerce.store.create({
      data: { slug: randomUUID(), adminTitle: "Wallet test" },
    });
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
    await billing.walletsToCurrencies.applyDelta(
      walletId,
      currency.id,
      "609.25",
    );
    const options = { headers: { Authorization: "Bearer " + admin.token } };
    return {
      first,
      second,
      storeId,
      walletId,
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
          const { role } = subjects.module;
          const { permission, rolesToPermissions } = role.module;
          const [adminRole] = await role.find(bySlug("store-admin-" + storeId));
          const links = await rolesToPermissions.find({
            params: {
              filters: {
                and: [{ column: "roleId", method: "eq", value: adminRole.id }],
              },
            },
          });
          await purgeFixtureRecord(role, adminRole.id);
          for (const { permissionId } of links) {
            const grant = await permission.findById({ id: permissionId });
            if (grant?.path.includes("/stores/" + storeId + "/")) {
              await purgeFixtureRecord(permission, permissionId);
            }
          }
          await cleanWallet(walletId);
          await purgeFixtureRecord(ecommerce.store, storeId);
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
    const url = `/ru/rbac/subjects/wallets?storeId=${fixture.storeId}&walletId=${fixture.walletId}`;
    async function open(account, width) {
      const context = await newContext(browser, servers);
      await context.addCookies([
        { name: "rbac.subject.jwt", value: account.token, url: servers.host },
      ]);
      const page = await context.newPage();
      pages.push(page);
      await page.setViewportSize({ width, height: 900 });
      page.setDefaultTimeout(45000);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
      const balance = page.getByText(/^На счёте 609[,.]25 RUB · В резерве/);
      await balance.waitFor();
      return { page, balance };
    }
    const a = await open(fixture.first, 390);
    const b = await open(fixture.second, 1440);
    await fixture.revoke();
    await a.page
      .getByText("Доступ к счетам магазина запрещён.", { exact: true })
      .waitFor();
    expect(await a.balance.count()).toBe(0);
    expect(await b.balance.isVisible()).toBe(true);
    await a.page.reload({ waitUntil: "domcontentloaded" });
    await a.page
      .getByText("Доступ к счетам магазина запрещён.", { exact: true })
      .waitFor();
    expect(await a.balance.count()).toBe(0);
    await fixture.restore();
    await a.balance.waitFor();
    expect(await b.balance.isVisible()).toBe(true);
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
      } finally {
        await servers.stop();
      }
    }
  }
}, 360000);
