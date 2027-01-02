/**
 * BDD Suite: store CRM permissions.
 * Given a newly hired employee
 * When access and profile reads finish at different times
 * Then a placeholder gives way to a full-width conversation on desktop and mobile.
 * When the owner opens the employee list before its rows arrive
 * Then search stays available and the employee appears when the read finishes.
 * When the owner renames the employee and saves a description through settings
 * Then the profile, chat and list show the changes without exposing a wallet.
 * Given an employee with a provider connection
 * When the owner cancels a replacement, switches providers and then revokes the key
 * Then only saved changes affect the connection and revocation requires confirmation.
 * Given two owners with independent hiring grants
 * When one loses access with settings open
 * Then only the current owner sees the details until access is restored.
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
  "employee page reserves the profile while store access and employee data load",
  async (fixture, hiring) => {
    const { page, base } = hiring;
    await fixture.prepareHiring();
    await steps.openHiringForm(page, fixture.store.slug);
    const [created] = await Promise.all([
      hiring.response("POST", "/employees"),
      steps.submitEmployee(page, "Помощник"),
    ]);
    const {
      data: {
        data: { id },
      },
    } = await created.json();
    const card = { chat: true, key: false, payouts: false };
    expect(await steps.readEmployeePage(page)).toEqual(card);
    let providerReads = 0;
    const access = Promise.withResolvers();
    const profile = Promise.withResolvers();
    const key = Promise.withResolvers();
    const provider =
      servers.api +
      "/api/rbac/subjects/" +
      fixture.first.id +
      "/stores/" +
      fixture.store.id +
      "/agents/" +
      id +
      "/provider-connections";
    const list = Promise.withResolvers();
    const employees = base + "/employees";
    const employee = employees + "/" + id;
    const reads = new Map([
      [base, access],
      [employee, profile],
      [provider, key],
      [employees, list],
    ]);
    await page.route(
      (url) => reads.has(url.origin + url.pathname),
      async (route) => {
        const request = route.request();
        if (
          request.method() === "GET" &&
          request.url().split("?")[0] === provider
        )
          providerReads++;
        if (request.method() === "GET")
          await reads.get(request.url().split("?")[0]).promise;
        await route.continue();
      },
    );
    const requested = (url) =>
      page.waitForRequest(
        (request) =>
          request.method() === "GET" && request.url().split("?")[0] === url,
      );
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await Promise.all([
        requested(base),
        page.reload({ waitUntil: "domcontentloaded" }),
      ]);
      const pending = {
        visible: true,
        busy: "true",
        text: expect.not.stringMatching(
          /Проверяем доступ|Загружаем|Помощник|Нет доступа|Обсуждения не найдены/iu,
        ),
        overflow: false,
      };
      expect(await steps.readEmployeeLoading(page)).toEqual(pending);
      await page.setViewportSize({ width: 1440, height: 960 });
      const next = requested(employee);
      access.resolve();
      await next;
      expect(await steps.readEmployeeLoading(page)).toEqual(pending);
      profile.resolve();
      expect(await steps.readEmployeePage(page)).toEqual(card);
      const noInsets = { horizontal: 0, vertical: 0 };
      expect(await steps.readEmployeeChatInsets(page)).toEqual(noInsets);
      expect(providerReads).toBe(0);
      await Promise.all([
        requested(provider),
        steps.openEmployeeKeySettings(page),
      ]);
      expect(await steps.readEmployeeKeyLoading(page)).toEqual({
        busy: "true",
        text: expect.not.stringMatching(/Загружаем|Ключ не задан/iu),
        editable: false,
      });
      key.resolve();
      await steps.waitForEmployeeKeyForm(page);
      await steps.closeEmployeeSettings(page);
      const updated = {
        name: "Редактор",
        description: "Редактирую статьи о технологиях.",
      };
      await steps.editEmployeeProfile(page, updated);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload({ waitUntil: "domcontentloaded" });
      expect(await steps.readEmployeePage(page)).toEqual(card);
      expect(await steps.readEmployeeChatInsets(page)).toEqual(noInsets);
      expect(await steps.readEmployeeProfile(page)).toEqual(updated);
      await steps.closeEmployeeSettings(page);
      await page.setViewportSize({ width: 1440, height: 960 });
      const profilePath = new URL(page.url()).pathname;
      await Promise.all([requested(employees), steps.openEmployeeList(page)]);
      expect(await steps.readEmployeeListLoading(page)).toEqual({
        busy: "true",
        search: true,
        text: expect.not.stringMatching(/Загрузка|Сотрудников пока нет/iu),
      });
      list.resolve();
      expect(await steps.employeeProfileHref(page, updated.name)).toBe(
        profilePath,
      );
    } finally {
      for (const read of reads.values()) read.resolve();
    }
  },
);

scenario(
  "employee key settings replace the provider and account only on save and require confirmation to revoke",
  async (fixture, { page }) => {
    await fixture.prepareHiring();
    await steps.openHiringForm(page, fixture.store.slug);
    await steps.submitEmployee(page, "Копирайтер");
    await steps.readEmployeePage(page);
    const details = {
      connectionName: "Редакция",
      externalAccount: "Рабочий аккаунт",
    };
    await steps.connectEmployeeOpenAI(page, {
      ...details,
      key: "ab-test-credential-only-12",
    });
    expect(await steps.readEmployeeModels(page)).toContain("OpenAI API");
    await steps.openEmployeeKeySettings(page);
    const current = {
      ...details,
      provider: "OpenAI",
      key: "ab••••••••12",
      rates: false,
      revokeOnLeft: true,
      editing: false,
    };
    expect(await steps.readEmployeeKey(page)).toEqual(current);
    const original = { ...details, provider: "openai", empty: true };
    expect(await steps.beginEmployeeKeyReplacement(page)).toEqual(original);
    await steps.cancelEmployeeKeyReplacement(page);
    expect(await steps.readEmployeeKey(page)).toEqual(current);
    expect(await steps.beginEmployeeKeyReplacement(page)).toEqual(original);
    const replacement = {
      connectionName: "Иллюстрации",
      externalAccount: "Другой аккаунт",
    };
    await steps.replaceEmployeeKey(page, {
      ...replacement,
      provider: "openrouter",
      key: "cd-other-test-credential-34",
    });
    await steps.closeEmployeeSettings(page);
    const catalog = await steps.readEmployeeModels(page);
    expect(catalog).toContain("test/small");
    expect(catalog).not.toContain("OpenAI API");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.setViewportSize({ width: 390, height: 844 });
    await steps.openEmployeeKeySettings(page);
    const updated = {
      ...current,
      ...replacement,
      provider: "OpenRouter",
      key: "cd••••••••34",
    };
    expect(await steps.readEmployeeKey(page)).toEqual(updated);
    await steps.cancelEmployeeKeyRevocation(page);
    expect(await steps.readEmployeeKey(page)).toEqual(updated);
    expect(await steps.beginEmployeeKeyReplacement(page)).toEqual({
      ...replacement,
      provider: "openrouter",
      empty: true,
    });
    await steps.replaceEmployeeKey(page, {
      ...details,
      provider: "openai",
      key: "ef-last-test-credential-56",
    });
    expect(await steps.readEmployeeKey(page)).toEqual({
      ...current,
      key: "ef••••••••56",
    });
    await steps.revokeCurrentEmployeeKey(page);
    await steps.closeEmployeeSettings(page);
    expect(await steps.employeeModelPickerVisible(page)).toBe(false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await steps.openEmployeeKeySettings(page);
    expect(await steps.hasEmployeeKey(page)).toBe(false);
  },
);

scenario(
  "owners lose access to open employee settings when their membership is revoked",
  async (fixture, hiring, secondOwner) => {
    const { slug } = fixture.store;
    await fixture.prepareHiring();
    await steps.openHiringForm(secondOwner.page, slug);
    const [refused] = await Promise.all([
      secondOwner.response("POST", "/employees"),
      steps.submitEmployee(secondOwner.page, "Чужая заявка"),
    ]);
    expect(refused.status()).toBe(403);
    expect(await steps.readHiringRefusal(secondOwner.page)).toBeTruthy();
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
    const card = { chat: true, key: false, payouts: false };
    expect(await steps.readEmployeePage(hiring.page)).toEqual(card);
    await steps.visitEmployee(secondOwner.page, slug, id);
    expect(await steps.readEmployeePage(secondOwner.page)).toEqual(card);
    expect((await steps.readEmployeeProfile(secondOwner.page)).name).toBe(
      "Помощник",
    );
    await steps.closeEmployeeSettings(secondOwner.page);
    await steps.openEmployeeKeySettings(hiring.page);
    await steps.waitForEmployeeKeyForm(hiring.page);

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
      settings: false,
      key: false,
      navigation: true,
    });
    expect(await steps.readEmployeePage(secondOwner.page)).toEqual(card);
    await fixture.restoreOwner(fixture.first.id);
    expect(await steps.readEmployeePage(hiring.page)).toEqual(card);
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
