/**
 * BDD Suite: публикации в Chromium.
 * Given: гость читает открытое введение статьи с платным продолжением.
 * When: он выбирает подписку и возвращается в корзину после перезагрузки.
 * Then: сохраняются предложение автора, одна единица, валюта и итог за месяц.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { cleanPublication } from "./cleanup";
import { register } from "./registration.mjs";
import { session, visit } from "./session.mjs";
import { browserVisitors } from "./visitors.mjs";
import { steps } from "./steps.mjs";
import { checkSubscription } from "./checkout.mjs";

const visitors = browserVisitors();

test("subscription.cart · Читатель видит в корзине выбранную подписку и её цену", async () => {
  const { page } = await visitors.arrive();
  const offer = steps.subscriptionOffer();
  const selected = await steps.openSubscription(page, offer.article);
  expect(selected.href).toBeTruthy();
  expect(selected.currency).toBeTruthy();
  expect(selected.product).toBe(offer.product);
  expect(selected.interval).toBe(offer.interval);
  expect(selected.price).toBe(offer.price);
  expect(selected.seller).toBe(offer.seller);

  await steps.addSubscription(page);
  const checkSelection = async () => {
    const cart = await steps.openCart(page);
    checkSubscription(await steps.readSubscription(cart), selected);
  };
  await checkSelection();
  await page.reload({ waitUntil: "domcontentloaded" });
  await checkSelection();
}, 150000);

/**
 * BDD Scenario: открытая статья с закрытым вложением.
 * Given: новый автор публикует введение и добавляет файл только для владельца.
 * When: автор скачивает файл, а гость открывает статью и прямую ссылку до и после регистрации.
 * Then: скачанные байты совпадают с исходными, гость видит введение. После удаления публикации файл недоступен и автору.
 */
test("publication.private-file · Автор скачивает вложение, гостю доступно только введение", async () => {
  const author = await visitors.arrive();
  const page = author.page;
  await register(page, visitors.servers, visitors.account());
  const marker = randomUUID();
  const title = "Заметка " + marker;
  const introduction = "Введение " + marker;
  const attachment = {
    name: "private-" + marker + ".png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  try {
    const path = await steps.publish(page, { title, introduction, attachment });
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    await page.getByText(introduction, { exact: true }).waitFor();
    const download = await steps.saveAttachment(page, attachment.name);
    // Chromium can reuse a preview fetched before the download button appears.
    const file = new URL(download.url());
    expect(file.origin).toBe(visitors.servers.host);
    expect(file.pathname).toStartWith("/api/private-media/files/");
    expect(download.suggestedFilename()).toBe(attachment.name);
    expect(await Bun.file(await download.path()).bytes()).toEqual(
      new Uint8Array(attachment.buffer),
    );
    const guest = await visitors.arrive();
    await visit(guest.page, path);
    await guest.page
      .getByRole("heading", { name: title, exact: true })
      .waitFor();
    await guest.page.getByText(introduction, { exact: true }).waitFor();
    await guest.page.getByText("Закрытые материалы", { exact: true }).waitFor();
    expect(
      (await guest.page.locator("body").innerText()).includes(attachment.name),
    ).toBe(false);
    const readFile = (reader = guest.page) =>
      reader.evaluate(async (url) => {
        const response = await fetch(url);
        return {
          status: response.status,
          bytes: (await response.arrayBuffer()).byteLength,
          filename: response.headers.get("content-disposition"),
        };
      }, file.href);
    expect(await readFile()).toEqual({ status: 403, bytes: 0, filename: null });
    expect(await session(guest.page, false)).toBe(guest.id);
    await register(guest.page, visitors.servers, visitors.account());
    expect(await session(guest.page, true)).toBe(guest.id);
    expect(guest.id).not.toBe(author.id);
    expect(await readFile()).toEqual({ status: 403, bytes: 0, filename: null });
    const [removed] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "DELETE" &&
          response.url().includes("/publications/"),
      ),
      steps.removePublication(page, title),
    ]);
    const removal = new URL(removed.url());
    expect(removal.origin).toBe(visitors.servers.api);
    expect(removal.pathname).toStartWith(
      `/api/rbac/subjects/${author.id}/social-module/profiles/`,
    );
    expect(removal.searchParams.getAll("cascade")).toEqual(["true"]);
    expect(removed.status()).toBe(200);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page
      .getByText("У этого профиля пока нет публикаций.", { exact: true })
      .waitFor();
    const denied = await readFile(page);
    expect([403, 404]).toContain(denied.status);
    expect(denied.bytes).toBe(0);
    expect(denied.filename).toBeNull();
  } finally {
    await cleanPublication(author.id, title, attachment.name);
  }
}, 240000);

/**
 * BDD Scenario: отмена будущих платежей.
 * Given: зарегистрированный читатель выбрал подписку на месяц.
 * When: он оплачивает её через Dummy, отключает автопродление и обновляет заказ.
 * Then: срок оплаченного доступа сохраняется, и урок можно воспроизвести.
 */
test("subscription.cancel · Отключение продления сохраняет оплаченный период и доступ к уроку", async () => {
  const { page } = await visitors.arrive();
  const account = visitors.account();
  await register(page, visitors.servers, account);
  const offer = steps.subscriptionOffer();
  const selected = await steps.openSubscription(page, offer.article);
  expect(selected.product).toBe(offer.product);
  expect(selected.price).toBe(offer.price);
  await steps.addSubscription(page);
  const cart = await steps.openCart(page);
  const comment = "Подписка " + randomUUID();
  await steps.buySubscription(page, cart, account.email, comment);
  await page.getByText(comment, { exact: true }).waitFor();
  await page.getByRole("definition").filter({ hasText: offer.price }).waitFor();
  const period = await steps.subscriptionPeriod(page);
  expect(period).toBeTruthy();
  await steps.stopRenewal(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText(comment, { exact: true }).waitFor();
  expect(await steps.readRenewal(page)).toBe(false);
  expect(await steps.subscriptionPeriod(page)).toBe(period);
  expect(
    await steps.playLesson(page, offer.article, offer.lesson),
  ).toBeGreaterThan(0);
}, 240000);
