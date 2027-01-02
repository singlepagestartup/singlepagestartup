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

export async function offer(page) {
  const product = await link(
    page,
    /^Пополнение счёта в рублях(?: и долларах)?$/,
  ).innerText();
  return { product, bank: "Демо-банк обложек" };
}

export async function addDeposit(page, { product, bank }, rub) {
  const card = page.getByRole("article").filter({ has: link(page, product) });
  await card.getByRole("textbox", { name: /^Сумма/ }).waitFor();
  await choose(page, card, "Валюта", "RUB");
  const amount = card.getByRole("textbox", { name: "Сумма, ₽" });
  await amount.fill(rub);
  await amount.blur();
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
  await visit(page, "/ru/rbac/subjects/billing-module/wallets");
  await button(page, "Создать счёт").waitFor();
  await page
    .getByRole("link")
    .filter({ hasText: title })
    .filter({ hasText: bank })
    .waitFor();
  return page
    .getByRole("main")
    .getByRole("link")
    .filter({ hasText: bank })
    .count();
}

export async function checkout(page, cart, { title, email, comment }) {
  await cart
    .getByRole("combobox", { name: "Счёт для зачисления", exact: true })
    .click();
  await page
    .getByRole("option")
    .filter({ hasText: title + " ·· " })
    .click();
  await choose(page, cart, "Способ оплаты", "Тестовая оплата (dummy)");
  await cart.getByLabel("Email для чека").fill(email);
  await cart.getByText("Добавить комментарий", { exact: true }).click();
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
    price: "12,5 ₽",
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

async function writeSection(page, label, content) {
  const editor = page.getByRole("textbox", { name: label, exact: true });
  await editor.click();
  await page.keyboard.insertText(content);
}

async function insertPublicVideo(page) {
  // Record two frames in Chromium so the fixture uses a codec the reader can play.
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    const data = new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => resolve(event.data);
      recorder.onerror = reject;
    });
    recorder.start();
    for (const color of ["navy", "teal"]) {
      context.fillStyle = color;
      context.fillRect(0, 0, canvas.width, canvas.height);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
    return Array.from(new Uint8Array(await (await data).arrayBuffer()));
  });
  await page.keyboard.press("Enter");
  await page.keyboard.press("/");
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("option", { name: "Видео", exact: true }).click(),
  ]);
  await picker.setFiles({
    name: "introduction.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(bytes),
  });
  await page.getByRole("group", { name: "Видео 2" }).waitFor();
}

async function insertCarousel(page) {
  const { default: sharp } = await import("sharp");
  const photos = await Promise.all(
    ["png", "avif"].map(async (format, index) => ({
      name: "slide." + format,
      mimeType: "image/" + format,
      buffer: await sharp({
        create: {
          width: 96 + index * 32,
          height: 64,
          channels: 3,
          background: index ? "coral" : "teal",
        },
      })
        .toFormat(format)
        .toBuffer(),
    })),
  );
  await addSection(page, "Карусель фото", photos);
}

async function insertPublicCarousel(page) {
  await insertCarousel(page);
  const gallery = page.getByRole("region", {
    name: "Карусель фото",
    exact: true,
  });
  await button(gallery, "Следующий слайд").click();
  await button(gallery, "Переместить слайд влево").click();
  await gallery.locator("img").waitFor();
}

export async function readIntroductionCarousel(page) {
  const gallery = page
    .getByRole("main")
    .getByRole("region", { name: "Карусель фото", exact: true });
  const read = async (n) => {
    const photo = gallery
      .getByRole("group", { name: "Слайд " + n + " из 2", exact: true })
      .locator("img");
    await photo.scrollIntoViewIfNeeded();
    return photo.evaluate(async (img) => {
      await img.decode();
      return {
        width: img.naturalWidth,
        id: img.closest('[data-model="file"]').getAttribute("data-id"),
      };
    });
  };
  const first = await read(1);
  await button(gallery, "Следующий слайд").click();
  return [first, await read(2)];
}

export async function playIntroduction(page) {
  const video = page.getByRole("main").locator("video").first();
  await video.waitFor();
  return video.evaluate(async (element) => {
    element.muted = true;
    await element.play();
    await new Promise((resolve, reject) => {
      element.addEventListener("timeupdate", resolve, { once: true });
      element.addEventListener("error", reject, { once: true });
    });
    element.pause();
    return {
      src: element.currentSrc,
      time: element.currentTime,
      controls: element.controls,
    };
  });
}

async function addSection(page, type, upload) {
  await page
    .getByRole("dialog", { name: "Тип блока" })
    .waitFor({ state: "hidden" });
  await button(page, "Добавить раздел").click();
  if (!upload) return button(page, type).click();
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    button(page, type).click(),
  ]);
  await picker.setFiles(upload);
}

export async function openPublicationEditor(page, title) {
  await visit(page, "/ru/rbac/subjects/publications");
  await link(page, "Новая статья").click();
  await page
    .getByRole("textbox", { name: "Текст статьи", exact: true })
    .waitFor();
  await page
    .getByRole("textbox", { name: "Заголовок", exact: true })
    .fill(title);
}

export async function selectPublicationStatus(page, name) {
  const option = page
    .getByRole("radiogroup", { name: "Статус статьи" })
    .getByRole("radio", { name, exact: true });
  await option.focus();
  await option.press("Space");
}

async function saveAndReopen(page) {
  await button(page, "Сохранить изменения").click();
  await page.getByText("Изменения сохранены.", { exact: true }).waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
}

export async function publishIllustratedArticle(page, title, slug, photo) {
  await openPublicationEditor(page, title);
  await writeSection(
    page,
    "Вступление для всех читателей",
    "Открытое вступление",
  );
  await writeSection(page, "Текст статьи", "Первый абзац");
  await addSection(page, "Фото", photo);
  await page
    .getByRole("textbox", { name: "Описание фото" })
    .fill("Летнее утро");
  await addSection(page, "Текст");
  await writeSection(page, "Текст 3", "Конец статьи");
  await page.getByRole("textbox", { name: "Адрес статьи" }).fill(slug);
  await page
    .getByRole("textbox", { name: "Метаописание" })
    .fill("Лето в городе");
  await page
    .getByLabel("Выбрать обложку")
    .setInputFiles({ ...photo, name: "cover.png" });
  await page.getByRole("button", { name: "Убрать обложку" }).waitFor();
  await button(page, "Опубликовать статью").click();
  await page.waitForURL("**/edit/*");
  await page.reload({ waitUntil: "domcontentloaded" });
  await link(page, "Открыть статью").waitFor();
}

function articlePhoto(page, position) {
  return page.getByRole("group", {
    name: "Фотография " + position,
    exact: true,
  });
}

export async function appendArticlePhotos(page, photos) {
  await articlePhoto(page, 1).waitFor();
  const existing = await page
    .getByRole("group", { name: /^Фотография [0-9]+$/ })
    .count();
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    button(page, "Добавить фото").click(),
  ]);
  await picker.setFiles(photos.map(({ file }) => file));
  for (const [index, { caption }] of photos.entries()) {
    await articlePhoto(page, existing + index + 1)
      .getByRole("textbox", { name: "Описание фото" })
      .fill(caption);
  }
  await saveAndReopen(page);
}

export async function replaceArticlePhoto(page, position, file) {
  const row = articlePhoto(page, position);
  const image = row.locator("img");
  await image.hover();
  const replace = row.getByRole("button", { name: /Заменить файл/ });
  await replace.waitFor();
  const imageBounds = await image.boundingBox();
  const actionBounds = await replace.boundingBox();
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    replace.click(),
  ]);
  await picker.setFiles(file);
  await saveAndReopen(page);
  return { imageBounds, actionBounds };
}

export async function removeArticlePhoto(page, position) {
  const row = articlePhoto(page, position);
  await button(row, "Удалить файл").click();
  await saveAndReopen(page);
}

export async function readArticlePhotos(page) {
  const figures = page.locator(
    'main figure[data-relation="widgets-to-file-storage-module-files"]',
  );
  await figures.first().waitFor();
  for (const figure of await figures.all()) {
    const image = figure.locator("img");
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((node) => node.decode());
  }
  // Measure every row after lazy loading, with a single scroll position.
  return figures.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { y, height } = node.getBoundingClientRect();
      return {
        caption: node.querySelector("figcaption")?.innerText,
        width: node.querySelector("img").naturalWidth,
        bounds: { y, height },
        widgetId: node.closest('[data-model="widget"]')?.dataset.id,
        relationId: node.dataset.id,
      };
    }),
  );
}

export async function translateIllustratedArticle(page, title, slug) {
  const english = (name) =>
    page
      .getByRole("radiogroup", { name, exact: true })
      .getByRole("radio", { name: "Английский" })
      .click();
  await english("Язык заголовка и описания");
  await page
    .getByRole("textbox", { name: "Заголовок", exact: true })
    .fill(title);
  await writeSection(
    page,
    "Вступление для всех читателей",
    "Public introduction",
  );
  await english("Язык блока 1");
  await writeSection(page, "Текст статьи", "First paragraph");
  await english("Язык блока 2");
  await page
    .getByRole("textbox", { name: "Описание фото" })
    .fill("Summer morning");
  await english("Язык блока 3");
  await writeSection(page, "Текст 3", "End of the article");
  await english("Язык SEO");
  await page
    .getByRole("textbox", { name: "Метаописание" })
    .fill("Summer in the city");
  await page.getByRole("textbox", { name: "Адрес статьи" }).fill(slug);
  await saveAndReopen(page);
}

export async function deleteFromEditor(page, title) {
  await button(page, "Удалить статью · " + title).click();
  await button(page.getByRole("alertdialog"), "Удалить статью").click();
  await page
    .getByText("У этого профиля пока нет публикаций.", { exact: true })
    .waitFor();
}

export async function publishHeadings(page, title, headings, paragraphs) {
  await openPublicationEditor(page, title);
  await writeSection(
    page,
    "Вступление для всех читателей",
    "Открытое вступление",
  );
  const editor = page.getByRole("textbox", {
    name: "Текст статьи",
    exact: true,
  });
  await editor.click();
  for (const { level, name } of headings) {
    await page.keyboard.press("/");
    await page
      .getByRole("option", { name: "Заголовок H" + level, exact: true })
      .click();
    await page.keyboard.insertText(name);
    await editor.getByRole("heading", { name, level, exact: true }).waitFor();
    await page.keyboard.press("Enter");
  }
  async function writeParagraphs() {
    for (const paragraph of paragraphs) {
      if (paragraph) await page.keyboard.insertText(paragraph);
      await page.keyboard.press("Enter");
    }
  }
  await writeParagraphs();
  await addSection(page, "Текст");
  await writeSection(page, "Текст 2", "Отдельный блок");
  await addSection(page, "Текст");
  await page.getByRole("textbox", { name: "Текст 3", exact: true }).click();
  await page.keyboard.press("/");
  await page.getByRole("option", { name: "Заголовок H3", exact: true }).click();
  await page.keyboard.insertText("Закрытая глава");
  await page.keyboard.press("Enter");
  await writeParagraphs();
  await button(page, "Закрыть блок 3").click();
  await button(page, "Открыть блок для всех 3").waitFor();
  await button(page, "Опубликовать статью").click();
  await page.waitForURL("**/edit/*");
  await page.reload({ waitUntil: "domcontentloaded" });
  await editor.waitFor();
  await saveAndReopen(page);
  return link(page, "Открыть статью").getAttribute("href");
}

export async function previewCarousels(page) {
  await openPublicationEditor(page, "Две карусели");
  await writeSection(page, "Текст статьи", "Сравнение фотографий");
  await insertCarousel(page);
  await button(page, "Закрыть блок 2").waitFor();
  await insertCarousel(page);
  await button(page, "Закрыть блок 3").click();
  await button(page, "Открыть блок для всех 3").waitFor();
  await button(page, "Предпросмотр").click();
  await page.getByRole("tab", { name: "С доступом" }).waitFor();
  return page.getByRole("region", { name: "Карусель фото", exact: true });
}

export async function browseSlides(gallery) {
  const readSlide = async (position) => {
    await gallery.getByText(position + " / 2", { exact: true }).waitFor();
    const photo = gallery.locator("img");
    await photo.scrollIntoViewIfNeeded();
    return photo.evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    });
  };
  const first = await readSlide(1);
  await button(gallery, "Следующий слайд").click();
  const second = await readSlide(2);
  await button(gallery, "Предыдущий слайд").click();
  return [first, second, await readSlide(1)];
}

export async function publish(
  page,
  { title, introduction, attachment, sections },
) {
  await openPublicationEditor(page, title);
  await writeSection(
    page,
    "Вступление для всех читателей",
    "Открытое вступление",
  );
  const editor = page.getByRole("textbox", {
    name: "Текст статьи",
    exact: true,
  });
  await editor.click();
  const prompt = page.getByText("Фото, видео и другие блоки по /", {
    exact: true,
  });
  for (const [label, tag] of [
    ["Маркированный список", "ul"],
    ["Нумерованный список", "ol"],
  ]) {
    await page.keyboard.press("/");
    await page.getByRole("option", { name: label, exact: true }).click();
    await editor.locator(tag + " li").waitFor();
    await prompt.waitFor({ state: "hidden" });
    await page.keyboard.press("Enter");
    await prompt.waitFor();
  }
  await page.keyboard.press("/");
  await page.getByRole("option", { name: "Заголовок H3", exact: true }).click();
  await page.keyboard.insertText(introduction);
  const heading = editor.locator("h3");
  await heading.selectText();
  await button(page, "Ссылка").click();
  await page
    .getByPlaceholder("https://", { exact: true })
    .fill("https://example.org/");
  await button(page, "Применить ссылку").click();
  await page.mouse.move(0, 0);
  const editorLink = await readHeadingLink(heading);
  await heading.selectText();
  await page.keyboard.press("ArrowRight");
  await insertPublicVideo(page);
  await insertPublicCarousel(page);
  await addSection(page, "Файл для скачивания", {
    ...attachment,
    name: "public.avif",
  });
  await addSection(page, "Текст");
  await writeSection(page, "Текст 5", sections[2]);
  await button(page, "Закрыть блок 5").click();
  await addSection(page, "Текст");
  await writeSection(page, "Текст 6", sections[0]);
  await addSection(page, "Файл для скачивания", attachment);
  await button(page, "Открыть блок для всех 7").waitFor();
  await button(page, "Опубликовать статью").click();
  await page.waitForURL("**/edit/*");
  await button(page, "Поднять раздел 6").click();
  await button(page, "Добавить раздел после раздела 5").click();
  await button(page, "Текст").click();
  await writeSection(page, "Текст 6", sections[1]);
  await page.keyboard.press("Enter");
  await page.keyboard.press("/");
  const [photo] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("option", { name: "Фото", exact: true }).click(),
  ]);
  await photo.setFiles({ ...attachment, name: "inline-" + attachment.name });
  const inline = page.getByRole("group", { name: "Фото 7", exact: true });
  await inline
    .getByRole("textbox", { name: "Описание фото" })
    .fill("Закрытая подпись");
  await inline
    .getByRole("button", { name: "Открыть inline-" + attachment.name })
    .waitFor();
  await page
    .getByRole("dialog", { name: "Тип блока" })
    .waitFor({ state: "hidden" });
  await button(page, "Добавить раздел после раздела 7").click();
  await button(page, "Разделитель").click();
  await addSection(page, "Текст");
  await writeSection(page, "Текст 11", "Послесловие");
  await saveAndReopen(page);
  await button(page, "Открыть блок для всех 11").click();
  await saveAndReopen(page);
  await button(page, "Закрыть блок 11").waitFor();
  await page
    .getByRole("group", { name: "Видео 2", exact: true })
    .locator("video")
    .waitFor();
  await inline.scrollIntoViewIfNeeded();
  await inline.locator("img").waitFor();
  await page
    .getByRole("group", { name: "Разделитель 8", exact: true })
    .getByRole("separator")
    .waitFor();
  const article = link(page, "Открыть статью");
  const path = await article.getAttribute("href");
  await article.click();
  await page.waitForURL(path);
  return { path, editorLink };
}

export async function readHeadingLink(heading) {
  return heading.locator("a").evaluate((link) => {
    const style = getComputedStyle(link);
    const parent = getComputedStyle(link.closest("h3"));
    return {
      weight: Number(style.fontWeight),
      headingWeight: Number(parent.fontWeight),
      decoration: style.textDecorationLine,
    };
  });
}

export async function readPublicationMetadata(page) {
  await page
    .locator('meta[property="og:title"]')
    .waitFor({ state: "attached" });
  return {
    title: await page.title(),
    descriptions: await page
      .locator(
        'meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]',
      )
      .evaluateAll((tags) => tags.map((tag) => tag.content).filter(Boolean)),
  };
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
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Скачать " + name).click(),
  ]);
  return download;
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
