/**
 * BDD Suite: публикации в Chromium.
 * Given: гость читает открытое введение статьи с платным продолжением.
 * When: он выбирает подписку и возвращается в корзину после перезагрузки.
 * Then: сохраняются предложение автора, одна единица, валюта и итог за месяц.
 */
import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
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
 * Given an unfinished article with a custom address,
 * when its author saves a draft, reopens it, publishes it and withdraws it,
 * then the author and guest see it in the public feed and total only while published.
 */
test("publication.draft · Автор возвращается к черновику, публикует статью и снимает её с публикации", async () => {
  const author = await visitors.arrive();
  const { page } = author;
  await register(page, visitors.servers, visitors.account());
  const slug = "draft-" + randomUUID();
  const title = "SPS " + slug;
  const path = "/ru/blog/articles/" + slug;
  const open = page.getByRole("link", { name: "Открыть статью", exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const guest = await visitors.arrive();
  const checkFeed = async (reader, visible) => {
    const feed = await reader.context().newPage();
    try {
      await visit(feed, "/ru/blog");
      const pages = feed.getByRole("navigation", { name: "Страницы статей" });
      await pages.waitFor();
      const card = feed.getByRole("link", { name: title, exact: true });
      if (visible) await card.waitFor();
      expect(await card.count()).toBe(visible ? 1 : 0);
      const total = Number(
        (await pages.innerText()).split("·").at(-1).trim().split(/\s/)[0],
      );
      expect(Number.isInteger(total)).toBe(true);
      return total;
    } finally {
      await feed.close();
    }
  };
  const initial = await checkFeed(page, false);
  const checkBothFeeds = async (visible) => {
    for (const reader of [page, guest.page]) {
      expect(await checkFeed(reader, visible)).toBe(initial + Number(visible));
    }
  };
  const checkHidden = async (id) => {
    await checkBothFeeds(false);
    const response = await guest.page.goto(path, {
      waitUntil: "domcontentloaded",
    });
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain(title);
    const record = await guest.page.request.get(
      visitors.servers.api + "/api/blog/articles/" + id,
    );
    expect([403, 404]).toContain(record.status());
    expect(await record.text()).not.toContain(title);
  };
  try {
    await steps.openPublicationEditor(page, title);
    await page.getByRole("textbox", { name: "Адрес статьи" }).fill(slug);
    await steps.selectPublicationStatus(page, "Черновик");
    await button("Сохранить черновик").click();
    await page.waitForURL("**/edit/*");
    const id = new URL(page.url()).pathname.split("/").at(-1);
    await visit(page, "/ru/rbac/subjects/publications");
    const entry = page.getByRole("link").filter({ hasText: title });
    await entry.waitFor();
    expect(await entry.innerText()).toContain("Черновик");
    await entry.click();
    await button("Сохранить черновик").waitFor();
    expect(
      await page.getByRole("radio", { name: "Черновик" }).isChecked(),
    ).toBe(true);
    expect(await open.count()).toBe(0);
    await checkHidden(id);
    const body = page.getByRole("textbox", {
      name: "Текст статьи",
      exact: true,
    });
    await page
      .getByRole("textbox", { name: "Вступление для всех читателей" })
      .click();
    await page.keyboard.insertText("Вступление к готовой статье");
    await body.click();
    await page.keyboard.insertText("Готовая версия статьи");
    await page
      .getByRole("radiogroup", { name: "Статус статьи" })
      .getByText("Опубликована", { exact: true })
      .click();
    const articleWrites = [];
    const collect = (request) => {
      if (
        request.method() === "PATCH" &&
        new URL(request.url()).pathname.endsWith("/blog-module/articles/" + id)
      )
        articleWrites.push(request.postDataJSON().data);
    };
    page.on("request", collect);
    await button("Опубликовать статью").click();
    await open.waitFor();
    page.off("request", collect);
    expect(articleWrites).toEqual([
      expect.objectContaining({
        status: "published",
        description: expect.objectContaining({
          ru: expect.stringContaining("Вступление к готовой статье"),
        }),
      }),
    ]);
    expect(await open.getAttribute("href")).toBe(path);
    await checkBothFeeds(true);
    await visit(guest.page, path);
    await guest.page
      .getByText("Готовая версия статьи", { exact: true })
      .waitFor();
    await steps.selectPublicationStatus(page, "Черновик");
    await button("Сохранить черновик").click();
    await open.waitFor({ state: "detached" });
    await checkHidden(id);
    const remove = button("Удалить статью · " + title);
    await remove.hover();
    const [red, green, blue] = await remove.evaluate(async (node) => {
      await Promise.all(
        node.getAnimations().map((animation) => animation.finished),
      );
      // Composite the hover colour over the white card, including alpha.
      const canvas = document.createElement("canvas").getContext("2d");
      canvas.fillStyle = "white";
      canvas.fillRect(0, 0, 1, 1);
      canvas.fillStyle = getComputedStyle(node).backgroundColor;
      canvas.fillRect(0, 0, 1, 1);
      return Array.from(canvas.getImageData(0, 0, 1, 1).data);
    });
    expect(red).toBeGreaterThan(Math.max(green, blue) + 10);
    expect(Math.min(green, blue)).toBeGreaterThan(190);
    await steps.deleteFromEditor(page, title);
  } finally {
    await cleanPublication(author.id, title);
  }
}, 150000);

/**
 * BDD Scenario: Share a published English article from the Russian storefront.
 * Given an author with an AVIF in a public section, and a guest who has already opened the link,
 * when the author sets search fields and uses the same photo for the cover,
 * then both locale URLs expose the new metadata, and the original photo stays in its section.
 */
test("publication.seo · Гость видит SEO английской статьи и обложку из её виджета на обоих языках", async () => {
  const author = await visitors.arrive();
  await register(author.page, visitors.servers, visitors.account());
  const cookie = (await author.page.context().cookies()).find(
    ({ name }) => name === "rbac.subject.jwt",
  );
  if (!cookie) throw new Error("Missing registered author session");
  const owner = {
    host: visitors.servers.api,
    id: author.id,
    options: { headers: { Authorization: "Bearer " + cookie.value } },
  };
  const { profiles } = await rbacModuleSubjectApi.articleWorkspace(owner);
  const scope = { ...owner, socialModuleProfileId: profiles[0].id };
  const requestId = randomUUID();
  const heading = "Article " + requestId;
  const name = requestId + ".avif";
  const bytes = readFileSync(
    new URL(
      "../store-service/fixtures/request-insights-slow-request.avif",
      import.meta.url,
    ),
  );
  const description = {
    en: JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Build times" }] },
      ],
    }),
  };
  try {
    const article = await rbacModuleSubjectApi.createArticle({
      ...scope,
      data: { requestId, title: { en: heading }, description },
    });
    const target = { ...scope, articleId: article.id };
    const uploaded = await rbacModuleSubjectApi.uploadArticleFile({
      ...target,
      data: {
        orderIndex: 0,
        purpose: "material",
        file: new File([bytes], name, { type: "image/avif" }),
      },
    });
    const fileStorageModuleFileId = uploaded.privateFiles[0].id;
    const source = { fileStorageModuleFileId };
    const { widgets } = await rbacModuleSubjectApi.createArticleWidget({
      ...target,
      data: {
        visibility: "public",
        orderIndex: 0,
        title: { en: "Faster builds" },
        description,
        material: { kind: "media", items: [source] },
      },
    });
    const setCover = () =>
      rbacModuleSubjectApi.updateArticleCover({ ...target, data: source });
    await expect(setCover()).rejects.toMatchObject({ status: 404 });
    await rbacModuleSubjectApi.updateArticle({
      ...target,
      data: { status: "published" },
    });
    const guest = await visitors.arrive();
    const path = "/blog/articles/" + article.slug;
    await visit(guest.page, "/ru" + path);
    expect((await steps.readPublicationMetadata(guest.page)).title).toContain(
      heading,
    );
    const title = "Search title " + requestId.slice(0, 8);
    const summary = "Learn how to migrate from webpack to Turbopack.";
    await rbacModuleSubjectApi.updateArticle({
      ...target,
      data: { seo: { title: { en: title }, description: { en: summary } } },
    });
    const result = await setCover();
    expect(result.cover).toContain("/publication-images/");
    expect((await setCover()).cover).toBe(result.cover);
    expect(
      (await rbacModuleSubjectApi.articleWorkspace(target)).article.widgets,
    ).toEqual(widgets);
    for (const locale of ["ru", "en"]) {
      await visit(guest.page, "/" + locale + path);
      const meta = await steps.readPublicationMetadata(guest.page);
      expect(meta.title).toContain(title);
      expect(meta.descriptions).toEqual([summary, summary, summary]);
      for (const selector of [
        'meta[property="og:title"]',
        'meta[name="twitter:title"]',
      ])
        expect(
          await guest.page.locator(selector).getAttribute("content"),
        ).toContain(title);
      for (const selector of [
        'meta[property="og:image"]',
        'meta[name="twitter:image"]',
      ]) {
        const url = new URL(
          await guest.page.locator(selector).getAttribute("content"),
        );
        expect(url.pathname).toBe(result.cover);
      }
      const picture = guest.page
        .locator('main img[src*="' + result.cover + '"]')
        .first();
      await picture.scrollIntoViewIfNeeded();
      expect(
        await picture.evaluate(async (image) => {
          await image.decode();
          return image.naturalWidth;
        }),
      ).toBe(1954);
    }
    await rbacModuleSubjectApi.updateArticleWidgetVisibility({
      ...target,
      placementId: widgets[0].placementId,
      data: { visibility: "private" },
    });
    await expect(setCover()).rejects.toMatchObject({ status: 404 });
    expect(
      (await guest.page.request.get(visitors.servers.api + result.cover)).ok(),
    ).toBe(true);
  } finally {
    await cleanPublication(author.id, heading, name);
  }
}, 150000);

async function articleLayout(first) {
  return first.evaluate((element) => {
    const content = element.parentElement;
    const card = content.parentElement.getBoundingClientRect();
    const start = content.firstElementChild.getBoundingClientRect();
    const end = content.lastElementChild.getBoundingClientRect();
    return {
      x: card.x,
      width: card.width,
      top: start.top - card.top,
      bottom: card.bottom - end.bottom,
    };
  });
}

/**
 * BDD Scenario: несколько фотографий в одном блоке.
 * Given: в опубликованной статье уже есть фотография с подписью.
 * When: автор добавляет ещё две за один раз, заменяет среднюю и затем удаляет её.
 * Then: гость видит снимки в колонку, каждый со своей подписью и в заданном порядке.
 */
test("publication.photos · Автор управляет отдельными фотографиями одного блока", async () => {
  const author = await visitors.arrive();
  const { page } = author;
  await register(page, visitors.servers, visitors.account());
  const slug = "photos-" + randomUUID();
  const title = "SPS " + slug;
  const { default: sharp } = await import("sharp");
  const photo = async (width, background) => ({
    name: width + ".png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width, height: 90, channels: 3, background },
    })
      .png()
      .toBuffer(),
  });
  const guest = await visitors.arrive();
  const read = async () => {
    await visit(guest.page, "/ru/blog/articles/" + slug);
    const photos = await steps.readArticlePhotos(guest.page);
    expect(photos[0].widgetId).toBeTruthy();
    expect(
      photos.every(({ widgetId }) => widgetId === photos[0].widgetId),
    ).toBe(true);
    const ids = photos.map(({ relationId }) => relationId);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(photos.length);
    for (const [index, { bounds }] of photos.entries()) {
      if (index === 0) continue;
      const previous = photos[index - 1].bounds;
      expect(bounds.y).toBeGreaterThanOrEqual(previous.y + previous.height);
    }
    return photos.map(({ caption, width }) => [caption, width]);
  };
  try {
    await steps.publishIllustratedArticle(
      page,
      title,
      slug,
      await photo(180, "coral"),
    );
    await steps.appendArticlePhotos(page, [
      { file: await photo(240, "teal"), caption: "Полдень" },
      { file: await photo(300, "navy"), caption: "Вечер" },
    ]);
    const first = ["Летнее утро", 180];
    const last = ["Вечер", 300];
    expect(await read()).toEqual([first, ["Полдень", 240], last]);
    const { imageBounds, actionBounds } = await steps.replaceArticlePhoto(
      page,
      2,
      await photo(260, "gold"),
    );
    expect(actionBounds.x).toBeGreaterThan(
      imageBounds.x + imageBounds.width / 2,
    );
    expect(actionBounds.x + actionBounds.width).toBeLessThanOrEqual(
      imageBounds.x + imageBounds.width,
    );
    expect(actionBounds.y).toBeGreaterThanOrEqual(imageBounds.y);
    expect(actionBounds.y + actionBounds.height).toBeLessThan(
      imageBounds.y + imageBounds.height / 2,
    );
    expect(await read()).toEqual([first, ["Полдень", 260], last]);
    await page.setViewportSize({ width: 390, height: 844 });
    await steps.removeArticlePhoto(page, 2);
    expect(await read()).toEqual([first, last]);
  } finally {
    await cleanPublication(author.id, title);
  }
}, 150000);

/**
 * BDD Scenario: two translations share the article and its media.
 * Given a Russian article with two text blocks and a photo.
 * When the author translates each block and its SEO fields independently and changes the URL.
 * Then the link preview follows the draft and each reader sees their own text, caption and metadata with the same photo.
 */
test("publication.translations · Автор переводит блоки и подпись, меняет адрес и удаляет статью", async () => {
  const author = await visitors.arrive();
  const { page } = author;
  await register(page, visitors.servers, visitors.account());
  const slug = "summer-" + randomUUID();
  const title = "SPS " + slug;
  const { default: sharp } = await import("sharp");
  const photo = {
    name: "morning.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 180, height: 90, channels: 3, background: "coral" },
    })
      .png()
      .toBuffer(),
  };
  const controls = page.getByRole("complementary", {
    name: "Управление статьёй",
  });
  const open = controls.getByRole("link", {
    name: "Открыть статью",
    exact: true,
  });
  const readCaption = async (reader, caption) => {
    const figure = reader.locator("figure").filter({ hasText: caption });
    await figure.locator("figcaption").waitFor();
    await figure.scrollIntoViewIfNeeded();
    expect(await figure.locator("figcaption").innerText()).toBe(caption);
    return figure.locator("img").evaluate(async (image) => {
      await image.decode();
      return {
        fileId: image.closest('[data-model="file"]').getAttribute("data-id"),
        width: image.naturalWidth,
        height: image.naturalHeight,
      };
    });
  };
  try {
    await steps.publishIllustratedArticle(page, title, slug, photo);
    const heading = page.getByRole("textbox", {
      name: "Заголовок",
      exact: true,
    });
    const access = controls.getByRole("radiogroup", {
      name: "Доступ к статье",
    });
    await access.waitFor();
    const publicArticle = access.getByRole("radio", {
      name: "Открытая статья",
    });
    expect(await publicArticle.isChecked()).toBe(true);
    const restricted = access.getByRole("radio", { name: "Закрытые блоки" });
    await restricted.click();
    expect(await restricted.isChecked()).toBe(true);
    await publicArticle.click();
    const panel = await controls.boundingBox();
    const field = await heading.boundingBox();
    const banner = await page.getByRole("banner").boundingBox();
    const pageTitle = await page
      .getByRole("heading", { name: "Редактирование статьи", exact: true })
      .boundingBox();
    expect(panel.y).toBeCloseTo(banner.y + banner.height, 0);
    expect(pageTitle.x + pageTitle.width).toBeLessThanOrEqual(panel.x);
    expect(panel.x).toBeGreaterThanOrEqual(field.x + field.width);
    const previewArticle = controls.getByRole("button", {
      name: "Предпросмотр",
      exact: true,
    });
    const saveArticle = controls.getByRole("button", {
      name: "Сохранить изменения",
    });
    const previewButton = await previewArticle.boundingBox();
    const openButton = await open.boundingBox();
    const saveButton = await saveArticle.boundingBox();
    expect(openButton.y).toBeGreaterThanOrEqual(
      previewButton.y + previewButton.height,
    );
    expect(openButton.y + openButton.height).toBeLessThanOrEqual(saveButton.y);
    await page.evaluate(() => window.scrollTo(0, window.innerHeight / 2));
    expect((await controls.boundingBox()).y).toBeCloseTo(0, 0);
    await page.evaluate(() => window.scrollTo(0, 0));
    const coverImage = page
      .getByRole("img", { name: "Обложка", exact: true })
      .last();
    expect(await coverImage.boundingBox()).toMatchObject({
      x: field.x,
      width: field.width,
    });
    const seo = controls.getByRole("textbox", { name: "Метаописание" });
    expect(await seo.inputValue()).toBe("Лето в городе");
    const preview = controls.getByRole("figure", { name: "Превью" });
    await preview.waitFor();
    expect(await preview.innerText()).toContain(title);
    expect(await preview.innerText()).toContain("Лето в городе");
    expect(await preview.innerText()).toContain("/ru/blog/articles/" + slug);
    expect(await preview.getByRole("button").count()).toBe(0);
    const coverField = controls.getByRole("group", {
      name: "Обложка",
      exact: true,
    });
    await coverField.getByText("180 × 90 px").waitFor();
    await coverField.getByText(/Для крупного превью/).waitFor();
    const thumbnail = preview.locator("img");
    const originalCover = await thumbnail.getAttribute("src");
    expect(originalCover).toBe(await coverImage.getAttribute("src"));
    await coverField.getByRole("button", { name: "Убрать обложку" }).click();
    expect(await thumbnail.count()).toBe(0);
    expect(await coverImage.count()).toBe(0);
    const chooseCover = coverField.getByLabel("Выбрать обложку");
    const chooseImage = async (width, height) =>
      chooseCover.setInputFiles({
        ...photo,
        name: "replacement.png",
        buffer: await sharp({
          create: { width, height, channels: 3, background: "navy" },
        })
          .png()
          .toBuffer(),
      });
    await chooseImage(8193, 10);
    await coverField.getByRole("alert").waitFor();
    expect(await thumbnail.count()).toBe(0);
    await chooseImage(1280, 720);
    await coverField.getByText("1280 × 720 px").waitFor();
    expect(await coverField.getByRole("alert").count()).toBe(0);
    expect(await coverField.getByText(/Для крупного превью/).count()).toBe(0);
    await thumbnail.waitFor();
    expect(await thumbnail.getAttribute("src")).toStartWith("blob:");
    expect(await thumbnail.getAttribute("src")).toBe(
      await coverImage.getAttribute("src"),
    );
    const language = (name, value) =>
      page
        .getByRole("radiogroup", { name, exact: true })
        .getByRole("radio", { name: value, exact: true });
    const save = await saveArticle.boundingBox();
    expect(save.y + save.height).toBeLessThanOrEqual(
      page.viewportSize().height,
    );
    const removeArticle = await controls
      .getByRole("button", { name: "Удалить статью · " + title })
      .boundingBox();
    expect(removeArticle.height).toBeGreaterThanOrEqual(save.height);
    expect(removeArticle.y).toBeGreaterThanOrEqual(save.y + save.height + 16);
    expect(removeArticle.y + removeArticle.height).toBeLessThanOrEqual(
      (
        await controls
          .getByRole("group", { name: "SEO", exact: true })
          .boundingBox()
      ).y,
    );
    await language("Язык блока 1", "Английский").click();
    const first = page.getByRole("textbox", {
      name: "Текст статьи",
      exact: true,
    });
    expect(await first.innerText()).not.toContain("Первый абзац");
    expect(
      await page.getByRole("textbox", { name: "Текст 3" }).innerText(),
    ).toContain("Конец статьи");
    expect(
      await page.getByRole("textbox", { name: "Описание фото" }).inputValue(),
    ).toBe("Летнее утро");
    expect(await heading.inputValue()).toBe(title);
    expect(await seo.inputValue()).toBe("Лето в городе");
    await language("Язык блока 1", "Русский").click();
    expect(await first.innerText()).toContain("Первый абзац");
    const remove = page.getByRole("button", {
      name: "Удалить раздел 1",
      exact: true,
    });
    await remove.hover();
    const action = await remove.boundingBox();
    expect(action.x + action.width).toBeLessThanOrEqual(panel.x);
    const block = page.getByRole("group", {
      name: "Текст статьи",
      exact: true,
    });
    const edges = await block.evaluate((element) => {
      const style = getComputedStyle(element);
      return ["Top", "Bottom"].map(
        (side) =>
          parseFloat(style[`border${side}Width`]) > 0 &&
          style[`border${side}Color`] !== "rgba(0, 0, 0, 0)",
      );
    });
    expect(edges).toEqual([true, true]);
    await remove.click();
    const dialog = page.getByRole("alertdialog", { name: "Удалить раздел 1?" });
    await dialog.getByRole("button", { name: "Отмена" }).click();
    expect(await first.innerText()).toContain("Первый абзац");
    expect(
      await page
        .getByRole("link", { name: "Мои публикации", exact: true })
        .count(),
    ).toBe(0);
    expect(await open.getAttribute("href")).toBe("/ru/blog/articles/" + slug);
    await steps.translateIllustratedArticle(page, title, slug + "-new");
    await open.waitFor();
    const savedCover = await thumbnail.getAttribute("src");
    expect(savedCover).not.toBe(originalCover);
    expect(await open.getAttribute("href")).toBe(
      "/ru/blog/articles/" + slug + "-new",
    );
    await previewArticle.click();
    const src = await readCaption(page, "Летнее утро");
    const previewTitle = await page
      .getByRole("heading", { name: title, exact: true })
      .boundingBox();
    expect(previewTitle.x).toBe(field.x);
    expect(await coverImage.boundingBox()).toMatchObject({
      x: field.x,
      width: field.width,
    });
    expect(previewTitle.x + previewTitle.width).toBeLessThanOrEqual(
      (await controls.boundingBox()).x,
    );
    await language("Язык предпросмотра", "Английский").click();
    expect(await readCaption(page, "Summer morning")).toEqual(src);
    await page
      .getByRole("button", { name: "К редактированию", exact: true })
      .click();
    expect(await first.innerText()).toContain("Первый абзац");
    const guest = await visitors.arrive();
    for (const [locale, caption, description, first, last] of [
      ["ru", "Летнее утро", "Лето в городе", "Первый абзац", "Конец статьи"],
      [
        "en",
        "Summer morning",
        "Summer in the city",
        "First paragraph",
        "End of the article",
      ],
    ]) {
      if (locale === "en")
        await language("Язык заголовка и описания", "Английский").click();
      const path = await open.getAttribute("href");
      expect(path).toBe("/" + locale + "/blog/articles/" + slug + "-new");
      if (locale === "en")
        await guest.page.setViewportSize({ width: 390, height: 844 });
      await visit(guest.page, path);
      expect(await readCaption(guest.page, caption)).toEqual(src);
      await guest.page.getByText(first, { exact: true }).waitFor();
      await guest.page.getByText(last, { exact: true }).waitFor();
      const meta = await steps.readPublicationMetadata(guest.page);
      expect(meta.descriptions).toEqual([
        description,
        description,
        description,
      ]);
      const cover = await guest.page
        .locator('meta[property="og:image"]')
        .getAttribute("content");
      expect(cover).toContain("/publication-images/");
      expect(new URL(cover).pathname).toBe(
        new URL(savedCover, page.url()).pathname,
      );
      expect(cover).not.toContain(src.fileId);
      const publishedCover = guest.page
        .locator('main img[src*="' + new URL(cover).pathname + '"]')
        .first();
      await publishedCover.waitFor();
      const { x, width, top, bottom } = await articleLayout(
        guest.page.getByText(first, { exact: true }),
      );
      const image = await publishedCover.boundingBox();
      expect(image).toMatchObject({ x, width });
      const author = guest.page.locator("main article footer");
      const date = await author.locator("time").boundingBox();
      const lastParagraph = await guest.page
        .getByText(last, { exact: true })
        .boundingBox();
      expect(date.y).toBeGreaterThan(lastParagraph.y + lastParagraph.height);
      await author.locator('a[href*="/authors/"]').waitFor();
      expect(
        await guest.page
          .locator('main article aside a[href*="/authors/"]')
          .count(),
      ).toBe(0);
      expect(top).toBeGreaterThan(0);
      expect(top).toBeCloseTo(bottom, 1);
    }
    await steps.deleteFromEditor(page, title);
  } finally {
    await cleanPublication(author.id, title);
  }
}, 150000);

/**
 * BDD Scenario: структура статьи после публикации.
 * Given: автор добавил заголовки, абзацы и пустые строки в открытый и закрытый блоки.
 * When: он заново открывает статью, проверяет предпросмотр и переходит к публикации.
 * Then: границы блоков, интервалы и размеры заголовков сохранены. Гость видит только открытый текст.
 * Оглавление остаётся на экране при прокрутке на компьютере и ведёт к открытым разделам.
 */
test("publication.headings · Заголовки H2–H5 и абзацы сохраняют оформление и границы блока", async () => {
  const author = await visitors.arrive();
  await register(author.page, visitors.servers, visitors.account());
  const title = "Заголовки " + randomUUID().slice(0, 8);
  const headings = ["Город", "Улица", "Дом", "Квартира"].map((name, index) => ({
    name,
    level: index + 2,
  }));
  const paragraphs = ["Первый абзац", "Второй абзац", "", "После интервала"];
  const { page } = author;
  const heading = (name, reader = page) =>
    reader.getByRole("heading", { name, exact: true });
  const typography = (element) =>
    element.evaluate((el) => {
      const style = getComputedStyle(el);
      return [
        style.fontSize,
        style.lineHeight,
        style.fontWeight,
        style.letterSpacing,
      ];
    });
  const sizes = async (reader) =>
    Promise.all(headings.map(({ name }) => typography(heading(name, reader))));
  async function paragraphLayout(scope) {
    const start = scope.getByText("Первый абзац", { exact: true }).first();
    await start.waitFor();
    return start.evaluate((first) => {
      const second = first.nextElementSibling;
      const after = second.nextElementSibling;
      const box = (el) => el.getBoundingClientRect();
      return {
        gap: Math.round(box(second).top - box(first).bottom),
        blank: Math.round(box(after).height),
        line: parseFloat(getComputedStyle(first).lineHeight),
      };
    });
  }
  try {
    const path = await steps.publishHeadings(page, title, headings, paragraphs);
    const body = page.getByRole("textbox", {
      name: "Текст статьи",
      exact: true,
    });
    const restricted = page.getByRole("textbox", {
      name: "Текст 3",
      exact: true,
    });
    await body.waitFor();
    expect(await body.locator("p").allTextContents()).toEqual([
      ...paragraphs,
      "",
    ]);
    expect(await restricted.locator("p").allTextContents()).toEqual([
      ...paragraphs,
      "",
    ]);
    expect(
      await page
        .getByRole("textbox", { name: "Текст 2", exact: true })
        .innerText(),
    ).toBe("Отдельный блок");
    expect(
      await page
        .getByRole("button", {
          name: /^(Закрыть блок|Открыть блок для всех) \d+$/,
        })
        .count(),
    ).toBe(3);
    const mobile = { width: 390, height: 844 };
    const desktop = page.viewportSize();
    await page.setViewportSize(mobile);
    const controls = page.getByRole("complementary", {
      name: "Управление статьёй",
    });
    const panel = await controls.boundingBox();
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(mobile.width);
    expect(panel.y + panel.height).toBeLessThanOrEqual(
      (await body.boundingBox()).y,
    );
    const mobileSizes = await sizes();
    const mobileSpacing = await paragraphLayout(body);
    await page.setViewportSize(desktop);
    const editorSizes = await sizes();
    expect(await typography(heading("Закрытая глава"))).toEqual(editorSizes[1]);
    const titleSize = await typography(
      page.getByRole("textbox", { name: "Заголовок", exact: true }),
    );
    const spacing = await paragraphLayout(body);
    expect(await paragraphLayout(restricted)).toEqual(spacing);
    expect(spacing.gap).toBe(0);
    expect(spacing.blank).toBe(spacing.line);
    expect(mobileSpacing.gap).toBe(0);
    expect(mobileSpacing.blank).toBe(mobileSpacing.line);
    await page
      .getByRole("button", { name: "Предпросмотр", exact: true })
      .click();
    for (const view of ["preview", "published"]) {
      if (view === "published") await visit(page, path);
      await heading("Закрытая глава").waitFor();
      const { top, bottom } = await articleLayout(heading("Город"));
      expect(top).toBeGreaterThan(0);
      expect(top).toBeCloseTo(bottom, 1);
      expect(await sizes()).toEqual(editorSizes);
      expect(await typography(heading(title))).toEqual(titleSize);
      expect(await typography(heading("Закрытая глава"))).toEqual(
        editorSizes[1],
      );
      expect(await paragraphLayout(page)).toEqual(spacing);
      expect(
        await paragraphLayout(page.locator("[data-article-reader]")),
      ).toEqual(spacing);
    }
    const guest = await visitors.arrive();
    await guest.page.setViewportSize(mobile);
    await visit(guest.page, path);
    await heading("Город", guest.page).waitFor();
    await guest.page.getByText("Закрытые материалы", { exact: true }).waitFor();
    expect(
      await guest.page.getByText("Закрытая глава", { exact: true }).count(),
    ).toBe(0);
    expect(await paragraphLayout(guest.page)).toEqual(mobileSpacing);
    expect(await sizes(guest.page)).toEqual(mobileSizes);
    for (const page of [author.page, guest.page]) {
      const contents = page.getByRole("navigation", {
        name: "Содержание статьи",
      });
      await contents.waitFor();
      expect(await contents.getByRole("link").allTextContents()).toEqual(
        headings.map(({ name }) => name),
      );
      const positions = [];
      for (const { name, level } of headings) {
        const heading = page.getByRole("heading", { name, level, exact: true });
        await heading.waitFor();
        positions.push((await heading.boundingBox()).y);
      }
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      if (page === guest.page) {
        const list = await contents.boundingBox();
        expect(list.y + list.height).toBeLessThanOrEqual(positions[0]);
      } else {
        await contents.getByRole("link", { name: "Квартира" }).click();
        expect(
          await heading("Квартира", page).evaluate(
            (el) => el === document.activeElement,
          ),
        ).toBe(true);
        await page
          .getByText("Отдельный блок", { exact: true })
          .evaluate((el) =>
            el.scrollIntoView({ block: "start", behavior: "instant" }),
          );
        expect((await heading("Город", page).boundingBox()).y).toBeLessThan(0);
        expect((await contents.boundingBox()).y).toBeGreaterThanOrEqual(0);
      }
    }
    expect(
      await guest.page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  } finally {
    await cleanPublication(author.id, title, undefined, ["Закрытая глава"]);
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
  const panel = page.getByRole("complementary", { name: "Управление статьёй" });
  const access = panel.getByRole("radiogroup", { name: "Доступ к статье" });
  expect(
    await access.getByRole("radio", { name: "Открытая статья" }).isDisabled(),
  ).toBe(true);
  expect(
    await access.getByRole("radio", { name: "Закрытые блоки" }).isChecked(),
  ).toBe(true);
  await panel.getByRole("tab", { name: "Гость" }).click();
  await locked.waitFor();
  expect(await galleries.count()).toBe(1);
  expect(await steps.browseSlides(galleries)).toEqual([96, 128, 96]);
  await panel.getByRole("tab", { name: "С доступом" }).click();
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
  const { default: sharp } = await import("sharp");
  const attachment = {
    name: "private-" + marker + ".avif",
    mimeType: "image/avif",
    buffer: await sharp({
      create: { width: 80, height: 48, channels: 3, background: "blue" },
    })
      .avif()
      .toBuffer(),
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
    const width = await photo.locator("img").evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    });
    expect(width).toBe(80);
    await page.getByText("Закрытая подпись", { exact: true }).waitFor();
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
    const external = heading.getByRole("link");
    expect(await external.getAttribute("target")).toBe("_blank");
    expect((await external.getAttribute("rel")).split(/\s+/)).toEqual(
      expect.arrayContaining(["noopener", "noreferrer", "nofollow"]),
    );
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
    const afterword = guest.page.getByText("Послесловие", { exact: true });
    await afterword.waitFor();
    expect(await locks.count()).toBe(6);
    const lastLock = await locks.last().boundingBox();
    expect((await afterword.boundingBox()).y).toBeGreaterThan(
      lastLock.y + lastLock.height,
    );
    const shared = await steps.saveAttachment(guest.page, "public.avif");
    expect(shared.suggestedFilename()).toBe("public.avif");
    expect(await Bun.file(await shared.path()).bytes()).toEqual(
      new Uint8Array(attachment.buffer),
    );
    expect(await guest.page.getByRole("button", inline).count()).toBe(0);
    const guestText = await guest.page.locator("body").innerText();
    expect(guestText).not.toContain("Закрытая подпись");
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
          response.url().includes("/blog-module/articles/"),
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
    expect([403, 404]).toContain(removedVideo.status());
    for (const slide of slides)
      expect([403, 404]).toContain(
        (
          await guest.page.request.get(
            visitors.servers.api +
              "/api/file-storage/files/" +
              slide.id +
              "/publication-content",
          )
        ).status(),
      );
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
