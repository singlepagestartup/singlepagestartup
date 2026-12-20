import { expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { visit } from "./session.mjs";
import { steps } from "./steps.mjs";
import { checkOwnedOrder } from "./checkout.mjs";

export async function addItem(page, rub = "178.27") {
  const offer = steps.offer();
  const href = await steps.addDeposit(page, offer, rub);
  expect(href).toBeTruthy();
  const selected = { ...offer, href, rub };
  const cart = await checkCart(page, selected);
  await steps.closeCart(cart);
  return selected;
}

function money(rub) {
  return new RegExp("^" + rub.replace(".", "[.,]") + "\\s*₽$");
}

export async function checkCart(page, selected) {
  const cart = await steps.openCart(page);
  const observed = await steps.readCart(cart);
  expect(observed.href).toBe(selected.href);
  expect(observed.product).toBe(selected.product);
  expect(observed.bank).toBe(selected.bank);
  expect(observed.currency).toBe("RUB");
  expect(observed.amount.replace(",", ".")).toBe(selected.rub);
  expect(observed.lineTotal).toMatch(money(selected.rub));
  expect(observed.total).toMatch(money(selected.rub));
  return cart;
}

function details(page, subject, order) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === "GET" &&
      url.pathname ===
        "/api/rbac/subjects/" + subject + "/ecommerce-module/orders" &&
      [...url.searchParams.values()].includes(order)
    );
  });
}

async function receipt(page, id, order) {
  const [response, download] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        new URL(response.url()).pathname.startsWith(
          "/api/rbac/subjects/" +
            id +
            "/ecommerce-module/orders/" +
            order +
            "/work/artifacts/",
        ),
    ),
    page.waitForEvent("download"),
    steps.downloadReceipt(page),
  ]);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^image\/png\b/);
  expect(download.suggestedFilename()).toBe(`receipt-${order}.png`);
  const file = new Uint8Array(
    await Bun.file(await download.path()).arrayBuffer(),
  );
  expect(file.byteLength).toBeGreaterThan(0);
  const readable = await page.evaluate(async (file) => {
    const image = await createImageBitmap(
      new Blob([file], { type: "image/png" }),
    );
    const valid = image.width > 0 && image.height > 0;
    image.close();
    return valid;
  }, file);
  expect(readable).toBe(true);
  return response.url();
}

export async function pay(page, id, email, selected) {
  const title = "Счёт покупателя";
  await steps.openWallet(page, title, selected.bank);
  const cart = await checkCart(page, selected);
  const comment = "Личный заказ " + randomUUID();
  const article = await steps.checkout(page, cart, { title, email, comment });
  await article.getByText(selected.product, { exact: true }).first().waitFor();
  await article.getByText(money(selected.rub)).first().waitFor();
  const entry = steps.orderLink(article);
  const path = await entry.getAttribute("href");
  const order = new URL(path, page.url()).pathname.split("/").at(-1);
  expect(order).toBeTruthy();
  const [response] = await Promise.all([
    details(page, id, order),
    entry.click(),
  ]);
  expect(response.status()).toBe(200);
  checkOwnedOrder((await response.json()).data, order);
  await page.getByText(comment, { exact: true }).waitFor();
  const receiptUrl = await receipt(page, id, order);
  return { order, path, comment, ownerUrl: response.url(), receiptUrl };
}

export async function denied(
  { page, id },
  { path, order, comment, ownerUrl, receiptUrl },
) {
  const [response] = await Promise.all([
    details(page, id, order),
    visit(page, path),
  ]);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.data).toEqual([]);
  expect(JSON.stringify(body).includes(comment)).toBe(false);
  await page
    .getByRole("status")
    .filter({ hasText: "Заказ недоступен." })
    .waitFor();
  expect(await page.getByText(comment).count()).toBe(0);
  expect(await page.getByRole("heading", { name: /Заказ №/ }).count()).toBe(0);

  // Replay the owner's links with the current visitor's credentials.
  const authorization = response.request().headers().authorization;
  expect(Boolean(authorization)).toBe(true);
  for (const url of [ownerUrl, receiptUrl]) {
    const result = await page.evaluate(
      async ({ url, authorization, comment }) => {
        const result = await fetch(url, { headers: { authorization } });
        const payload = await result.json();
        return {
          status: result.status,
          disclosed:
            Boolean(payload.data) || JSON.stringify(payload).includes(comment),
        };
      },
      { url, authorization, comment },
    );
    expect([401, 403]).toContain(result.status);
    expect(result.disclosed).toBe(false);
  }
}
