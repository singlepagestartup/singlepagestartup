import { choose } from "../../browser-chromium.mjs";
import { button, link, login, navigate, visit } from "../session-ui.mjs";
export {
  openSessionPage,
  readGuestMenu,
  readSignedInMenu,
  requestRegistrationCode,
  sendRegistration,
  tryWithoutCode,
  tryMismatchedPasswords,
  waitForAccount,
} from "../session-ui.mjs";

export async function readCodeRefusal(page) {
  const alert = page
    .getByRole("main")
    .getByRole("alert")
    .filter({ hasText: /Запросите новый код/ });
  await alert.waitFor();
  return {
    message: await alert.innerText(),
    canResubmit: await button(page, "Создать аккаунт").isEnabled(),
  };
}

export async function waitForRecoveryOffer(page) {
  await page
    .getByRole("alert")
    .filter({ hasText: "Для этого адреса уже есть пароль." })
    .waitFor();
  await link(page, "Восстановить пароль").waitFor();
}

export function offer() {
  return { product: "Пополнение счёта в рублях", bank: "Демо-банк обложек" };
}

export async function addDeposit(page, { product, bank }, rub) {
  const card = page.getByRole("article").filter({ has: link(page, product) });
  const amount = card.getByRole("textbox", { name: "Сумма, ₽" });
  await amount.fill(rub);
  await amount.blur();
  await choose(page, card, "Валюта", "RUB");
  await choose(page, card, "Магазин", bank);
  const calculation = card.getByRole("region", { name: "Расчёт" });
  await calculation
    .getByRole("definition")
    .last()
    .filter({ hasText: new RegExp("^" + rub.replace(".", "[.,]") + "\\s*₽$") })
    .waitFor();
  const href = await link(card, product).getAttribute("href");
  await button(card, "Добавить в корзину").click();
  return href;
}

export async function signInFromStore(page, account, rejected = false) {
  await link(page, "Войти").click();
  return (await login(page, account, rejected)).status();
}

export async function signInForCheckout(page, account) {
  await signInFromStore(page, account);
  await visit(page, "/ru/ecommerce");
}

export async function openCart(page) {
  const cart = page.getByRole("dialog", { name: "Корзина" });
  if (!(await cart.isVisible())) await button(page, "Открыть корзину").click();
  await cart.waitFor();
  return cart;
}

export async function readCart(cart) {
  // While the offer is loading, the saved subtotal may still be on screen.
  await cart.getByRole("heading", { name: "Итого", exact: true }).waitFor();
  const item = cart.getByRole("article").getByRole("link");
  const calculation = cart.getByRole("region", { name: "Расчёт" });
  return {
    product: await item.innerText(),
    href: await item.getAttribute("href"),
    amount: await cart.getByRole("textbox", { name: "Сумма, ₽" }).inputValue(),
    bank: await cart.getByRole("combobox", { name: "Магазин" }).innerText(),
    currency: await cart
      .getByRole("combobox", { name: "Валюта", exact: true })
      .innerText(),
    lineTotal: await calculation.getByRole("definition").last().innerText(),
    total: await cart
      .getByRole("paragraph")
      .filter({ hasText: /\d\s*₽$/ })
      .innerText(),
  };
}

export async function closeCart(cart) {
  await button(cart, "Закрыть корзину").click();
  await cart.waitFor({ state: "hidden" });
}

export async function removeDeposit(cart, { product }) {
  await button(cart, "Удалить из корзины: " + product).click();
}

export async function readEmptyCart(cart) {
  await cart
    .getByText("В корзине пока нет товаров.", { exact: true })
    .waitFor();
  return cart.getByRole("article").count();
}

export async function openWallet(page, title, bank) {
  await visit(page, "/ru/rbac/subjects/wallets");
  await page.getByLabel("Название счёта").fill(title);
  await page.getByRole("checkbox", { name: "RUB", exact: true }).check();
  await button(page, "Открыть счёт").click();
  await page.getByRole("region", { name: "Остаток счёта" }).waitFor();
  await page.getByText("Настройки счёта", { exact: true }).click();
  await choose(page, page, "Обслуживающий банк", bank);
  await button(page, "Подключить банк").click();
  await button(page, "Отключить обслуживание").waitFor();
}

export async function checkout(page, cart, { title, email, comment }) {
  await choose(page, cart, "Способ оплаты", "dummy");
  await choose(page, cart, "Кошелёк для зачисления RUB", title);
  await cart.getByLabel("Email для чека").fill(email);
  await cart.getByLabel("Комментарий к заказу").fill(comment);
  await button(cart, "Перейти к оплате").click();
  await cart
    .getByText("Тестовый платёж подтверждён.")
    .waitFor({ timeout: 90000 });
  await link(cart, "Проверить заказ").click();
  await page.getByRole("heading", { name: "Заказы", exact: true }).waitFor();
  return page
    .getByRole("article")
    .filter({ has: page.getByRole("link", { name: /Заказ №/ }) });
}

export function orderLink(article) {
  return article.getByRole("link", { name: /Заказ №/ });
}

export async function readOrderSelection(article, entry) {
  await article.waitFor();
  const rows = article.getByRole("article");
  await rows.first().waitFor();
  const lines = [];
  for (const row of await rows.all()) {
    const amount = row.getByText(/^\d[\d\s.,]*\s+(?:\p{Sc}|[A-Z]{3})$/u);
    lines.push({
      product: await row.getByRole("heading").innerText(),
      amount: await amount.innerText(),
    });
  }
  return {
    id: await article.getAttribute("data-id"),
    path: await entry.getAttribute("href"),
    lines,
  };
}

export function openOrderDetail(entry) {
  return entry.click();
}

export function openOrderPath(page, path) {
  return navigate(page, path);
}

export async function readOrderDetail(page) {
  const order = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: /^Заказ №/ }),
  });
  const label = order.getByText("Комментарий к заказу", { exact: true });
  await label.waitFor();
  return {
    id: await order.getAttribute("data-id"),
    comment: await label.evaluate(
      (element) => element.nextElementSibling?.innerText,
    ),
  };
}

export async function readDeniedOrder(page) {
  const notice = page
    .getByRole("status")
    .filter({ hasText: "Заказ недоступен." });
  await notice.waitFor();
  return {
    notice: await notice.innerText(),
    text: await page.locator("body").textContent(),
    orderHeadings: await page.getByRole("heading", { name: /Заказ №/ }).count(),
  };
}

export function downloadReceipt(page) {
  return button(page, "Скачать чек").click();
}

export function subscriptionOffer() {
  return {
    article: "Как устроено видео",
    lesson: "Частота кадров.webm",
    product: "Видеоуроки на месяц",
    seller: "Школа видео",
    price: "12,5 V",
    interval: "каждый месяц",
  };
}

// The amount can appear before the currency symbol arrives.
const amountWithCurrency = /\d\s+[^\s\d]+$/;

export async function openSubscription(page, article) {
  await visit(page, "/ru/blog");
  await link(page, article).click();
  const preview = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: article, exact: true }),
  });
  await preview.getByRole("heading", { name: "Продолжить чтение" }).waitFor();
  const subscribe = link(preview, "Оформить подписку");
  const href = await subscribe.getAttribute("href");
  await subscribe.click();
  const card = page
    .getByRole("article")
    .filter({ has: button(page, "Добавить в корзину") });
  const price = card.getByRole("status", { name: "Цена подписки" });
  await price.filter({ hasText: amountWithCurrency }).waitFor();
  return {
    href,
    product: await card.getByRole("heading", { level: 1 }).innerText(),
    price: await price.innerText(),
    interval: await card
      .getByRole("paragraph")
      .filter({ hasText: /^кажды/ })
      .innerText(),
    currency: await card.getByRole("combobox", { name: "Валюта" }).innerText(),
    seller: await card.getByRole("combobox", { name: "Магазин" }).innerText(),
  };
}

export async function addSubscription(page) {
  await button(page, "Добавить в корзину").click();
}

export async function readSubscription(cart) {
  await cart.getByRole("heading", { name: "Итого", exact: true }).waitFor();
  const line = cart.getByRole("article");
  const offer = line.getByRole("link");
  const quote = cart.getByRole("region", { name: "Расчёт" });
  await quote
    .getByRole("definition")
    .last()
    .filter({ hasText: amountWithCurrency })
    .waitFor();
  const quantity = await line.getByText(/^Количество/).innerText();
  return {
    product: await offer.innerText(),
    href: await offer.getAttribute("href"),
    quantity: Number(/^Количество\s*—\s*(\d+)$/.exec(quantity)?.[1]),
    currency: await cart
      .getByRole("combobox", { name: "Валюта", exact: true })
      .innerText(),
    seller: await cart.getByRole("combobox", { name: "Магазин" }).innerText(),
    lineTotal: await quote.getByRole("definition").last().innerText(),
    total: await cart
      .getByRole("paragraph")
      .filter({ hasText: /^\d/ })
      .innerText(),
  };
}

export async function buySubscription(page, cart, email, comment) {
  await choose(page, cart, "Способ оплаты", "dummy");
  await cart.getByLabel("Email для чека").fill(email);
  await cart.getByLabel("Комментарий к заказу").fill(comment);
  const checkout = new URL(page.url());
  await Promise.all([
    page.waitForURL(
      (url) =>
        url.origin === checkout.origin && url.pathname !== checkout.pathname,
      {
        waitUntil: "domcontentloaded",
        timeout: 90000,
      },
    ),
    button(cart, "Перейти к оплате").click(),
  ]);
  await visit(page, "/ru/rbac/subjects/orders");
  await page.getByRole("link", { name: /Заказ №/ }).click();
  await page.getByText("Подписка оплачена", { exact: true }).waitFor();
}

export async function subscriptionPeriod(page) {
  const period = page
    .getByRole("definition")
    .filter({ hasText: /г\.\s*—.*г\.$/ });
  return period.innerText();
}

export async function stopRenewal(page) {
  await button(page, "Отключить автопродление").click();
  await page
    .getByRole("status")
    .filter({ hasText: "Автопродление отключено." })
    .waitFor();
}

export async function readRenewal(page) {
  await page.getByText("Продление отключено", { exact: true }).waitFor();
  return button(page, "Отключить автопродление").isVisible();
}

export async function playLesson(page, article, lesson) {
  await visit(page, "/ru/blog");
  await link(page, article).click();
  await button(page, "Воспроизвести " + lesson).click();
  const video = page.getByLabel(lesson, { exact: true });
  await video.waitFor();
  await page.waitForFunction(
    (element) => element.currentTime > 0 && element.videoWidth > 0,
    await video.elementHandle(),
    { timeout: 15000 },
  );
  return video.evaluate((element) => element.currentTime);
}

export async function publish(page, { title, introduction, attachment }) {
  await visit(page, "/ru/rbac/subjects/publications");
  await link(page, "Новая статья").click();
  await button(page, "Доступ к статье").click();
  await page.getByRole("radio", { name: "Закрытое продолжение" }).click();
  await page.keyboard.press("Escape");
  await page
    .getByRole("textbox", { name: "Заголовок", exact: true })
    .fill(title);
  const editor = page.getByRole("textbox", { name: "Введение", exact: true });
  await editor.click();
  await page.keyboard.insertText(introduction);
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    button(page, "Выбрать вложения").click(),
  ]);
  await picker.setFiles(attachment);
  await button(page, "Опубликовать статью").click();
  await page.waitForURL("**/edit/*");
  const article = link(page, "Открыть статью");
  const path = await article.getAttribute("href");
  await article.click();
  await page.waitForURL(path);
  return path;
}

async function openAttachment(page, name) {
  await button(page, "Открыть " + name).click();
  return page.getByRole("dialog");
}

async function downloadAttachment(page, dialog) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(dialog, "Скачать").click(),
  ]);
  return download;
}

export async function saveAttachment(page, name) {
  const dialog = await openAttachment(page, name);
  return downloadAttachment(page, dialog);
}

export async function saveChatAttachment(page, name) {
  const dialog = await openAttachment(page, name);
  const text = dialog.locator("pre");
  await text.waitFor();
  const preview = await text.innerText();
  return { preview, download: await downloadAttachment(page, dialog) };
}

export async function removePublication(page, title) {
  await visit(page, "/ru/rbac/subjects/publications");
  await button(page, "Удалить статью · " + title).click();
  await button(page.getByRole("alertdialog"), "Удалить статью").click();
  await page
    .getByText("У этого профиля пока нет публикаций.", { exact: true })
    .waitFor();
}

export * from "../chat-history-steps.mjs";
export * from "../sign-out-steps.mjs";
export * from "../change-password-steps.mjs";
export * from "../profile-avatar-steps.mjs";
export * from "../switch-account-steps.mjs";
