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
 * BDD Scenario: структура статьи после публикации.
 * Given: автор создаёт статью и выбирает четыре уровня заголовков через /.
 * When: автор заново открывает редактор, а гость читает статью на телефоне.
 * Then: все заголовки сохраняют уровень и порядок, текст помещается на экране.
 */
test("publication.headings · Гость видит уровни H2–H5, выбранные автором", async () => {
  const author = await visitors.arrive();
  await register(author.page, visitors.servers, visitors.account());
  const title = "Заголовки " + randomUUID().slice(0, 8);
  const headings = ["Город", "Улица", "Дом", "Квартира"].map((name, index) => ({
    name,
    level: index + 2,
  }));
  try {
    const path = await steps.publishHeadings(author.page, title, headings);
    const guest = await visitors.arrive();
    await guest.page.setViewportSize({ width: 390, height: 844 });
    await visit(guest.page, path);
    for (const page of [author.page, guest.page]) {
      const positions = [];
      for (const { name, level } of headings) {
        const heading = page.getByRole("heading", { name, level, exact: true });
        await heading.waitFor();
        positions.push((await heading.boundingBox()).y);
      }
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    }
    expect(
      await guest.page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  } finally {
    await cleanPublication(author.id, title);
  }
}, 150000);

/**
 * BDD Scenario: доступ читателя к отдельной карусели.
 * Given: автор добавил две одинаковые карусели и закрыл только вторую.
 * When: в предпросмотре автор меняет аудиторию и листает слайды.
 * Then: гость видит одну карусель и замок, читатель с доступом листает обе.
 */
test("publication.carousel-preview · Вторая карусель доступна только выбранной аудитории", async () => {
  const { page } = await visitors.arrive();
  await register(page, visitors.servers, visitors.account());
  const galleries = await steps.previewCarousels(page);
  await galleries.nth(1).waitFor();
  for (const gallery of [galleries.first(), galleries.last()]) {
    expect(await steps.browseSlides(gallery)).toEqual([96, 128, 96]);
  }
  const locked = page.getByText("Закрытые материалы", { exact: true });
  await page.getByRole("tab", { name: "Гость" }).click();
  await locked.waitFor();
  expect(await galleries.count()).toBe(1);
  expect(await steps.browseSlides(galleries)).toEqual([96, 128, 96]);
  await page.getByRole("tab", { name: "С доступом" }).click();
  await galleries.nth(1).waitFor();
  expect(await locked.count()).toBe(0);
  expect(await galleries.count()).toBe(2);
}, 150000);

/**
 * BDD Scenario: открытая статья с закрытым вложением.
 * Given: новый автор публикует введение с видео и каруселью без подзаголовка и добавляет файл только для владельца.
 * When: автор меняет порядок разделов, вставляет текст, фото через / и разделитель через +.
 * Гость открывает статью и прямую ссылку до и после регистрации.
 * Then: после перезагрузки автор видит все три раздела в заданном порядке и получает исходный файл.
 * Гость смотрит видео во введении и листает фотографии в заданном автором порядке. Описания для поиска и соцсетей пустые.
 * После удаления публикации файл недоступен и автору.
 */
test("publication.private-file · Автор скачивает вложение, гость видит открытые блоки до и после закрытых", async () => {
  const author = await visitors.arrive();
  const page = author.page;
  await register(page, visitors.servers, visitors.account());
  const marker = randomUUID();
  const title = "Заметка " + marker;
  const introduction = "Введение " + marker;
  const sections = ["Начало", "Середина", "Конец"].map(
    (label) => label + " " + marker,
  );
  const attachment = {
    name: "private-" + marker + ".png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  };
  try {
    const { path, editorLink } = await steps.publish(page, {
      title,
      introduction,
      attachment,
      sections,
    });
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    await page
      .getByRole("heading", { name: introduction, level: 3, exact: true })
      .waitFor();
    const continuation = page.getByText(
      new RegExp("^(Начало|Середина|Конец) " + marker + "$"),
    );
    await continuation.nth(2).waitFor();
    expect(await continuation.allTextContents()).toEqual(sections);
    const inline = { name: "Открыть inline-" + attachment.name, exact: true };
    const photo = page.getByRole("button", inline);
    await photo.scrollIntoViewIfNeeded();
    await photo.locator("img").waitFor();
    await page.locator("[data-article-reader] hr").waitFor();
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
    const heading = guest.page.getByRole("heading", {
      name: introduction,
      level: 3,
      exact: true,
    });
    await heading.waitFor();
    for (const style of [editorLink, await steps.readHeadingLink(heading)]) {
      expect(style.weight).toBeGreaterThanOrEqual(600);
      expect(style.weight).toBe(style.headingWeight);
      expect(style.decoration).toBe("none");
    }
    const slides = await steps.readIntroductionCarousel(guest.page);
    expect(slides.map((slide) => slide.width)).toEqual([128, 96]);
    const video = await steps.playIntroduction(guest.page);
    expect(video.time).toBeGreaterThan(0);
    expect(video.controls).toBe(true);
    const fragment = await guest.page.request.get(video.src, {
      headers: { Range: "bytes=0-15" },
    });
    expect(fragment.status()).toBe(206);
    expect(fragment.headers()["content-range"]).toMatch(/^bytes 0-15\/\d+$/);
    expect((await fragment.body()).length).toBe(16);
    const locks = guest.page.getByText("Закрытые материалы", { exact: true });
    await locks.nth(5).waitFor();
    await guest.page.getByText("Послесловие", { exact: true }).waitFor();
    const shared = await steps.saveAttachment(guest.page, "public.png");
    expect(shared.suggestedFilename()).toBe("public.png");
    expect(await Bun.file(await shared.path()).bytes()).toEqual(
      new Uint8Array(attachment.buffer),
    );
    expect(await guest.page.getByRole("button", inline).count()).toBe(0);
    const guestText = await guest.page.locator("body").innerText();
    for (const section of sections) expect(guestText).not.toContain(section);
    const metadata = await steps.readPublicationMetadata(guest.page);
    expect(metadata.title).toContain(title);
    expect(metadata.descriptions).toEqual([]);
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
    const removedVideo = await guest.page.request.get(video.src, {
      headers: { Range: "bytes=0-15" },
    });
    expect(removedVideo.status()).toBe(404);
    for (const slide of slides)
      expect((await guest.page.request.get(slide.src)).status()).toBe(404);
    const denied = await readFile(page);
    expect([403, 404]).toContain(denied.status);
    expect(denied.bytes).toBe(0);
    expect(denied.filename).toBeNull();
  } finally {
    await cleanPublication(author.id, title, attachment.name, [
      ...sections,
      "Послесловие",
    ]);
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
