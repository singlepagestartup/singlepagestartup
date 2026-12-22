import { test, expect } from "bun:test";
import { createAdminOrderTableFixture } from "./admin-order-table-fixture";
import { launchBrowser, newContext } from "./browser-chromium.mjs";
import { startBrowserServers } from "./browser-servers";
import { createDepositFixture } from "./wallet-deposit-fixture";
import { expectPageLandmark } from "./authentication/session.mjs";

/**
 * Given: two independently saved orders with one product link each and a local administrator.
 * When: the administrator searches for the first order and opens its Products relation tab.
 * Then: the browser's real API request and visible rows are scoped to that order.
 */
test("Администратор открывает связи выбранного заказа", async () => {
  const { host, api, stop } = await startBrowserServers();
  let credentials, fixture, browser;
  try {
    credentials = await createDepositFixture();
    fixture = await createAdminOrderTableFixture();
    browser = await launchBrowser();
    const context = await newContext(browser, { host, api });
    await context.addCookies([
      { name: "rbac.subject.jwt", value: credentials.adminJwt, url: host },
    ]);
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const { orderId, lineId } = fixture.orders[0];
    const response = await page.goto("/ru/admin/ecommerce/order", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    expect(response.ok()).toBe(true);
    await expectPageLandmark(page);
    const [filteredOrders] = await Promise.all([
      page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.origin === api &&
          url.pathname === "/api/ecommerce/orders" &&
          url.search.includes(orderId) &&
          response.ok()
        );
      }),
      page.getByPlaceholder("Search entities...").fill(orderId),
    ]);
    expect(
      (await filteredOrders.json()).data.map((record) => record.id),
    ).toEqual([orderId]);
    const row = page
      .getByRole("article")
      .filter({ has: page.getByText(orderId, { exact: true }) });
    await row.getByRole("button", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit" });
    const relatedLines = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.origin === api &&
        url.pathname === "/api/ecommerce/orders-to-products" &&
        url.search.includes(orderId) &&
        response.ok()
      );
    });
    const lineDetail = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.origin === api &&
        url.pathname === `/api/ecommerce/orders-to-products/${lineId}` &&
        response.ok()
      );
    });
    await dialog.getByRole("tab", { name: /^Relations/ }).click();
    await dialog.getByRole("tab", { name: "Products", exact: true }).click();
    const collection = await (await relatedLines).json();
    expect(collection.metadataOnly).toBe(true);
    expect(collection.data.map((record) => record.id)).toEqual([lineId]);
    const { data: line } = await (await lineDetail).json();
    expect(line.id).toBe(lineId);
    expect(line.orderId).toBe(orderId);
    await dialog.getByText(lineId, { exact: true }).waitFor();
    expect(
      await dialog.getByText(fixture.orders[1].lineId, { exact: true }).count(),
    ).toBe(0);
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        await fixture?.cleanup();
      } finally {
        try {
          await credentials?.cleanup();
        } finally {
          await stop();
        }
      }
    }
  }
}, 240000);
