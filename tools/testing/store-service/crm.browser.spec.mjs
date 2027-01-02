/**
 * BDD Suite: store CRM permissions.
 * Given two owners with independent hiring and payout grants
 * When they open the same employee and one loses access during a payout
 * Then only the current owner sees the details until access is restored.
 * Given a store employee whose bank servicing has ended
 * When the store detaches the employee during account creation
 * Then the card closes and reattaching the employee reveals no new account.
 * Given an owner saving funnel settings while the store link is locked
 * When an administrator changes their role to manager
 * Then the other owner sees the original name and can still save a change.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { getPostgresClient } from "@sps/shared-backend-database-config";
import { launchBrowser } from "../browser-chromium.mjs";
import { startBrowserServers } from "../browser-servers";
import { createCrmStore } from "../store-crm-fixture";
import { newPage } from "./merchant.mjs";
import { steps } from "./steps.mjs";

let servers, browser;
beforeAll(async () => {
  servers = await startBrowserServers();
  browser = await launchBrowser();
}, 300000);

afterAll(async () => {
  try {
    await browser?.close();
  } finally {
    try {
      await servers?.stop();
    } finally {
      await getPostgresClient().end();
    }
  }
}, 30000);

async function owner(account, store) {
  const page = await newPage(browser, servers);
  await page
    .context()
    .addCookies([
      { name: "rbac.subject.jwt", value: account.token, url: servers.host },
    ]);
  page.setDefaultTimeout(45000);
  const base =
    servers.api +
    "/api/rbac/subjects/" +
    account.id +
    "/ecommerce-module/stores/" +
    store.id;
  return {
    page,
    base,
    response: (method, path, status) =>
      page.waitForResponse(
        (r) =>
          r.url().split("?")[0] === base + path &&
          r.request().method() === method &&
          (!status || r.status() === status),
      ),
  };
}

function scenario(title, run) {
  test(
    title,
    async () => {
      const fixture = await createCrmStore(servers.api);
      try {
        const first = await owner(fixture.first, fixture.store);
        const second = await owner(fixture.second, fixture.store);
        await run(fixture, first, second);
      } finally {
        try {
          for (const context of browser.contexts()) await context.close();
        } finally {
          await fixture.cleanup();
        }
      }
    },
    180000,
  );
}

scenario(
  "owners hire and select a payout independently across revocation and restoration",
  async (fixture, hiring, payroll) => {
    const { slug } = fixture.store;
    await fixture.prepareHiring();
    await steps.openHiringForm(payroll.page, slug);
    const [refused] = await Promise.all([
      payroll.response("POST", "/employees"),
      steps.submitEmployee(payroll.page, "Чужая заявка"),
    ]);
    expect(refused.status()).toBe(403);
    expect(await steps.readHiringRefusal(payroll.page)).toBeTruthy();
    await steps.openHiringForm(hiring.page, slug);
    const [created] = await Promise.all([
      hiring.response("POST", "/employees"),
      steps.submitEmployee(hiring.page, "Помощник"),
    ]);
    expect(created.status()).toBe(200);
    const {
      data: {
        data: { id },
      },
    } = await created.json();
    const employee = "/employees/" + id;
    const payout = employee + "/work-wallet";
    const initial = await steps.readAutomaticPayout(hiring.page);
    expect(initial).toEqual({
      id: expect.any(String),
      actions: 0,
      selectors: 0,
    });
    await fixture.endPayoutService(id);
    await fixture.restrictPayout(id);
    await steps.openPayouts(hiring.page, slug, id);
    await steps.openPayouts(payroll.page, slug, id);
    const [denied] = await Promise.all([
      hiring.response("PATCH", payout),
      steps.submitPayoutAccount(hiring.page),
    ]);
    expect(denied.status()).toBe(403);
    expect(await steps.readPayoutRefusal(hiring.page)).toBeTruthy();

    const [blocked, revoked] = await Promise.all([
      payroll.response("PATCH", payout),
      payroll.response("GET", employee, 403),
      fixture.revokeDuringPayout(id, "owner", () =>
        steps.submitPayoutAccount(payroll.page),
      ),
    ]);
    expect(blocked.status()).toBe(403);
    expect((await revoked.json()).data).toBeUndefined();
    expect(await steps.readRevokedEmployee(payroll.page)).toMatchObject({
      error: expect.stringMatching(/\S/),
      payouts: false,
      navigation: true,
    });
    const [unchanged] = await Promise.all([
      hiring.response("GET", employee, 200),
      steps.openPayouts(hiring.page, slug, id),
    ]);
    expect((await unchanged.json()).data.workPayout.wallets).toEqual([]);

    await fixture.restoreOwner(fixture.second.id);
    const [saved] = await Promise.all([
      payroll.response("PATCH", payout),
      steps.submitPayoutAccount(payroll.page),
    ]);
    expect(saved.status()).toBe(200);
    const wallet = (await saved.json()).data.data.walletId;
    expect(wallet).toBeTruthy();
    expect(wallet).not.toBe(initial.id);
    expect(await steps.readPayoutAccount(payroll.page)).toBe(wallet);
    expect(await steps.readPayoutAccount(hiring.page)).toBe(wallet);

    // Revoke the owner with a populated card and a hiring form already open.
    const form = await hiring.page.context().newPage();
    await steps.openHiringForm(form, slug);
    const collection = hiring.base + "/employees";
    await form.route(collection, async (route) => {
      if (route.request().method() === "POST") await fixture.revokeHiring();
      await route.continue();
    });
    const [late] = await Promise.all([
      form.waitForResponse(
        (r) => r.url() === collection && r.request().method() === "POST",
      ),
      hiring.response("GET", employee, 403),
      steps.submitEmployee(form, "Запоздалый найм"),
    ]);
    expect(late.status()).toBe(403);
    expect(await steps.readHiringRefusal(form)).toBeTruthy();
    expect(await steps.readRevokedEmployee(hiring.page)).toMatchObject({
      payouts: false,
      navigation: true,
    });
    expect(await steps.readPayoutAccount(payroll.page)).toBe(wallet);
    await fixture.restoreOwner(fixture.first.id);
    expect(await steps.readPayoutAccount(hiring.page)).toBe(wallet);
  },
);

scenario(
  "detaching the employee prevents creation of a replacement payout account",
  async (fixture, hiring, payroll) => {
    await fixture.prepareHiring();
    const { id } = await fixture.hire();
    await fixture.endPayoutService(id);
    const employee = "/employees/" + id;
    const { slug } = fixture.store;
    await steps.openPayouts(payroll.page, slug, id);
    const [blocked, hidden] = await Promise.all([
      payroll.response("PATCH", employee + "/work-wallet"),
      payroll.response("GET", employee, 404),
      fixture.revokeDuringPayout(id, "employee", () =>
        steps.submitPayoutAccount(payroll.page),
      ),
    ]);
    expect(blocked.status()).toBe(404);
    expect((await hidden.json()).data).toBeUndefined();
    expect(await steps.readRevokedEmployee(payroll.page)).toMatchObject({
      payouts: false,
      navigation: true,
    });
    await fixture.restoreEmployee(id);
    const [restored] = await Promise.all([
      hiring.response("GET", employee, 200),
      steps.openPayouts(hiring.page, slug, id),
    ]);
    expect((await restored.json()).data.workPayout.wallets).toEqual([]);
  },
);

scenario(
  "a manager cannot finish a pending owner edit of a funnel",
  async (fixture, editor, owner) => {
    const { slug } = fixture.store;
    const funnel = await fixture.prepareFunnel();
    const settings = "/crm-module/funnels/" + funnel.id + "/settings";
    expect(await steps.openFunnelSettings(editor.page, slug, funnel.slug)).toBe(
      funnel.name,
    );
    const [denied] = await Promise.all([
      editor.response("PATCH", settings),
      fixture.demoteDuringEdit(funnel.id, () =>
        steps.renameFunnel(editor.page, "Недопустимое изменение"),
      ),
    ]);
    expect(denied.status()).toBe(403);
    expect(await steps.readFunnelRefusal(editor.page)).toBeTruthy();
    expect(await steps.openFunnelSettings(owner.page, slug, funnel.slug)).toBe(
      funnel.name,
    );
    const [saved] = await Promise.all([
      owner.response("PATCH", settings),
      steps.renameFunnel(owner.page, "Новая консультация"),
    ]);
    expect(saved.status()).toBe(200);
    expect((await saved.json()).data.data.revision).toBe(funnel.revision + 1);
    expect(await steps.openFunnelSettings(owner.page, slug, funnel.slug)).toBe(
      "Новая консультация",
    );
  },
);
