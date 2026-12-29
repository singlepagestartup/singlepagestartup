import { expect } from "bun:test";
import { join } from "node:path";
import { readOrderPdfText } from "../../../libs/modules/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/order/work/utils";
import { choose } from "../browser-chromium.mjs";
import { button } from "../authentication/session.mjs";

const question =
  "Какие модули есть в SinglePageStartup? Проверь публичный репозиторий singlepagestartup/singlepagestartup на GitHub, ветку main и каталог libs/modules. Пока сообщи только количество каталогов цифрами и ссылку на источник.";
const requestPDF =
  "Да, заказываю PDF за 5 рублей. Какие есть варианты оформления?";

const threadPath = /\/ru\/social\/chats\/([^/]+)\/threads\/([^/?#]+)$/;
const messageRow = "[data-chat-message-id]";
const responseTimeout = 150000;
const evidence = process.env.SPS_STORE_SERVICE_ARTIFACTS;

function history(page) {
  return page.getByRole("log", { name: "Сообщения", exact: true });
}

function money(price, symbol = "₽") {
  return new RegExp(`^${String(price).replace(".", "[.,]")}\\s*${symbol}$`);
}

export async function addServiceToCart(page, product, storeTitle) {
  const article = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: product.title, exact: true }),
  });
  const purchase = article.locator("#product-purchase");
  await choose(page, purchase, "Магазин", storeTitle);
  await choose(page, purchase, "Валюта", "RUB");
  const receipt = purchase.getByRole("region", { name: "Расчёт" });
  const total = receipt
    .getByText("Итого", { exact: true })
    .locator("..")
    .getByRole("definition");
  await total.filter({ hasText: money(product.price) }).waitFor();
  await purchase
    .getByText("Черновик и счёт придут в чат заказа.", { exact: true })
    .waitFor();
  await button(purchase, "Добавить в корзину").click();
  await purchase
    .getByRole("heading", { name: "В корзине", exact: true })
    .waitFor();
  const entry = purchase
    .locator('li[id^="order-"]')
    .filter({ hasText: product.title });
  await entry.waitFor();
  await button(entry, "Перейти в чат").click();
  await page.waitForURL(threadPath);
  await page.getByRole("textbox", { name: "Сообщение", exact: true }).waitFor();
}

export async function sendQuestion(page, question) {
  const composer = page.getByRole("textbox", {
    name: "Сообщение",
    exact: true,
  });
  await composer.fill(question);
  await button(page, "Отправить сообщение").click();
  await history(page).getByText(question, { exact: true }).last().waitFor();
}

export async function askForModules(page) {
  await sendQuestion(page, question);
  const messages = history(page);
  const reply = messages
    .getByRole("article")
    .filter({ hasNotText: question })
    .filter({
      has: page.locator(
        'a[href*="github.com/singlepagestartup/singlepagestartup"]',
      ),
    })
    .last();
  await reply.waitFor({ timeout: responseTimeout });
  const time = reply.locator("time");
  const content = await reply.innerText();
  return (await time.count())
    ? content.replace(await time.innerText(), "").trim()
    : content;
}

export async function requestDraft(page, price) {
  await sendQuestion(page, requestPDF);
  const messages = history(page);
  await messages
    .getByRole("article")
    .filter({ hasText: /алфавит/iu })
    .waitFor({ timeout: responseTimeout });
  await sendQuestion(
    page,
    `По алфавиту, по одному модулю в строке. Подтверждаю заказ PDF за ${price} рублей. Пришлите черновик и счёт, чтобы я мог проверить результат перед оплатой.`,
  );
  const invoice = messages.getByText(
    new RegExp(
      `Счёт № [^\\s]+ на сумму ${String(price).replace(".", "[.,]")}\\s*₽\\.`,
    ),
  );
  await invoice.waitFor({ timeout: responseTimeout });
  const draft = messages.getByRole("button", { name: /^Открыть .+\.pdf$/i });
  await draft.waitFor({ timeout: responseTimeout });
  const dialog = await openPDF(page, draft);
  await button(dialog, "Закрыть").click();
  return invoice.innerText();
}

export async function requestRevision(page, invoice, marker) {
  const messages = history(page);
  await messages.getByText(invoice, { exact: true }).waitFor();
  const drafts = messages.getByRole("button", { name: /^Открыть .+\.pdf$/i });
  await drafts.first().waitFor();
  await sendQuestion(
    page,
    `Замени черновик PDF в этом заказе за те же 5 рублей. Первой строкой в документе напиши «${marker}». Сохрани список модулей по алфавиту и ссылку на GitHub. Подтверждаю отправку исправленного PDF, прикрепи его сейчас.`,
  );
  const revision = drafts.nth(1);
  await revision.waitFor({ timeout: responseTimeout });
  return readPDF(page, revision, "revised-preview.pdf");
}

async function openPDF(page, file) {
  await file.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText(/^Страница 1 из \d+$/).waitFor();
  await dialog.getByRole("img", { name: /^Страница 1:/ }).waitFor();
  await dialog
    .getByText("Загрузка PDF…", { exact: true })
    .waitFor({ state: "hidden" });
  expect(await dialog.getByRole("alert").count()).toBe(0);
  return dialog;
}

export async function selectPayment(page, { wallet, price }) {
  const summary = history(page).getByText(/^С кошелька · /);
  await summary.waitFor();
  const payment = summary.locator("..");
  await summary.click();
  await choose(page, payment, "Счёт оплаты", wallet.title);
  const total = payment.getByText(
    new RegExp(`^Итого спишется · ${String(price).replace(".", "[.,]")} RUB$`),
  );
  await total.waitFor();
  return payment;
}

export async function preparePayment(page, options) {
  const payment = await selectPayment(page, options);
  await button(payment, "Получить условия оплаты").click();
  await button(payment, "Подтвердить оплату").waitFor();
  return payment;
}

export async function payForResult(page, { wallet, price }) {
  const payment = await preparePayment(page, { wallet, price });
  await button(payment, "Подтвердить оплату").click();
  await history(page)
    .getByText(
      new RegExp(
        `Оплата заказа подтверждена\\. Получено ${String(price).replace(".", "[.,]")}\\s*₽\\.`,
      ),
    )
    .waitFor({ timeout: 60000 });
}

export async function readAnswer(page, filename = "modules.pdf") {
  const released = history(page).locator(messageRow).filter({
    hasText: "Оплата подтверждена. Оригинал доступен для скачивания.",
  });
  const original = released.getByRole("button", { name: /^Открыть .+\.pdf$/i });
  await original.waitFor({ timeout: 60000 });
  return readPDF(page, original, filename);
}

async function readPDF(page, file, filename) {
  const dialog = await openPDF(page, file);
  try {
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 30000 }),
      button(dialog, "Скачать").click(),
    ]);
    if (evidence) await download.saveAs(join(evidence, filename));
    const path = await download.path();
    return await readOrderPdfText(await Bun.file(path).bytes());
  } finally {
    await button(dialog, "Закрыть").click();
  }
}

export async function askForDetails(page, employeeName) {
  const messages = history(page);
  const responses = messages.getByRole("article").filter({
    has: button(page, employeeName),
  });
  const acknowledgment =
    "Я получил оплаченный PDF. Перейдём к выдаче результата. Хочу ещё уточнить пару вопросов о модулях.";
  const next = responses.nth(await responses.count());
  await sendQuestion(page, acknowledgment);
  await next.waitFor({ timeout: responseTimeout });
  const answer = responses.nth(await responses.count());
  await sendQuestion(
    page,
    "Какие имена каталогов у модулей? Ещё раз открой GitHub через браузер и приведи список текстом со ссылкой на источник.",
  );
  const source = answer.locator(
    'a[href*="github.com/singlepagestartup/singlepagestartup"]',
  );
  await source.first().waitFor({ timeout: responseTimeout });
  if (evidence) {
    // The conversation scrolls inside a fixed header and composer.
    const size = page.viewportSize();
    try {
      await page.setViewportSize({ width: 1320, height: 1440 });
      await answer.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: join(evidence, "answer.png"),
        animations: "disabled",
      });
    } finally {
      if (size) await page.setViewportSize(size);
    }
  }
  return [
    await answer.innerText(),
    await source.first().getAttribute("href"),
  ].join("\n");
}

export async function orderOngoingChat(page, product, storeTitle) {
  const purchase = page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: product.title, exact: true }),
    })
    .locator("#product-purchase");
  await choose(page, purchase, "Магазин", storeTitle);
  await purchase.getByText(/^Бессрочный диалог с ИИ/).waitFor();
  await button(purchase, "Добавить в корзину").click();
  const entry = purchase
    .locator('li[id^="order-"]')
    .filter({ hasText: product.title });
  await button(entry, "Перейти в чат").click();
  await page.waitForURL(threadPath);
  await page.getByRole("textbox", { name: "Сообщение", exact: true }).waitFor();
}
