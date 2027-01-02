/**
 * BDD Suite: личный кабинет в Studio.
 * Войдя как Alex, пользователь открывает семь разделов и возвращается из
 * деталей. Для операций используются только данные истории без запросов к API.
 * Запускать с SPS_STUDIO_URL после сборки и запуска статического Storybook.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const { chromium } = createRequire(
  process.env.SPS_PLAYWRIGHT_DIR + "/package.json",
)("playwright");
const base = new URL(process.env.SPS_STUDIO_URL || "http://127.0.0.1:6006");
const snapshots = process.env.SPS_STUDIO_SCREENSHOTS;
const pages = {
  companies: [
    "rbac-module-subject-me-crm-module-store-workspace",
    "Компании",
    "Companies",
  ],
  publications: [
    "rbac-module-subject-me-blog-module-publication-workspace",
    "Статьи",
    "Articles",
  ],
  settings: ["rbac-module-subject-me-settings", "Аккаунт", "Account"],
  topup: [
    "ecommerce-module-product-slug",
    "Пополнить счёт",
    "Top up your wallet",
  ],
  wallets: ["rbac-module-subject-me-money", "Деньги", "Money"],
  chats: ["social-module-chat-list", "Чаты", "Chats"],
  orders: ["rbac-module-subject-me-customer-orders", "Заказы", "Orders"],
};
const browser = await chromium.launch({
  executablePath: process.env.SPS_CHROMIUM_EXECUTABLE,
});
const page = await browser.newPage({ locale: "ru-RU" });
page.setDefaultTimeout(12000);
const failures = [];
page.on("pageerror", (error) => failures.push(error.message));
await page.route("**/*", (route) => {
  const request = route.request();
  const url = new URL(request.url());
  if (
    url.origin === base.origin &&
    !url.pathname.startsWith("/api/") &&
    request.method() === "GET"
  )
    return route.continue();
  failures.push(request.method() + " " + url.pathname);
  return route.abort();
});
const main = page.locator("#storybook-root main");
const role = (type, name) =>
  main.getByRole(type, { name, exact: typeof name === "string" });
const button = (name) => role("button", name);
async function open(key, state = "default", language = "ru") {
  const story = pages[key][0];
  const example = key === "topup" ? "deposit" : state;
  const args =
    "language:" +
    language +
    (key === "topup" && state !== "default" ? ";state:" + state : "");
  await openExample(story, example, args);
}
async function openExample(story, example = "default", args = "") {
  const url = new URL("iframe.html", base);
  url.searchParams.set(
    "id",
    "modules-host-models-page-singlepage-" + story + "--" + example,
  );
  url.searchParams.set("viewMode", "story");
  if (args) url.searchParams.set("args", args);
  await page.goto(url.href);
  await main.locator("h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
}
async function exerciseFaq() {
  await openExample("framework");
  const item = main.locator('[data-variant="content-faq"] details').first();
  const question = item.locator("summary");
  const answer = item.locator("summary + div");
  const lineWidth = () =>
    answer.evaluate((node) => getComputedStyle(node).borderTopWidth);
  assert.equal(await lineWidth(), "0px");
  await question.click();
  await answer.waitFor();
  assert.equal(await lineWidth(), "1px");
  assert.equal(
    await answer.evaluate((node) => getComputedStyle(node).borderTopColor),
    await question
      .locator(":scope > span")
      .last()
      .evaluate((node) => getComputedStyle(node).backgroundColor),
  );
  await question.press("Enter");
  await answer.waitFor({ state: "hidden" });
  assert.equal(await lineWidth(), "0px");
}

async function exerciseProductAndArticle() {
  await openExample("ecommerce-module-product-slug");
  await checkLayout();
  const care = main.getByRole("heading", { name: "Caring for your mug" });
  await care.waitFor();
  const inset = await care.evaluate((heading) => {
    const card = heading.closest(
      '[data-relation="products-to-website-builder-module-widgets"]',
    );
    return (
      heading.getBoundingClientRect().left - card.getBoundingClientRect().left
    );
  });
  assert(inset >= 20, "Product text needs space inside the widget card");
  await button("Show gallery image 2").click();
  await main.getByText("Gift box", { exact: false }).first().click();
  await button("Increase quantity").click();
  const purchase = main.locator("#product-purchase");
  assert.match(await purchase.innerText(), /\$86/);
  await button("Add to cart").click();
  const cart = page.getByRole("dialog");
  await cart.getByText(/\$86/).first().waitFor();
  await cart.getByRole("button", { name: "Close cart" }).click();
  await main.getByText("Field House", { exact: true }).click();
  await main.getByText("EUR", { exact: true }).click();
  assert.match(await purchase.innerText(), /€80/);
  await button("Buy now").click();
  await page.locator("input[type=email]").fill("buyer@example.test");
  await page.getByRole("button", { name: /Review order/ }).click();
  await page.getByText("Your order is ready to review").waitFor();
  await page.getByRole("button", { name: "Open cart", exact: true }).click();
  assert.equal(await cart.getByRole("listitem").count(), 1);
  assert.match(await cart.innerText(), /\$86/);
  assert.doesNotMatch(await cart.innerText(), /€80/);

  await openExample("ecommerce-module-product-slug", "service");
  await checkLayout();
  assert.equal(await main.locator("h1").innerText(), "Website development");
  assert.match(await purchase.innerText(), /\$4,999/);

  await openExample("blog-module-article-slug");
  assert.equal(await role("link", "All articles").count(), 0);
  await openExample("rbac-module-subject-me-blog-module-publication-editor");
  assert.equal(await button("Articles").count(), 0);
  assert.equal(await role("link", "Articles").count(), 0);
  const controls = main.locator('[data-slot="content-with-sidebar"] > aside');
  assert(
    await controls.evaluate((panel) => {
      const parent = panel.parentElement.getBoundingClientRect();
      const box = panel.getBoundingClientRect();
      return (
        box.bottom <= parent.bottom + 1 &&
        panel.scrollHeight <= panel.clientHeight + 1 &&
        getComputedStyle(panel).maxHeight === "none" &&
        getComputedStyle(panel).overflowY === "visible"
      );
    }),
  );
  assert(await role("radio", "Paid blocks").isChecked());
  await button("Preview").click();
  await role("tab", "Guest").click();
  await main
    .getByText("Purchase a linked product to read this section.")
    .waitFor();
  assert.equal(
    await main.getByText("Pre-release checklist", { exact: true }).count(),
    0,
  );
  await role("tab", "With access").click();
  await main.getByText("Pre-release checklist", { exact: true }).waitFor();
  await button("Edit article").click();
  await button("Make block public 2").click();
  assert(await role("radio", "Public article").isChecked());
}
async function checkLayout() {
  assert.equal(await main.count(), 1, page.url());
  assert.equal(await main.locator("h1").count(), 1, page.url());
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    0,
    page.url(),
  );
}
async function expectFocus(locator) {
  await page.waitForFunction(
    (element) => element === document.activeElement,
    await locator.elementHandle(),
  );
}
async function expectDanger(control) {
  await control.hover();
  await page.waitForFunction(
    (node) => {
      const style = getComputedStyle(node);
      const [red, green, blue] = style.backgroundColor
        .match(/\d+/g)
        .map(Number);
      return (
        red > green * 2 &&
        red > blue * 2 &&
        style.color === "rgb(255, 255, 255)"
      );
    },
    await control.elementHandle(),
  );
}

// A reviewer can share the active Design category from the full Storybook URL.
async function exerciseDesignBookmarks() {
  const url = new URL(
    "?path=/story/workspace-design-default--document#blocks-conversion",
    base,
  );
  await page.goto(url.href);
  const frame = page.frameLocator("#storybook-preview-iframe");
  const offers = frame.locator('[data-specimen="offer-comparison"]');
  await offers.waitFor({ timeout: 30000 });
  assert.equal(
    await frame
      .locator("#design-category-blocks-conversion")
      .getAttribute("aria-pressed"),
    "true",
  );
  await frame.locator("#design-category-kit-work-pages").click();
  assert.equal(new URL(page.url()).hash, "#kit-work-pages");
  await page.reload();
  await frame
    .locator("#design-panel-kit-work-pages")
    .getByText("15 шт.", { exact: true })
    .waitFor({ timeout: 30000 });
  await page.goto(url.href);
  await offers.waitFor();
}

// Exercise the same Design projection inherited by a new project.
async function exerciseDesign(width) {
  const url = new URL("iframe.html", base);
  url.searchParams.set("id", "workspace-design-default--document");
  url.searchParams.set("viewMode", "story");
  await page.goto(url.href);
  const kit = page.locator("#interface-kit");
  await kit.waitFor();
  await page.evaluate(() => document.fonts.ready);
  async function category(id) {
    const tab = kit.locator("#design-category-kit-" + id);
    if (await tab.isVisible()) await tab.click();
    else
      await kit
        .locator("select:visible")
        .first()
        .selectOption("kit-" + id);
    const panel = kit.locator("#design-panel-kit-" + id);
    await panel.waitFor();
    return panel;
  }
  // A single outline provides keyboard contrast on both surfaces.
  const foundations = await category("foundations");
  const dark = foundations.locator('[data-specimen="dark-pair"] input');
  const expectBrandColor = async (control, property, token) => {
    await page.waitForFunction(
      ({ element, property, token }) => {
        const style = getComputedStyle(element);
        const color = style
          .getPropertyValue("--workspace-brand-" + token)
          .trim();
        if (!color || !CSS.supports("color", color)) return false;
        // The computed property is RGB even when the palette is authored in hex.
        const sample = document.createElement("canvas").getContext("2d");
        sample.fillStyle = color;
        const expected = sample.fillStyle;
        sample.fillStyle = style[property];
        return expected === sample.fillStyle;
      },
      { element: await control.elementHandle(), property, token },
    );
  };
  await dark.click();
  await expectBrandColor(dark, "outlineColor", "focus-inverse");
  const inputs = await category("inputs");
  const fields = inputs.locator('[data-specimen="fields"]');
  assert.equal(await fields.getByText("Видимость", { exact: true }).count(), 0);
  const invalid = fields.locator('input[aria-invalid="true"]').first();
  await invalid.click();
  await expectBrandColor(invalid, "borderColor", "danger");
  const digest = inputs.getByRole("checkbox", {
    name: "Еженедельная подборка",
  });
  const allUpdates = inputs.getByRole("checkbox", { name: "Все обновления" });
  const projectUpdates = inputs.getByRole("checkbox", {
    name: "Обновления проекта",
  });
  assert.equal(await allUpdates.getAttribute("aria-checked"), "mixed");
  for (const control of [allUpdates, projectUpdates, digest]) {
    assert.deepEqual(
      await control.evaluate((node) => [
        node.offsetWidth,
        node.offsetHeight,
        getComputedStyle(node).borderWidth,
      ]),
      [20, 20, "2px"],
    );
  }
  await expectBrandColor(digest, "borderColor", "focus");
  await digest.check();
  for (const control of [digest, projectUpdates, allUpdates]) {
    await expectBrandColor(control, "borderColor", "accent");
    await expectBrandColor(control, "backgroundColor", "accent");
  }
  await digest.uncheck();
  assert.equal(await allUpdates.getAttribute("aria-checked"), "mixed");
  await expectBrandColor(allUpdates, "borderColor", "accent");
  await expectBrandColor(allUpdates, "backgroundColor", "accent");
  await expectBrandColor(digest, "borderColor", "focus");

  const dates = inputs.locator('[data-specimen="date-time"]');
  const date = dates.getByRole("button", { name: /Плановая дата/ });
  await date.click();
  const calendar = page.getByRole("dialog", { name: "Плановая дата" });
  await calendar.getByRole("grid").waitFor();
  await expectFocus(
    calendar.getByRole("button", { name: /4 октября/ }).first(),
  );
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expectFocus(date);
  assert.equal(await date.innerText(), "05.10.2026");
  assert.ok(
    await dates.getByRole("button", { name: /Недоступная дата/ }).isDisabled(),
  );
  const time = dates.getByRole("textbox", {
    name: "Время начала",
    exact: true,
  });
  const meeting = dates.getByRole("textbox", { name: "Время встречи" });
  await time.fill("");
  await time.pressSequentially("0937");
  assert.equal(await time.inputValue(), "09:37");
  await time.press("Home");
  await time.press("Delete");
  assert.equal(await time.inputValue(), "9:37");
  await time.press("Tab");
  assert.equal(await time.inputValue(), "09:37");
  await meeting.fill("23:59");
  assert.equal(await meeting.inputValue(), "23:59");
  const meetingDate = dates.getByRole("button", { name: /Дата встречи/ });
  const dateHeight = await meetingDate.evaluate((node) => node.offsetHeight);
  for (const bad of ["24:00", "12:60", "9:"]) {
    await meeting.fill(bad);
    await meeting.press("Tab");
    assert.equal(await meeting.getAttribute("aria-invalid"), "true");
    await dates.getByRole("alert").waitFor();
    assert.equal(
      await meetingDate.evaluate((node) => node.offsetHeight),
      dateHeight,
    );
  }
  await meeting.fill("9:03");
  await meeting.press("Tab");
  assert.equal(await meeting.inputValue(), "09:03");
  assert.equal(await dates.getByRole("alert").count(), 0);

  const period = inputs.locator('[data-specimen="date-time-range"]');
  const start = period.getByRole("textbox", { name: "Время начала периода" });
  const end = period.getByRole("textbox", { name: "Время окончания периода" });
  const endDate = period.getByRole("button", {
    name: /Дата окончания периода/,
  });
  const endPicker = page.getByRole("dialog", {
    name: "Дата окончания периода",
  });
  const duration = period.getByRole("status");
  await start.fill("2359");
  await end.fill("0000");
  assert.match(await duration.innerText(), /Длительность\s+1 мин$/);
  async function previousDay(currentDay) {
    await endDate.click();
    await expectFocus(endPicker.getByRole("button", { name: currentDay }));
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await expectFocus(endDate);
  }
  await previousDay(/, 5 октября/);
  assert.equal(await end.inputValue(), "00:00");
  assert.equal(await end.getAttribute("aria-invalid"), "true");
  await end.fill("2359");
  assert.match(await duration.innerText(), /позже начала/);
  await start.fill("23:08");
  assert.match(await duration.innerText(), /Длительность\s+51 мин$/);
  assert.equal(await end.getAttribute("aria-invalid"), null);
  await previousDay(/, 4 октября/);
  assert.equal(await endDate.getAttribute("aria-invalid"), "true");
  await endDate.click();
  await endPicker.getByRole("button", { name: "Очистить дату" }).click();
  assert.match(await duration.innerText(), /Выберите обе даты/);
  await endDate.click();
  await endPicker.getByRole("button", { name: /, 6 октября/ }).click();
  assert.equal(await end.inputValue(), "23:59");
  assert.match(await duration.innerText(), /2 дн\. 51 мин$/);
  assert.equal(await endDate.getAttribute("aria-invalid"), null);

  const navigation = await category("navigation");
  const path = navigation.getByRole("navigation", {
    name: "Пример пути страницы",
  });
  assert.equal(await path.locator("svg").count(), 2);
  assert.ok(
    await path
      .locator("svg")
      .first()
      .evaluate(
        (icon) =>
          icon.getBoundingClientRect().width <
          parseFloat(getComputedStyle(icon.parentElement).fontSize),
      ),
  );
  const project = navigation
    .getByText("Проект", { exact: true })
    .filter({ has: page.locator("svg") });
  assert.ok(
    await project.evaluate(
      (label) =>
        getComputedStyle(label).color !==
        getComputedStyle(label.querySelector("svg")).color,
    ),
  );
  const actions = await category("actions");
  const preview = actions.getByRole("button", { name: "Посмотреть заметки" });
  await preview.click();
  const cancel = actions.getByRole("button", { name: "Отмена", exact: true });
  assert.ok(
    await cancel.evaluate((node) => {
      const label = document.createRange();
      label.selectNodeContents(node);
      return (
        Math.abs(
          node.getBoundingClientRect().width -
            label.getBoundingClientRect().width,
        ) <= 1
      );
    }),
  );
  await cancel.hover();
  assert.equal(
    await cancel.evaluate((node) => getComputedStyle(node).textDecorationLine),
    "underline",
  );
  await page.keyboard.press("Tab");
  await expectFocus(cancel);
  assert.ok(
    await cancel.evaluate(
      (node) => parseFloat(getComputedStyle(node).outlineWidth) >= 2,
    ),
  );
  await expectBrandColor(cancel, "outlineColor", "focus");
  const loading = actions.getByRole("button", { name: "Попробовать загрузку" });
  const buttonSize = () =>
    loading.evaluate((button) => {
      const text = document.createRange();
      text.selectNodeContents(button.firstChild);
      const icon = button.querySelector("svg").getBoundingClientRect();
      return [
        button.offsetWidth,
        button.offsetHeight,
        icon.left >= text.getBoundingClientRect().right,
      ];
    });
  const initialSize = await buttonSize();
  assert.ok(initialSize[2]);
  await loading.click();
  assert.equal(await loading.getAttribute("aria-busy"), "true");
  assert.deepEqual(await buttonSize(), initialSize);
  await expectDanger(actions.getByRole("button", { name: "Сбросить заметки" }));
  const data = await category("data");
  const badges = data
    .locator('[data-specimen="status"] div.flex.flex-wrap')
    .first()
    .locator(":scope > span");
  assert.deepEqual(
    await badges.evaluateAll((nodes) => nodes.map((node) => node.offsetHeight)),
    [24, 24, 24, 24],
  );

  const feedback = await category("feedback");
  const alertIcons = feedback.locator(
    '[data-specimen="alerts"] [data-icon-name="question"], [data-specimen="alerts"] [data-icon-name="check-circle"]',
  );
  assert.deepEqual(
    await alertIcons.evaluateAll((nodes) =>
      nodes.map((node) => [
        node.getBoundingClientRect().width,
        node.parentElement.offsetWidth,
      ]),
    ),
    [
      [16, 24],
      [16, 24],
    ],
  );

  const overlays = await category("overlays");
  for (const name of ["Изменить имя примера", "Открыть настройки примера"]) {
    const trigger = overlays.getByRole("button", { name });
    await trigger.click();
    const modal = page.getByRole("dialog");
    const title = modal.getByRole("heading");
    assert.equal(
      await title.evaluate(
        (node) =>
          node.nextElementSibling.getBoundingClientRect().top -
          node.getBoundingClientRect().bottom,
      ),
      4,
    );
    if (name === "Изменить имя примера") {
      const input = modal.getByRole("textbox");
      await expectFocus(input);
      assert.equal(
        await input.evaluate(
          (node) =>
            node.getBoundingClientRect().top -
            node.labels[0].getBoundingClientRect().bottom,
        ),
        8,
      );
    }
    await page.keyboard.press("Escape");
    await expectFocus(trigger);
  }
  const files = await category("files");
  await expectDanger(
    files.getByRole("button", { name: "Убрать пример вложения" }),
  );
  const upload = files.locator('[data-specimen="file-upload"]');
  await upload.locator('input[type="file"]').setInputFiles({
    name: "План проекта.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("План проекта"),
  });
  const fileRow = upload.locator("[data-file-id]");
  await fileRow.getByRole("button").first().hover();
  await expectBrandColor(fileRow, "backgroundColor", "background");
  assert.equal(
    await fileRow
      .getByRole("button")
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgba(0, 0, 0, 0)",
  );
  assert.ok(
    await fileRow.evaluate((element) => {
      const [open, remove] = element.querySelectorAll("button");
      const eye = open.querySelector(":scope > svg").getBoundingClientRect();
      const area = open.getBoundingClientRect();
      const close = remove.getBoundingClientRect();
      return (
        area.right - eye.right >= 12 &&
        close.left - area.right >= 8 &&
        close.width >= 44 &&
        close.height >= 44 &&
        Math.abs(eye.top + eye.height / 2 - (close.top + close.height / 2)) < 1
      );
    }),
    `File actions should be inset, separated and aligned at ${width}px`,
  );
  await fileRow.getByRole("button").last().click();
  assert.equal(await fileRow.count(), 0);
  const image = await upload
    .getByRole("button", { name: "Выбрать локальные файлы" })
    .screenshot();
  const controls = await category("controls");
  const code = controls.getByLabel("Код подтверждения");
  await code.fill("123456");
  await controls.getByText("Код введён").waitFor();
  await controls.getByRole("button", { name: "Очистить", exact: true }).click();
  assert.equal(await code.inputValue(), "");
  await expectFocus(code);
  const priceInput = controls.getByLabel("Стоимость", { exact: true });
  await priceInput.fill("153,50");
  assert.equal(await priceInput.inputValue(), "153,50");
  await controls.getByRole("button", { name: "Очистить стоимость" }).click();
  assert.equal(await priceInput.inputValue(), "");
  await expectFocus(priceInput);
  const decrease = controls.getByRole("button", {
    name: "Уменьшить количество",
  });
  await decrease.click();
  assert.ok(await decrease.isDisabled());
  await controls.getByRole("button", { name: "Увеличить количество" }).click();
  assert.equal(await controls.locator("output").innerText(), "2");
  const bold = controls.getByRole("button", { name: "Полужирный" });
  await expectBrandColor(bold, "backgroundColor", "accent");
  assert.deepEqual(
    await bold.evaluate((node) => [node.offsetWidth, node.offsetHeight]),
    [32, 32],
  );
  await controls.getByRole("button", { name: "Курсив" }).press("Space");
  assert.equal(
    await controls
      .getByText("План на следующую неделю")
      .evaluate((node) => getComputedStyle(node).fontStyle),
    "italic",
  );
  const favorite = controls.getByRole("button", { name: "В избранном" });
  await favorite.click();
  assert.equal(await favorite.getAttribute("aria-pressed"), "true");
  assert.deepEqual(await controls.locator("kbd").allTextContents(), [
    "Enter",
    "Shift",
    "Enter",
  ]);

  const chat = await category("conversation");
  const history = chat.getByRole("log");
  await expectBrandColor(history, "backgroundColor", "background");
  const answer = history.getByRole("article", { name: "Ответ ассистента" });
  await expectBrandColor(
    answer.locator("[data-chat-bubble]"),
    "backgroundColor",
    "surface",
  );
  const picker = chat.getByRole("button", { name: "Выбрать модель" });
  await picker.click();
  const models = page.getByRole("dialog", { name: "Выбрать модель" });
  const modelSearch = models.getByLabel("Поиск модели");
  await modelSearch.fill("несуществующая модель");
  await models.getByText("Модели не найдены").waitFor();
  await modelSearch.fill("gpt");
  await models
    .getByRole("button", { name: /в избранном/ })
    .first()
    .click();
  await models.getByRole("heading", { name: "Избранное" }).waitFor();
  await modelSearch.press("Enter");
  const modelName = await picker.innerText();
  assert.match(modelName, /GPT/i);
  await chat.getByRole("button", { name: "Режим рассуждения" }).click();
  await page
    .getByRole("menuitemradio", { name: "Высокий", exact: true })
    .click();

  const composer = chat.getByRole("form", { name: "Поле сообщения" });
  if (width === 390) await page.setViewportSize({ width: 320, height: 844 });
  assert.ok(
    await composer.evaluate((form) => {
      const bounds = form.getBoundingClientRect();
      return [...form.querySelectorAll("button")].every((button) => {
        const rect = button.getBoundingClientRect();
        return rect.left >= bounds.left && rect.right <= bounds.right;
      });
    }),
    "The model and send controls fit the composer",
  );
  if (width === 390) await page.setViewportSize({ width, height: 844 });

  const fileChooser = page.waitForEvent("filechooser");
  await chat.getByRole("button", { name: "Прикрепить файлы" }).click();
  await (
    await fileChooser
  ).setFiles([
    {
      name: "Вложение.png",
      mimeType: "image/png",
      buffer: image,
    },
    {
      name: "Заметки.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Заметки"),
    },
  ]);
  const draft = chat.getByRole("list", { name: "Файлы черновика" });
  const firstFile = draft.getByRole("listitem").first();
  await draft
    .getByRole("button", { name: "Переместить Заметки.txt раньше" })
    .click();
  await firstFile.getByText("Заметки.txt").waitFor();
  await draft
    .getByRole("button", { name: "Переместить Заметки.txt позже" })
    .click();
  await firstFile.getByText("Вложение.png").waitFor();
  await draft.getByRole("button", { name: "Убрать файл Заметки.txt" }).click();
  async function checkPhoto(name) {
    const group = chat.getByRole("list", { name });
    const thumbnail = group.locator("img");
    await thumbnail.waitFor();
    assert.ok(
      await thumbnail.evaluate(async (el) => {
        await el.decode();
        return el.naturalWidth > 0;
      }),
    );
    const preview = group.getByRole("button", { name: /Открыть файл/ });
    await preview.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("img", { name: "Вложение.png" }).waitFor();
    await page.keyboard.press("Escape");
    await expectFocus(preview);
  }
  await checkPhoto("Файлы черновика");
  await chat.getByRole("button", { name: "Отправить сообщение" }).click();
  await chat.getByRole("button", { name: "Остановить ответ" }).click();
  await checkPhoto("Вложения отправленного сообщения");
  const fileLabel = history.getByText("Вложение.png", { exact: true });
  assert.ok(
    await fileLabel.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
  );
  await chat.getByRole("button", { name: "Повторить ответ" }).click();
  await chat
    .getByText(/Откройте файл в сообщении, чтобы проверить его содержимое\./)
    .waitFor();
  assert.equal(await chat.locator("[data-file-id]").count(), 1);
  await answer
    .last()
    .getByText(modelName + " · Высокий")
    .waitFor();
  const input = chat.getByRole("textbox", { name: "Ваше сообщение" });
  await input.fill("Подготовить вопросы");
  await input.press("Shift+Enter");
  await input.pressSequentially("к встрече");
  assert.equal(await input.inputValue(), "Подготовить вопросы\nк встрече");
  await input.press("Enter");
  const question = history
    .getByRole("article", { name: "Ваше сообщение" })
    .last();
  await question.getByRole("button", { name: "Изменить сообщение" }).click();
  await question.getByRole("textbox").fill("Вопросы для встречи");
  await question.getByRole("button", { name: "Сохранить" }).click();
  await question.getByText("Вопросы для встречи").waitFor();
  await question.getByRole("button", { name: "Удалить сообщение" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Удалить" })
    .click();
  assert.equal(await history.getByText("Вопросы для встречи").count(), 0);
  await expectFocus(input);
  const reports = await category("reports");
  const filters = reports.getByRole("group", { name: "Фильтр по категории" });
  const projects = reports.getByRole("table", { name: "Проекты бюро" });
  const tableStyle = (node) => {
    const frame = getComputedStyle(node.parentElement);
    const header = getComputedStyle(node.tHead);
    const row = getComputedStyle(node.tBodies[0].rows[0]);
    return [
      frame.border,
      frame.borderRadius,
      header.backgroundColor,
      row.borderTop,
    ];
  };
  const projectStyle = await projects.evaluate(tableStyle);
  await expectBrandColor(filters, "backgroundColor", "background");
  const print = filters.getByRole("button", { name: "Печать" });
  const filterOffset = () =>
    filters.evaluate(
      (node) =>
        node.getBoundingClientRect().top -
        node.closest("article").getBoundingClientRect().top,
    );
  const initialOffset = await filterOffset();
  await print.press("Space");
  assert.equal(await print.getAttribute("aria-pressed"), "true");
  await expectBrandColor(print, "backgroundColor", "surface");
  await expectBrandColor(
    print.locator('[aria-hidden="true"]'),
    "backgroundColor",
    "accent",
  );
  assert.equal(await filterOffset(), initialOffset);
  assert.equal(await projects.getByRole("rowheader").count(), 2);
  assert.match(await projects.locator("tbody").innerText(), /30 июня/);
  const projectSearch = reports.getByRole("searchbox", {
    name: "Поиск по списку",
  });
  await projectSearch.fill("север");
  await reports.getByText("1 из 4", { exact: true }).waitFor();
  await filters.getByRole("button", { name: "Сайты" }).click();
  assert.equal(await projectSearch.inputValue(), "север");
  await projects.getByText(/Совпадений нет/).waitFor();
  await reports.getByRole("button", { name: "Сбросить" }).click();
  await expectFocus(projectSearch);
  assert.equal(await projectSearch.inputValue(), "");
  assert.equal(await projects.getByRole("rowheader").count(), 4);
  assert.equal(
    await filters.getByRole("button", { pressed: true }).innerText(),
    "Все",
  );

  const work = await category("work-pages");
  assert.equal(await work.locator("details").count(), 0);
  const empty = work.getByText("Здесь появятся ваши компании", { exact: true });
  assert.ok(
    await empty.evaluate((node) => {
      const title = node.closest("article").querySelector("h4");
      const style = getComputedStyle(node);
      return (
        style.color !== getComputedStyle(title).color &&
        Number(style.fontWeight) <= 400
      );
    }),
  );
  await work.getByRole("button", { name: "Создать компанию" }).click();
  const company = work.getByRole("textbox", { name: "Название компании" });
  const focusStyle = (node) => {
    const { outline, outlineOffset, boxShadow } = getComputedStyle(node);
    return [outline, outlineOffset, boxShadow];
  };
  await expectBrandColor(company, "outlineColor", "focus");
  const outline = await company.evaluate(focusStyle);
  assert.deepEqual(outline.slice(1), ["2px", "none"]);
  await company.press("Tab");
  const submit = work.locator("form button");
  await expectFocus(submit);
  await expectBrandColor(submit, "outlineColor", "focus");
  assert.deepEqual(await submit.evaluate(focusStyle), outline);
  await company.press("Escape");
  const accounts = work.getByRole("group", { name: "Выберите счёт" });
  await accounts.getByRole("radio").first().press("ArrowDown");
  const selected = accounts.getByRole("radio", { checked: true });
  await expectBrandColor(selected, "backgroundColor", "on-accent");
  await expectBrandColor(selected, "borderColor", "accent");
  await expectBrandColor(
    selected.locator(".."),
    "backgroundColor",
    "background",
  );
  assert.equal(
    await selected.evaluate((el) => getComputedStyle(el).outlineStyle),
    "none",
  );
  await expectBrandColor(selected.locator(".."), "outlineColor", "focus");
  await work.getByText("360,00 EUR", { exact: true }).waitFor();
  const posts = work.getByRole("list", { name: "Публикации" });
  const review = posts.getByText("На проверке", { exact: true });
  await expectBrandColor(review, "backgroundColor", "review-surface");
  await expectBrandColor(review, "color", "review");
  await expectBrandColor(
    posts.getByText("Черновик", { exact: true }),
    "color",
    "muted",
  );
  const excerpt = posts.getByText(/мелким шамотом/);
  await excerpt.waitFor();
  await expectBrandColor(excerpt, "color", "secondary-text");
  await expectBrandColor(
    posts.getByText("Черновик", { exact: true }),
    "backgroundColor",
    "background",
  );
  assert.equal(await posts.locator("button, [aria-expanded]").count(), 0);
  const search = work.getByRole("searchbox", { name: "Поиск публикаций" });
  await search.fill("чашки");
  await work.getByRole("button", { name: "Список", exact: true }).click();
  assert.equal(await search.inputValue(), "чашки");
  assert.equal(await posts.getByRole("listitem").count(), 1);
  assert.ok(await excerpt.isVisible());
  await search.clear();
  await work.getByRole("button", { name: "Сетка", exact: true }).click();
  const table = work.getByRole("table", { name: /Заказы за май/ });
  assert.deepEqual(await table.evaluate(tableStyle), projectStyle);
  const row = table.locator("tbody tr").filter({ hasText: "2435" });
  await row.getByText("15 шт.", { exact: true }).waitFor();
  assert.equal(
    await table.locator("tbody button, tbody [aria-expanded]").count(),
    0,
  );
  await row.scrollIntoViewIfNeeded();
  const geometry = () =>
    row.evaluate((node) =>
      [node, ...node.querySelectorAll("svg, td")].map((cell) => {
        const box = cell.getBoundingClientRect();
        return [box.x, box.y + scrollY, box.width, box.height];
      }),
    );
  const initial = await geometry();
  await row.getByText("1 068 000 ₽", { exact: true }).click();
  assert.deepEqual(await geometry(), initial);
  const sort = table.getByRole("button", { name: "Сортировать по сумме" });
  await sort.press("Enter");
  assert.match(await table.locator("tbody tr").first().innerText(), /2435/);
  await sort.press("Enter");
  assert.match(await table.locator("tbody tr").first().innerText(), /2436/);
  const amount = table.getByText("1 068 000 ₽", { exact: true });
  assert.ok(
    await amount.evaluate(
      (node) =>
        node.scrollWidth <= node.clientWidth &&
        node.getBoundingClientRect().height <=
          parseFloat(getComputedStyle(node).lineHeight) + 1,
    ),
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    0,
  );
  const tab = page.locator("#design-category-blocks-conversion");
  if (await tab.isVisible()) await tab.click();
  else
    await page
      .locator("#content-blocks-category-select")
      .selectOption("blocks-conversion");
  assert.equal(new URL(page.url()).hash, "#blocks-conversion");
  const formats = page.getByRole("group", { name: "Формат обучения" });
  const first = formats.getByRole("radio", { name: "Самостоятельно" });
  const second = formats.getByRole("radio", { name: "С наставником" });
  assert.ok(await first.isChecked());
  assert.deepEqual(await formats.locator("dt").allTextContents(), [
    "Проверка заданий",
    "Консультации",
    "Проверка заданий",
    "Консультации",
  ]);
  const positions = () =>
    formats
      .locator("dd")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().top + scrollY),
      );
  const before = await positions();
  if (width >= 1000) assert.deepEqual(before.slice(0, 2), before.slice(2));
  else assert.ok(before[1] < before[2]);
  await formats.locator("li").last().click();
  assert.ok(await second.isChecked());
  await second.press("ArrowLeft");
  assert.ok(await first.isChecked());
  assert.deepEqual(await positions(), before);
  console.log("Verified Design interactions at " + width + "px");
}

async function checkEmptyCollection(label) {
  const hint = main.getByRole("status").filter({ hasText: label });
  await hint.waitFor();
  assert.ok(
    await hint.evaluate((node) => {
      const title = document.querySelector("main h1");
      const text = node.querySelector("h2");
      const style = getComputedStyle(text);
      const card = node.closest("section");
      const panel = getComputedStyle(card);
      return (
        panel.borderRadius === "16px" &&
        panel.borderTopWidth === "1px" &&
        panel.backgroundColor !== "rgba(0, 0, 0, 0)" &&
        style.textAlign === "center" &&
        style.color !== getComputedStyle(title).color &&
        Number(style.fontWeight) <= 500 &&
        parseFloat(style.fontSize) <
          parseFloat(getComputedStyle(title).fontSize) &&
        !node.querySelector("a, button, summary")
      );
    }),
  );
  await checkLayout();
}

async function exerciseStore() {
  const view = (story) => open("companies", story, "en");
  const field = (name) => main.getByLabel(name, { exact: true });
  const choose = async (label, option, search) => {
    await role("combobox", label).click();
    if (search) await page.locator("[cmdk-input]").fill(search);
    await page.getByRole("option", { name: option }).click();
  };
  await view("product-create");
  const block = (name) => main.locator('[data-ds-block="' + name + '"]');
  await block("ecommerce.product.store-form").waitFor();
  await block("ecommerce.attribute.store-select").waitFor();
  await field("Name").fill("Test illustration");
  await field("Search title").fill("Portfolio illustrations");
  const seo = main.locator('fieldset[aria-label="SEO"]');
  await seo.getByLabel("Russian", { exact: true }).click();
  await field("Search title").fill("Иллюстрации для портфолио");
  await seo.getByLabel("English", { exact: true }).click();
  assert.equal(
    await field("Search title").inputValue(),
    "Portfolio illustrations",
  );
  await field("Calculate by formula").check();
  await field("Quantity").fill("12");
  assert.match(await main.locator("output").last().innerText(), /1,200/);
  await field("Test unit price").fill("2.50");
  assert.match(await main.locator("output").last().innerText(), /30/);
  assert.equal(await field("Unit price").inputValue(), "");
  await field("Unit price").fill("15");
  await button("Add currency").click();
  await field("Unit price").last().fill("9.50");
  assert.equal(await field("Test unit price").count(), 0);
  await field("Quantity").fill("4");
  assert.match(await main.locator("output").last().innerText(), /60/);
  await button("New category").click();
  await block("ecommerce.category.store-form").waitFor();
  await field("Name").fill("Custom category");
  await button("Save").click();
  await button("New attribute").click();
  await block("ecommerce.attribute.store-form").waitFor();
  await block("ecommerce.attribute-key.store-select").waitFor();
  await button("New key").click();
  await block("ecommerce.attribute-key.store-form").waitFor();
  await field("Name").fill("Palette");
  await button("Save").click();
  await field("Palette").fill("Warm");
  await button("Save").click();
  await button("Save offer").click();
  await role("heading", "Test illustration").waitFor();
  await main.getByText("Warm", { exact: true }).waitFor();
  await main.getByText("Custom category", { exact: true }).first().waitFor();
  assert.equal(await main.getByText("Orders with this product").count(), 0);
  await checkLayout();
  await button("Edit offer").click();
  assert.equal(await field("Unit price").last().inputValue(), "9.50");
  assert.equal(
    await field("Search title").inputValue(),
    "Portfolio illustrations",
  );
  await choose("Offer type", "Currency exchange");
  await field("Buy rate").fill("98");
  await field("Sell rate").fill("97");
  await button("Save offer").click();
  await role("alert")
    .filter({ hasText: "Check the buy and sell rates." })
    .waitFor();
  await field("Sell rate").fill("99");
  await button("Save offer").click();
  await main.getByText("1 USD · 98 / 99 RUB").waitFor();
  await checkLayout();

  await view("product-detail");
  await button("Show next gallery image").click();
  await main
    .locator('[aria-label="Show gallery image 2"][aria-current="true"]')
    .waitFor();
  await button("Show previous gallery image").click();
  await main
    .locator('[aria-label="Show gallery image 1"][aria-current="true"]')
    .waitFor();
  await view("orders");
  const summary = button(/Набор открыток.*2/);
  await summary.hover();
  await page.getByText("Order items", { exact: true }).waitFor();
  await page.mouse.move(0, 0);
  await button(/ЗК-514/).click();
  const lines = main.getByRole("table");
  assert.equal(await lines.locator("tbody tr").count(), 3);
  assert.equal(await lines.locator("tbody img").count(), 3);
  assert.match(await lines.innerText(), /2,400/);
  await main
    .getByText(/15,700/)
    .first()
    .waitFor();
  await checkLayout();

  const chat = main.locator('[data-module="social"][data-model="thread"]');
  const send = async (text) => {
    await chat.locator("textarea").fill(text);
    await chat.locator("textarea").press("Enter");
    await chat.getByRole("log").getByText(text, { exact: true }).waitFor();
  };
  await main.locator("summary").getByText("INV-514", { exact: true }).click();
  await main.getByText("Wallet", { exact: true }).waitFor();
  await main.getByText("TX-514", { exact: true }).waitFor();
  await main.getByText("RC-514", { exact: true }).click();
  await checkLayout();
  await button("Change status").click();
  await choose("Order status", "Packaging");
  await button("Save status").click();
  await main.getByText("Packaging", { exact: true }).waitFor();
  await chat.locator('input[type="file"]').setInputFiles({
    name: "order-note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Ready to ship"),
  });
  await send("Your order is being packed");
  await page.goBack();
  await button(/ЗК-411/).click();
  await main.locator("summary").getByText("INV-411", { exact: true }).waitFor();
  assert.equal(
    await chat.getByRole("log").getByText("Your order is being packed").count(),
    0,
  );
  assert.equal(await main.locator('[data-model="transaction"]').count(), 0);
  await page.goBack();
  await button(/ЗК-514/).click();
  await chat.getByRole("log").getByText("Your order is being packed").waitFor();
  const attachment = chat.locator('a[download="order-note.txt"]');
  await attachment.waitFor();
  assert.equal(
    await attachment.evaluate(async (link) => (await fetch(link.href)).text()),
    "Ready to ship",
  );
  await main.getByText("Packaging", { exact: true }).waitFor();
  await view("employees");
  await button(/Мария Волкова/).click();
  await send("Please check the cover");
  await page.goBack();
  await button(/Игорь Орлов/).click();
  await role("heading", "Employee chat").waitFor();
  assert.equal(
    await chat.getByRole("log").getByText("Please check the cover").count(),
    0,
  );
  await page.goBack();
  await button(/Мария Волкова/).click();
  await chat.getByRole("log").getByText("Please check the cover").waitFor();
  await checkLayout();

  await view("employee-create");
  await field("Employee name").fill("Studio writer");
  await choose("Profile variant", "AI employee");
  assert.equal(await role("combobox", "Payout account").count(), 0);
  await button("Create employee").click();
  const payout = block("billing.wallet.employee-payout");
  await payout.waitFor();
  const payoutId = await payout.getAttribute("data-id");
  assert(payoutId);
  assert.notEqual(payoutId, "7402");
  await button("Edit employee").click();
  await field("Position or subtitle").fill("Copywriter");
  await button("Save changes").click();
  await payout.waitFor();
  assert.equal(await payout.getAttribute("data-id"), payoutId);
  await checkLayout();

  await view("task-create");
  await field("Task title").fill("Print proofs");
  await field("Description").fill("Select two designs");
  await choose("Task source", "Existing order");
  await choose("Order", /418-02/, "418");
  await button("Select · Task chat participants").click();
  await page.locator("[cmdk-input]").fill("Игорь");
  await page.getByRole("option", { name: /Игорь Орлов/ }).click();
  await page.keyboard.press("Escape");
  await button("Save task").click();
  await main.getByText("Select two designs", { exact: true }).waitFor();
  const thread = main.locator('[data-module="social"][data-model="thread"]');
  await thread.locator("textarea").fill("Proofs are ready");
  await thread.locator("textarea").press("Enter");
  await thread
    .getByRole("log")
    .getByText("Proofs are ready", { exact: true })
    .waitFor();
  await button("Edit task").click();
  assert.equal(await field("Task title").inputValue(), "Print proofs");
  await field("Task title").fill("Final proofs");
  await button("Save task").click();
  await role("heading", "Final proofs").waitFor();
  await thread
    .getByRole("log")
    .getByText("Proofs are ready", { exact: true })
    .waitFor();
  await checkLayout();
}

async function exerciseMoney() {
  await open("wallets");
  await role("heading", "Деньги").waitFor();
  assert.equal(await role("table", "Все кошельки").getByRole("row").count(), 5);
  assert.equal(await role("navigation", "Разделы счёта").count(), 0);
  await button(/Личный счёт.*4821/).click();
  await role("heading", "Личный счёт").waitFor();
  const header = main.locator(
    '[data-variant="content-wallet-accounts"] header',
  );
  assert.equal(await header.locator("code").innerText(), "4821");
  assert.equal(await header.locator("[aria-haspopup]").count(), 0);
  await button("Настройки счёта").click();
  await page.evaluate(() => window.scrollTo(0, 600));
  await button("Обмен").click();
  const exchangeTitle = main.locator("h2").first();
  await exchangeTitle.waitFor();
  const cardBox = await header.boundingBox();
  const titleBox = await exchangeTitle.boundingBox();
  assert.ok(titleBox.y >= cardBox.y + cardBox.height);
  await button("Баланс").click();
  const balance = role("region", "Остаток счёта");
  await button(/USD Доллар/).click();
  assert.match(await balance.innerText(), /1\s240,00 USD/);
  await button(/RUB Российский рубль/).click();
  assert.match(await balance.innerText(), /126\s480,50 RUB/);
  await button("Перевести").click();
  await role("heading", "Условия перевода").waitFor();
  await main.getByLabel("Основание").fill("Проверка перевода");
  await button("Получить котировку").click();
  await button("Подтвердить").click();
  await role("article", "Квитанция").waitFor();
  await button("Транзакции").click();
  await button(/Проверка перевода/).waitFor();
  const active = role("navigation", "Разделы счёта").locator(
    '[aria-current="page"]',
  );
  assert.equal(await active.innerText(), "Транзакции");
  const marker = active.locator("span[aria-hidden]");
  assert.equal(
    await marker.evaluate((node) => getComputedStyle(node).height),
    "4px",
  );
  assert.equal(await header.locator("code").innerText(), "4821");
  await button("Все кошельки").click();
  await expectFocus(button(/Личный счёт.*4821/));
  await button(/Резервный счёт.*2064/).click();
  await role("heading", "Резервный счёт").waitFor();
  assert.equal(await header.locator("code").innerText(), "2064");
  await button("Транзакции").click();
  await role("heading", "Операций пока нет.").waitFor();
  assert.equal(await button(/Проверка перевода/).count(), 0);
  await button("Все кошельки").click();
  await button(/Личный счёт.*4821/).click();
  await button("Транзакции").click();
  await button(/Проверка перевода/).click();
  await role("heading", /Квитанция №/).waitFor();
  await checkLayout();
  await openExample(
    pages.wallets[0],
    "transactions",
    "language:en;walletId:7819",
  );
  await role("heading", "Savings").waitFor();
  await role("heading", "No transactions yet.").waitFor();
  await button("All wallets").click();
  await button(/Personal account.*4821/).waitFor();
  await open("wallets", "transaction", "en");
  await role("heading", "Receipt #0418").waitFor();
  await open("wallets", "unavailable-transaction", "en");
  await role("alert", "").getByText("Transaction unavailable.").waitFor();
  await button("All transactions").click();
  await role("heading", "No transactions yet.").waitFor();
  await open("wallets", "transfer-without-bank", "en");
  await button("Open account settings").click();
  await button("Connect bank").waitFor();
  await checkLayout();
}

async function exerciseOrderProduct() {
  await open("orders", "default", "en");
  await role("link", /Order #a6df304c/).click();
  const planner = main.locator(
    '[data-ds-block="ecommerce.product.cart-default"][data-id="planner"]',
  );
  await planner.getByText("₽890 each").waitFor();
  await planner.getByText("Qty: 1").waitFor();
  await planner.getByText("890 ₽", { exact: true }).waitFor();
  assert.equal(await planner.getByRole("button").count(), 0);
  assert.equal(
    await main.getByText(/(?:Product|Price) unavailable/).count(),
    0,
  );
  const href = await planner.locator("a").last().getAttribute("href");
  const args = new URL(href, base).searchParams.get("args");
  assert.match(args, /productSlug:daily-planner/);
  await checkLayout();
  await openExample("ecommerce-module-product-slug", "default", args);
  await role("heading", "Daily planner").waitFor();
  await main
    .locator("#product-purchase")
    .getByText("₽890", { exact: true })
    .waitFor();
  await checkLayout();
}

async function exerciseCartCheckout() {
  const checkout = "rbac-module-subject-me-ecommerce-module-order-checkout";
  await openExample(checkout);
  await page.getByRole("button", { name: "Open cart", exact: true }).click();
  const cart = page.getByRole("dialog");
  await cart
    .getByRole("button", { name: "Increase Technical Consulting quantity" })
    .click();
  const href = await cart
    .getByRole("link", { name: "Proceed to checkout" })
    .getAttribute("href");
  assert.match(href, /-checkout--default&args=.*cartQuantity:2/);
  const args = new URL(href, base).searchParams.get("args");
  for (const step of ["", "-payment", "-confirmation"]) {
    await openExample(checkout + step, "default", args);
    assert.equal(
      await main.locator('[data-ds-block="host.layout.profile"]').count(),
      0,
    );
    await main.getByText("$450", { exact: true }).first().waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Open cart", exact: true })
        .innerText(),
      step === "-confirmation" ? "" : "2",
    );
    await checkLayout();
  }
}

async function exerciseProfile(width) {
  const nav = role("navigation", "Account navigation");
  await open("settings", "privacy", "en");
  assert.deepEqual(await nav.getByRole("link").allTextContents(), [
    "Profile",
    "Sign-in methods",
    "Money",
    "Orders",
    "Data and privacy",
  ]);
  assert.equal(
    await nav.locator('[aria-current="page"]').textContent(),
    "Data and privacy",
  );
  const account = page.getByRole("button", { name: "Alex, Account menu" });
  await account.click();
  const menu = page.getByRole("menu");
  const items = menu.getByRole("menuitem");
  const identity = items.first();
  await identity.getByText("Public profile").waitFor();
  assert.match(await identity.innerText(), /alex@example.com/);
  const publicLink = new URL(await identity.getAttribute("href"), base);
  assert.equal(publicLink.origin, base.origin);
  assert.equal(publicLink.pathname, "/");
  assert.deepEqual(
    [...publicLink.searchParams],
    [
      [
        "path",
        "/story/modules-host-models-page-singlepage-social-module-profile-slug-author--profile",
      ],
      ["args", "language:en"],
    ],
  );
  assert.deepEqual((await items.allInnerTexts()).slice(1), [
    "Companies",
    "Articles",
    "Orders",
    "Chats",
    "Account",
    "Sign out",
  ]);
  for (const [label, key] of [
    ["Companies", "companies"],
    ["Articles", "publications"],
    ["Orders", "orders"],
    ["Chats", "chats"],
    ["Account", "settings"],
  ]) {
    const target = menu.getByRole("menuitem", { name: label, exact: true });
    assert.equal(await target.getAttribute("target"), "_top");
    assert(
      (await target.getAttribute("href")).endsWith(
        pages[key][0] + "--default&args=language:en",
      ),
    );
  }
  await page.keyboard.press("Escape");
  await openExample(
    "social-module-profile-slug-author",
    "profile",
    publicLink.searchParams.get("args"),
  );
  await role("heading", "Alex").waitFor();
  await main.getByText("@alex").waitFor();
  assert(!(await main.innerText()).includes("alex@example.com"));
  await checkLayout();
  await open("settings", "member", "en");
  await account.click();
  await menu.waitFor();
  assert.deepEqual((await items.allInnerTexts()).slice(1), [
    "Companies",
    "Orders",
    "Chats",
    "Account",
    "Sign out",
  ]);
  await page.keyboard.press("Escape");
  for (const key of ["chats", "publications"]) {
    await open(key, "default", "en");
    assert.equal(await nav.count(), 0);
    await checkLayout();
  }
  await open("orders", "default", "en");
  assert.equal(
    await nav.locator('[aria-current="page"]').innerText(),
    "Orders",
  );
  assert.equal(await button(/receipt|Repeat order/i).count(), 0);
  const orderId = "SPS-2026-1042";
  await role("link", /Order #SPS-2026-1042/).click();
  await button("Repeat order").click();
  const checkout = await role("link", "Continue to checkout").getAttribute(
    "href",
  );
  assert(checkout.endsWith("orderId:" + orderId));
  await openExample(
    "rbac-module-subject-me-ecommerce-module-order-checkout",
    "default",
    new URL(checkout, base).searchParams.get("args"),
  );
  await role("heading", /SPS-2026-1042/).waitFor();
  assert.equal(
    await main.locator('[data-ds-block="host.layout.profile"]').count(),
    0,
  );
  await checkLayout();
  await open("settings", "privacy", "en");
  await main.getByText("Before you share a file").waitFor();
  assert.equal(await main.locator("details").count(), 0);
  await open("orders", "subscription", "en");
  await button("Turn off auto-renewal").waitFor();
  const log = role("log", "Messages");
  const input = main.locator("textarea");
  await input.fill("When is the next payment?");
  await input.press("Enter");
  await log.getByText("When is the next payment?").waitFor();
  if (width < 610) await button("Discussions").click();
  await button("New discussion").click();
  await role("textbox", "Discussion title").fill("Terms");
  await button("Create").click();
  await role("heading", "Terms").waitFor();
  assert.equal(await log.getByText("When is the next payment?").count(), 0);
  if (width < 610) await button("Discussions").click();
  await button(/Main conversation/).click();
  await log.getByText("When is the next payment?").waitFor();
  await checkLayout();
  await open("companies", "task-detail", "en");
  const responders = role("group", "Active responder");
  assert.equal(await responders.getByRole("radio").count(), 2);
  assert(await role("radio", "Ассистент студии").isChecked());
  await input.fill("Review the cover");
  await role("radio", "Мария Волкова").check();
  assert.equal(await input.inputValue(), "Review the cover");
  await main.getByText("Responding · Мария Волкова").waitFor();
  await input.press("Enter");
  await log.getByText("Review the cover").waitFor();
  await input.fill("Unsent follow-up");
  await button("Activity").click();
  await main.getByText(/Started responding/).waitFor();
  await button("Chat").click();
  assert.equal(await input.inputValue(), "Unsent follow-up");
  await log.getByText("Review the cover").waitFor();
  assert(await role("radio", "Мария Волкова").isChecked());
  await checkLayout();
  await open("companies", "company-balance", "en");
  assert.equal(await nav.count(), 0);
  const sections = role("navigation", "Account sections");
  await sections.getByRole("button", { name: "Transactions" }).click();
  await sections.getByRole("button", { name: "Account settings" }).click();
  await sections.getByRole("button", { name: "Balance" }).click();
  await checkLayout();
}

async function exercise(width) {
  await open("companies", "empty");
  await checkEmptyCollection("У вас пока нет компаний.");
  await button("Создать компанию").press("Enter");
  assert(await button("Создать компанию").isDisabled());
  await role("textbox", "Название компании").fill("Летняя мастерская");
  await button("Создать компанию").click();
  await role("navigation", "Настройки компании").waitFor();
  await role("heading", "Настройки магазина").waitFor();
  await checkLayout();
  await page.goBack();
  await button(/Летняя мастерская/).press("Enter");
  await page.goBack();
  await expectFocus(button(/Летняя мастерская/));

  await open("orders", "empty");
  await checkEmptyCollection("Заказов пока нет.");
  await open("orders");
  assert.equal(await role("list", "Заказы").getByRole("link").count(), 6);
  await role("link", /Заказ №43db82a7.*Маркетинговая стратегия/).press("Enter");
  await main.getByText("Разбор кампании", { exact: true }).waitFor();
  const campaignLine = main.locator(
    '[data-ds-block="ecommerce.product.cart-default"][data-id="review"]',
  );
  await campaignLine.getByText("1 500 ₽ за шт.", { exact: true }).waitFor();
  await campaignLine.getByText("2 шт.", { exact: true }).waitFor();
  await campaignLine.getByText("3 000 ₽", { exact: true }).waitFor();
  const question = "Какие каналы включены в разбор?";
  const customerChat = main.locator(
    '[data-ds-block="social.widget.chat-overview-default"]',
  );
  await customerChat.locator("textarea").fill(question);
  await customerChat.locator("textarea").press("Enter");
  await customerChat.getByRole("log").getByText(question).waitFor();
  await page.goBack();
  await expectFocus(role("link", /Заказ №43db82a7/));
  await role("link", /Заказ №a6df304c/).press("Enter");
  await button("Скачать чек").waitFor();
  await main.locator("dl").getByText("890 ₽", { exact: true }).waitFor();
  assert.equal(await customerChat.getByText(question).count(), 0);
  await page.goBack();
  await expectFocus(role("link", /Заказ №a6df304c/));
  await role("link", /Заказ №43db82a7/).press("Enter");
  await customerChat.getByRole("log").getByText(question).waitFor();

  await open("chats");
  const chatView = (part) =>
    main.locator(
      '[data-ds-block="rbac.subject.social-module-profile-chat-' +
        part +
        '-default"] [data-ds-block="social.chat.chat-' +
        part +
        '-default"]',
    );
  await chatView("list").waitFor();
  const search = role("searchbox", "Поиск чатов");
  await search.fill("нет такой беседы");
  await button("Сбросить поиск").click();
  await search.fill("без названия");
  await button(/Чат без названия/).press("Enter");
  await role("heading", "Без названия").waitFor();
  await chatView("overview").waitFor();
  await main.getByText("Сообщений пока нет").waitFor();
  const thread = main.locator(
    '[data-module="social"][data-model="thread"][data-variant][data-id]',
  );
  await thread.getByRole("textbox", { name: "Сообщение" }).fill("Проверка");
  await thread.locator('input[type="file"]').setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Text"),
  });
  await button("Отправить сообщение").click();
  const sent = thread.locator(
    '[data-module="social"][data-model="message"][data-id][data-variant]',
  );
  await sent.getByText("Проверка").waitFor();
  await sent
    .locator(
      '[data-module="file-storage"][data-model="file"][data-id][data-variant]',
    )
    .waitFor();
  await checkLayout();
  await open("chats", "with-messages");
  if (width < 1024) await button("К списку чатов").click();
  else await button("Поиск чатов").click();
  await search.fill("Разраб");
  await button(/Разработка/).press("Enter");
  await role("heading", "Разработка").waitFor();
  await checkLayout();
  if (width < 1024) {
    await button("К списку чатов").click();
    await expectFocus(button(/Разработка/));
    assert.equal(await search.inputValue(), "Разраб");
  } else assert(await search.isVisible());

  await openExample(
    "ecommerce-module-product-slug",
    "deposit",
    "showComposition:true",
  );
  const composition = page.getByRole("navigation", {
    name: "Deposit composition",
  });
  await composition.getByText("billing.wallet.deposit-option").waitFor();
  assert.match(await composition.innerText(), /stores-to-products/);
  const links = await composition
    .getByRole("link")
    .evaluateAll((items) =>
      items.map(
        (item) =>
          new URL(item.href).searchParams.get("path").split("/story/")[1],
      ),
    );
  const { entries } = await (
    await page.request.get(new URL("index.json", base).href)
  ).json();
  assert.equal(links.length, 8);
  for (const id of links) assert(entries[id], id);
  await checkLayout();
  await open("topup");
  const deposit = main.locator('[data-variant="deposit-find"]');
  const add = deposit.getByRole("button", {
    name: "Добавить в корзину",
    exact: true,
  });
  const amount = deposit.getByRole("textbox", { name: /^Сумма/ });
  assert.equal(await amount.inputValue(), "1000");
  const receipt = deposit.locator("aside");
  const direct = receipt.getByRole("button", { name: "Перейти к оплате" });
  assert(
    await receipt
      .getByRole("button", { name: "Добавить в корзину" })
      .isVisible(),
  );
  assert.equal(await deposit.locator("details,select").count(), 0);
  await deposit.getByRole("radio", { name: "Банк Б" }).check();
  assert.equal(await amount.inputValue(), "1000");
  assert.match(await receipt.innerText(), /9157/);
  assert.equal(
    await deposit.getByRole("radio", { name: /Накопления/ }).count(),
    0,
  );
  await deposit.getByRole("radio", { name: "PayKeeper" }).check();
  await direct.click();
  const review = page.getByRole("dialog", { name: "Проверка платежа" });
  assert.match(await review.innerText(), /Банк Б · PayKeeper/);
  await page.keyboard.press("Escape");
  await deposit.getByRole("radio", { name: "Банк А" }).check();
  await deposit.getByRole("radio", { name: /Накопления/ }).check();
  await deposit
    .getByRole("button", { name: "500 ₽", exact: true })
    .press("Enter");
  assert.equal(await amount.inputValue(), "500");
  assert.match(await deposit.innerText(), /84\s500,00\s₽/u);
  await checkLayout();
  await amount.fill("0");
  assert(await direct.isDisabled());
  assert(await add.isDisabled());
  await amount.fill("720,50");
  assert.match(await main.innerText(), /720,50\s₽/);
  await add.click();
  const cart = page.getByRole("dialog", { name: "Корзина" });
  assert.match(await cart.innerText(), /Банк А · PayKeeper/);
  await cart.getByRole("button", { name: "Закрыть" }).click();
  assert(await receipt.getByRole("radio", { name: "PayKeeper" }).isDisabled());
  await page.locator('[data-ds-block="ecommerce.cart.button-default"]').click();
  await cart.getByRole("button", { name: "Удалить" }).click();
  await cart.waitFor({ state: "hidden" });
  assert(await deposit.getByRole("radio", { name: /Накопления/ }).isChecked());
  await direct.click();
  const checkout = page.getByRole("dialog", { name: "Проверка платежа" });
  assert.match(await checkout.innerText(), /7819/);
  assert.match(await checkout.innerText(), /720,50\s₽/);
  await checkout.getByRole("button", { name: "Оплатить 720,50 ₽" }).click();
  await checkout.getByText(/В этом примере платёж не отправляется/).waitFor();
  await checkout.getByRole("button", { name: "Изменить данные" }).click();
  await page.keyboard.press("Escape");
  await checkout.waitFor({ state: "hidden" });
  assert.equal(await amount.inputValue(), "720,50");

  await open("wallets", "empty");
  await checkEmptyCollection("Счетов пока нет");
  await open("wallets", "new-wallet");
  await button(/8ca3/).press("Enter");
  await role("heading", "Основной счёт").waitFor();
  await button(/USD Доллар/).waitFor();
  await button(/EUR Евро/).waitFor();
  await role("region", "Остаток счёта")
    .getByText("0 RUB", { exact: true })
    .waitFor();
  await button("Транзакции").click();
  await role("heading", "Операций пока нет.").waitFor();
  await button("Обмен").click();
  await main.getByText("Обменов пока нет.").waitFor();
  await button("Настройки счёта").click();
  const walletName = role("textbox", "Название счёта");
  assert(await button("Сохранить название").isDisabled());
  await walletName.fill("Путешествия");
  await button("Сохранить название").click();
  await role("heading", "Путешествия").waitFor();
  await main.getByText("Сохранено.", { exact: true }).waitFor();
  assert(await button("Подключить банк").isDisabled());
  await role("combobox", "Обслуживающий банк").click();
  await page.getByRole("option", { name: "Демо-банк #448" }).click();
  await button("Подключить банк").click();
  await button("Убрать «EUR · Евро»").click();
  await button("Сохранить валюты").click();
  await button("Баланс").click();
  assert.equal(await button(/EUR Евро/).count(), 0);
  await button(/USD Доллар/).click();
  await button("Перевести").waitFor();
  await page.goBack();
  await expectFocus(button(/Путешествия.*8ca3/));
  await open("wallets");
  await button(/4821/).press("Enter");
  await button("Обмен").click();
  await role("heading", "Котировка банка").waitFor();
  await page.goBack();
  await expectFocus(button(/4821/));

  await open("settings");
  await role("textbox", "Имя").fill("Алекс");
  await button("Сохранить профиль").click();
  await main.getByText("Профиль сохранён.").waitFor();
  await page.getByRole("button", { name: "Алекс, меню аккаунта" }).click();
  await page.getByRole("menuitem", { name: /Публичный профиль/ }).click();
  await role("heading", "Алекс").waitFor();
  await main.getByText("@alex").waitFor();
  assert.equal(await main.locator("aside").count(), 0);
  await page.goBack();
  await role("textbox", "Имя").waitFor();
  assert.equal(await role("textbox", "Имя").inputValue(), "Алекс");
  await button("Выйти").click();
  await role("link", "Войти снова").waitFor();

  for (const [state, action, route] of [
    ["guest", "Sign in", "authentication-select-method--default"],
    ["no-profile", "Profile settings", "subject-me-settings--default"],
    ["error", "Try again", null],
  ]) {
    await open("publications", state, "en");
    const control = role(route ? "link" : "button", action);
    if (route) assert((await control.getAttribute("href")).includes(route));
    assert(
      await control.evaluate((node) => {
        const card = node.closest("section");
        const bounds = node.getBoundingClientRect();
        const panel = card.getBoundingClientRect();
        const centered =
          Math.abs(bounds.x + bounds.width / 2 - panel.x - panel.width / 2) < 1;
        return (
          centered &&
          getComputedStyle(card.querySelector("h2")).textAlign === "center" &&
          getComputedStyle(card.querySelector("p")).textAlign === "center"
        );
      }),
    );
    await checkLayout();
  }

  await open("publications");
  assert.equal(await main.getByRole("combobox").count(), 0);
  const articles = role("list", "Статьи");
  assert.equal(await articles.getByRole("listitem").count(), 4);
  assert.equal(await button(/Удалить статью/).count(), 0);
  const article = button(/Дизайн-система в работе/);
  const edge = await article.evaluate((node) => {
    const bounds = node.getBoundingClientRect();
    const row = node.closest("li").getBoundingClientRect();
    return {
      fullWidth: bounds.left === row.left && bounds.right === row.right,
      x: bounds.width - 4,
      y: bounds.height / 2,
    };
  });
  assert(edge.fullWidth);
  const position = { x: edge.x, y: edge.y };
  await article.hover({ position });
  await page.waitForFunction(
    (node) => getComputedStyle(node).backgroundColor !== "rgba(0, 0, 0, 0)",
    await article.elementHandle(),
  );
  await article.click({ position });
  const remove = button("Удалить статью · Дизайн-система в работе");
  await expectDanger(remove);
  await remove.press("Enter");
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Отмена" }).click();
  await expectFocus(remove);
  await page.goBack();
  await expectFocus(article);
  assert.equal(await articles.getByRole("listitem").count(), 4);
  await page.goForward();
  await remove.click();
  await dialog.getByRole("button", { name: "Удалить", exact: true }).click();
  await remove.waitFor({ state: "detached" });
  assert.equal(await articles.getByRole("listitem").count(), 3);
  assert.equal(await article.count(), 0);
  await expectFocus(button("Новая статья"));
  await checkLayout();
  await open("publications", "empty");
  await checkEmptyCollection("Статей пока нет.");
  assert.equal(await main.getByRole("combobox").count(), 0);
  await button("Новая статья").click();
  await role("radio", "Черновик").click();
  await role("textbox", "Заголовок").fill("Новый выпуск");
  await button("Сохранить черновик").click();
  await page.goBack();
  await button(/Новый выпуск.*Черновик/).click();
  assert.equal(await role("textbox", "Заголовок").inputValue(), "Новый выпуск");
  await role("radio", "Опубликована").click();
  const body = role("textbox", "Текст статьи");
  await body.fill("Что изменилось в этом выпуске.");
  await button("Опубликовать статью").click();
  await page.goBack();
  await button(/Новый выпуск.*Опубликована/).waitFor();
}
try {
  if (snapshots) await mkdir(snapshots, { recursive: true });
  for (const width of [390, 1500]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 940 });
    if (width === 1500) await exerciseDesignBookmarks();
    await exerciseDesign(width);
    await exerciseFaq();
    await exerciseProductAndArticle();
    await exerciseMoney();
    await exerciseOrderProduct();
    await exerciseCartCheckout();
    await exerciseProfile(width);
    await exerciseStore();
    await exercise(width);
    for (const [key, [, ru, en]] of Object.entries(pages)) {
      for (const state of ["default", "english", "loading", "error"]) {
        await open(
          key,
          state === "english" ? "default" : state,
          state === "english" ? "en" : "ru",
        );
        await checkLayout();
        const title = main.locator("h1");
        assert.equal(await title.innerText(), state === "english" ? en : ru);
        assert.equal(
          await title.evaluate((node) => getComputedStyle(node).fontSize),
          "30px",
        );
        if (state === "loading") {
          const message = main.getByText("Загрузка…");
          await message.waitFor();
          if (["publications", "companies", "wallets", "orders"].includes(key))
            assert((await message.boundingBox()).width <= 1);
          if (key === "publications") {
            const placeholders = main
              .getByRole("status")
              .filter({ hasText: "Загрузка…" })
              .locator("[aria-hidden] > div");
            assert.equal(await placeholders.count(), 4);
          }
        } else if (state === "error") {
          await button("Повторить").press("Enter");
          await main.getByRole("alert").waitFor({ state: "detached" });
        } else if (snapshots)
          await page.screenshot({
            path: join(snapshots, key + "-" + state + "-" + width + ".png"),
            fullPage: true,
            animations: "disabled",
          });
      }
    }
    console.log("Verified seven work pages at " + width + "px");
  }
  assert.deepEqual(failures, []);
} catch (error) {
  console.error(
    page.url(),
    failures,
    await main.innerText({ timeout: 1000 }).catch(() => ""),
  );
  throw error;
} finally {
  await browser.close();
}
