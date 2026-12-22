import { expect } from "bun:test";
import { button, visit } from "../authentication/session.mjs";

async function tariffLinks(page, { productId, offerId }) {
  await visit(page, "/ru/admin/ecommerce/product");
  const rows = page.locator(
    '[data-model="product"][data-variant="admin-v2-table-row"]',
  );
  await page.getByPlaceholder("Search entities...").fill(productId);
  // A new product can already be visible before the filtered list replaces it.
  await rows.and(page.locator(`[data-id="${productId}"]`)).waitFor();
  await rows.nth(1).waitFor({ state: "detached" });
  await button(rows, "Edit").click();
  await page.getByRole("tab", { name: /^Relations/ }).click();
  await page.getByRole("tab", { name: "Stores", exact: true }).click();

  const offer = page.locator(
    `[data-relation="stores-to-products"][data-id="${offerId}"]`,
  );
  await button(offer, "Edit").click();
  const form = offer.and(page.locator('[data-variant="admin-v2-form"]'));
  await form.getByRole("tab", { name: /^Relations/ }).click();
  await form.getByRole("tab", { name: "Attributes", exact: true }).click();
  const links = form.locator(
    '[data-relation="stores-to-products-to-attributes"][data-variant="admin-v2-table-row"]',
  );
  await links.first().waitFor();
  // This fresh fixed-price offer contains only price, formula and version.
  // Stop before opening access if the offer includes any other attributes.
  const ids = await links.evaluateAll((items) =>
    items.map((item) => item.dataset.id),
  );
  expect(ids).toHaveLength(3);
  expect(new Set(ids).size).toBe(3);
  for (const id of ids) expect(id).toMatch(/^[a-f0-9-]{36}$/i);
  return ids;
}

export async function publishServiceTariff(page, product) {
  const links = await tariffLinks(page, product);
  await visit(page, "/ru/admin/rbac/permission");
  for (const id of links) {
    await button(page, "Add new").click();
    const form = page.locator(
      '[data-model="permission"][data-variant="admin-v2-form"]',
    );
    const path = "/api/ecommerce/stores-to-products-to-attributes/" + id;
    await form.getByLabel("Path", { exact: true }).fill(path);
    // The checkbox would also expose the Permission record itself.
    await form
      .getByRole("checkbox", { name: "Создать публичное GET-разрешение" })
      .uncheck();
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          new URL(r.url()).pathname === "/api/rbac/permissions",
      ),
      button(form, "Create").click(),
    ]);
    expect(response.status()).toBe(201);
    expect((await response.json()).data).toMatchObject({
      type: "HTTP",
      method: "GET",
      path,
    });
    await button(page, "Close").click();
  }
}
