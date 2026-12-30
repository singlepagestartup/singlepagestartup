import { expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { steps } from "./steps.mjs";
import { checkOwnedOrder } from "./checkout.mjs";

export async function addItem(page, rub = "178.27") {
  const offer = await steps.offer(page);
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
  const title = "Основной счёт";
  expect(await steps.openWallet(page, title, selected.bank)).toBe(1);
  const cart = await checkCart(page, selected);
  const comment = "Личный заказ " + randomUUID();
  const article = await steps.checkout(page, cart, { title, email, comment });
  const entry = await steps.orderLink(article);
  const selection = await steps.readOrderSelection(article, entry);
  const { id: order, path } = selection;
  expect(order).toBeTruthy();
  expect(path).toBeTruthy();
  const [response] = await Promise.all([
    details(page, id, order),
    steps.openOrderDetail(entry),
  ]);
  expect(response.status()).toBe(200);
  checkOwnedOrder((await response.json()).data, order);
  const detail = await steps.readOrderDetail(page);
  expect(detail.id).toBe(order);
  expect(detail.comment).toBe(comment);
  const matchingLines = (detail.lines ?? selection.lines).filter(
    ({ product }) => product === selected.product,
  );
  expect(matchingLines).toHaveLength(1);
  expect(matchingLines[0].amount).toMatch(money(selected.rub));
  const receiptUrl = await receipt(page, id, order);
  return { order, path, comment, ownerUrl: response.url(), receiptUrl };
}

export async function denied(
  { page, id },
  { path, order, comment, ownerUrl, receiptUrl },
) {
  const [response, navigation] = await Promise.all([
    details(page, id, order),
    steps.openOrderPath(page, path),
  ]);
  expect(navigation.ok()).toBe(true);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.data).toEqual([]);
  expect(JSON.stringify(body).includes(comment)).toBe(false);
  const denied = await steps.readDeniedOrder(page);
  expect(denied.notice.trim()).not.toBe("");
  expect(typeof denied.text).toBe("string");
  expect(denied.text).not.toContain(comment);
  expect(denied.orderHeadings).toBe(0);

  // Replay the owner's links with the current visitor's credentials.
  const authorization = response.request().headers().authorization;
  expect(Boolean(authorization)).toBe(true);
  for (const url of [ownerUrl, receiptUrl]) {
    const result = await page.evaluate(
      async ({ url, authorization }) => {
        const result = await fetch(url, { headers: { authorization } });
        return { status: result.status, payload: await result.json() };
      },
      { url, authorization },
    );
    expect([401, 403]).toContain(result.status);
    expect(Boolean(result.payload.data)).toBe(false);
    expect(JSON.stringify(result.payload)).not.toContain(comment);
  }
}
