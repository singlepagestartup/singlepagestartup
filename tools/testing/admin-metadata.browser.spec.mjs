/**
 * BDD Suite: metadata, Page SEO and Profile Skills in both SPS admin UIs.
 * Given: an authenticated test administrator and disposable records in the connected dev database.
 * When: the administrator edits models, saves JSON, previews Page SEO and adds Skills.
 * Then: the visible forms, real SDK responses and persisted records follow the same contracts.
 */
import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { choose, launchBrowser, newContext } from "./browser-chromium.mjs";
import { startBrowserServers } from "./browser-servers";
import { session } from "./authentication/session.mjs";
import { openAdminDashboard } from "./administration/dashboard-steps.mjs";

let servers, browser, fixture;
const records = [
  {
    module: "blog",
    model: "article",
    title: "Article",
    relation: "categories-to-articles",
  },
  {
    module: "ecommerce",
    model: "product",
    title: "Product",
    relation: "products-to-attributes",
  },
  {
    module: "social",
    model: "profile",
    title: "Profile",
    relation: "profiles-to-skills",
  },
  {
    module: "host",
    model: "page",
    title: "Page",
    relation: "pages-to-layouts",
  },
];

async function localServers() {
  const host = process.env.SPS_BROWSER_REUSE_HOST;
  const api = process.env.SPS_BROWSER_REUSE_API;
  if (!host && !api) return startBrowserServers();
  if (
    !host ||
    !api ||
    [host, api].some((value) => {
      const url = new URL(value);
      return (
        url.origin !== value ||
        !["127.0.0.1", "localhost"].includes(url.hostname)
      );
    })
  )
    throw new Error("Specify both local origins to reuse browser test servers");
  return { host, api, stop: async () => {} };
}

beforeAll(async () => {
  servers = await localServers();
  process.env.API_SERVICE_URL = servers.api;
  process.env.NEXT_PUBLIC_API_SERVICE_URL = servers.api;
  process.env.HOST_SERVICE_URL = servers.host;
  const { createAdminMetadataFixture } =
    await import("./admin-metadata-fixture");
  fixture = await createAdminMetadataFixture(servers.api);
  browser = await launchBrowser();
}, 420000);

afterEach(async () => {
  for (const context of browser?.contexts() ?? []) await context.close();
}, 30000);

afterAll(async () => {
  try {
    await browser?.close();
  } finally {
    try {
      await fixture?.cleanup();
    } finally {
      await servers?.stop();
    }
  }
}, 120000);

async function openBrowser() {
  const context = await newContext(browser, servers);
  await context.addCookies([
    { name: "rbac.subject.jwt", value: fixture.adminJwt, url: servers.host },
  ]);
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  return page;
}

async function visit(page, path) {
  const response = await page.goto(path, {
    waitUntil: "domcontentloaded",
    timeout: 180000,
  });
  expect(response?.ok()).toBe(true);
}

async function v2List(page, record) {
  await visit(page, `/ru/admin/${record.module}/${record.model}`);
  await page
    .getByRole("heading", { name: record.title, exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Add new", exact: true }).waitFor();
}

async function v2Edit(page, record, id) {
  await v2List(page, record);
  await page.getByPlaceholder("Search entities...").fill(id);
  await page.getByText("Page 1 of 1 (1 total)", { exact: true }).waitFor();
  const row = page
    .getByRole("article")
    .filter({ has: page.getByText(id, { exact: true }) });
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit", exact: true });
  await dialog
    .getByRole("heading", { name: `Update ${record.title}`, exact: true })
    .waitFor();
  return dialog;
}

async function legacyEdit(page, record, id) {
  const dashboard = page.locator('section[data-variant="admin"]');
  if (!(await dashboard.isVisible())) await openAdminDashboard(page);
  await dashboard
    .getByRole("button", { name: record.module, exact: true })
    .click();
  const panel = dashboard.locator('[data-component="admin"]');
  await panel
    .getByRole("button", { name: record.model, exact: true })
    .and(panel.locator("button[data-active]"))
    .click();
  const table = dashboard
    .locator(
      `[data-module="${record.module}"][data-model="${record.model}"][data-variant="admin-table"]`,
    )
    .filter({ has: page.getByPlaceholder("Search...") });
  await table.getByPlaceholder("Search...").fill(id);
  const row = table.locator(
    `[data-variant="admin-table-row"][data-id="${id}"]`,
  );
  await row.getByRole("button", { name: id, exact: true }).waitFor();
  await table.getByText("Page 1 • 1–1 of 1", { exact: true }).waitFor();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit", exact: true });
  await dialog.getByText(`Update ${record.model}`, { exact: true }).waitFor();
  return dialog;
}

async function closeDialog(dialog) {
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
}

async function assertGeneric(dialog, value) {
  const json = dialog.getByRole("textbox", {
    name: "Metadata JSON",
    exact: true,
  });
  await json.waitFor();
  expect(JSON.parse(await json.inputValue())).toEqual(value);
  expect(
    await dialog
      .getByRole("heading", { name: "SEO metadata", exact: true })
      .count(),
  ).toBe(0);
  expect(
    await dialog.getByRole("tab", { name: "SEO", exact: true }).count(),
  ).toBe(0);
}

async function assertTabs(dialog, names) {
  const tabs = dialog.getByRole("tablist", { name: "Record" }).getByRole("tab");
  await tabs.first().waitFor();
  expect(
    (await tabs.allTextContents()).map((text) =>
      text.trim().replace(/\s*\d+$/, ""),
    ),
  ).toEqual(names);
}

function waitForWrite(page, path, method, options) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === method &&
      new URL(response.url()).pathname === path,
    options,
  );
}

/**
 * BDD Scenario: ordinary JSON belongs to Details and Page alone has SEO.
 * Given: one saved record of each model.
 * When: an administrator opens the actual edit forms in legacy and Admin V2.
 * Then: fields precede relations, general metadata is available and only Page exposes SEO settings.
 */
test("Обе админки показывают общий JSON у Article, Product, Profile и SEO у Page", async () => {
  const page = await openBrowser();
  for (const record of records) {
    const dialog = await v2Edit(page, record, fixture.ids[record.model]);
    if (record.model === "page") {
      await assertTabs(dialog, ["Details", "SEO", "Relations"]);
      await dialog.getByRole("tab", { name: "SEO", exact: true }).click();
      await dialog
        .getByRole("heading", { name: "Search preview", exact: true })
        .waitFor();
    } else {
      await assertTabs(dialog, ["Details", "Relations"]);
      await assertGeneric(dialog, fixture.genericMetadata);
      await dialog.getByRole("tab", { name: /^Relations/ }).click();
      await dialog
        .getByRole("tablist", { name: "Relations", exact: true })
        .waitFor();
    }
    await closeDialog(dialog);
  }
  await session(page, true);
  for (const record of records) {
    const dialog = await legacyEdit(page, record, fixture.ids[record.model]);
    const heading = record.model === "page" ? "SEO metadata" : "Metadata";
    await dialog.getByRole("heading", { name: heading, exact: true }).waitFor();
    await dialog
      .getByRole("button", { name: record.relation, exact: true })
      .waitFor();
    if (record.model !== "page")
      await assertGeneric(dialog, fixture.genericMetadata);
    else
      for (const name of ["Title", "Description", "Keywords"])
        await dialog.getByRole("group", { name, exact: true }).waitFor();
    const ordering = await dialog.ariaSnapshot();
    expect(ordering.indexOf(`heading "${heading}"`)).toBeGreaterThanOrEqual(0);
    expect(ordering.indexOf(`heading "${heading}"`)).toBeLessThan(
      ordering.indexOf(`button "${record.relation}"`),
    );
    await closeDialog(dialog);
  }
}, 420000);

/**
 * BDD Scenario: editable JSON persists through real creation and update.
 * Given: a new hidden Article without public GET permission.
 * When: JSON is saved, invalid JSON is submitted and a valid change is saved.
 * Then: the API keeps the previous value on invalid input and both admins read the update.
 */
test("Article сохраняет произвольный JSON, отклоняет ошибочный и открывается в legacy", async () => {
  const page = await openBrowser();
  const record = records[0];
  await v2List(page, record);
  await page.getByRole("button", { name: "Add new", exact: true }).click();
  const create = page.getByRole("dialog").last();
  await create
    .getByRole("heading", { name: "Create Article", exact: true })
    .waitFor();
  await create
    .getByRole("textbox", { name: "Admin Title", exact: true })
    .fill(fixture.roundtripSlug);
  await create.getByPlaceholder("Type title").first().fill("Проверка JSON");
  await create.getByPlaceholder("Type title").nth(1).fill("JSON verification");
  await create
    .getByRole("textbox", { name: "Slug", exact: true })
    .fill(fixture.roundtripSlug);
  await choose(page, create, "Variant", "hidden");
  await create
    .getByRole("checkbox", { name: /Создать публичное GET-разрешение/ })
    .uncheck();
  const initial = { verification: { value: "roundtrip" } };
  await create
    .getByRole("textbox", { name: "Metadata JSON", exact: true })
    .fill(JSON.stringify(initial));
  const [created] = await Promise.all([
    waitForWrite(page, "/api/blog/articles", "POST"),
    create.getByRole("button", { name: "Create", exact: true }).click(),
  ]);
  expect(created.status()).toBe(201);
  const article = await fixture.roundtrip();
  expect(article.metadata).toEqual(initial);
  expect(article.variant).toBe("hidden");
  const edit = await v2Edit(page, record, article.id);
  await assertGeneric(edit, initial);
  const json = edit.getByRole("textbox", {
    name: "Metadata JSON",
    exact: true,
  });
  await json.fill("{broken json");
  await edit.getByRole("alert").waitFor();
  const [unexpected] = await Promise.all([
    waitForWrite(page, `/api/blog/articles/${article.id}`, "PATCH", {
      timeout: 1500,
    }).catch((error) => {
      if (error.name !== "TimeoutError") throw error;
      return null;
    }),
    edit.getByRole("button", { name: "Save Changes", exact: true }).click(),
  ]);
  expect(unexpected).toBeNull();
  expect((await fixture.roundtrip()).metadata).toEqual(initial);
  const updated = { verification: { value: "roundtrip-updated" } };
  await json.fill(JSON.stringify(updated));
  const [saved] = await Promise.all([
    waitForWrite(page, `/api/blog/articles/${article.id}`, "PATCH"),
    edit.getByRole("button", { name: "Save Changes", exact: true }).click(),
  ]);
  expect(saved.ok()).toBe(true);
  await assertGeneric(await v2Edit(page, record, article.id), updated);
  await session(page, true);
  await assertGeneric(await legacyEdit(page, record, article.id), updated);
}, 240000);

/**
 * BDD Scenario: Page owns SEO and templates read localized fields from the actual article.
 * Given: a static Page SEO configuration and a dynamic Page with linked Metadata.
 * When: the editor changes a draft title and switches the dynamic preview language.
 * Then: Page preview reacts, uses localized article titles and ignores old article SEO JSON.
 */
test("SEO Page обновляет черновик и разрешает маски Article на русском и английском", async () => {
  const page = await openBrowser();
  const record = records[3];
  let dialog = await v2Edit(page, record, fixture.ids.page);
  await dialog.getByRole("tab", { name: "SEO", exact: true }).click();
  await dialog
    .getByText(fixture.pageTitle.ru, { exact: true })
    .first()
    .waitFor();
  const draft = "BDD SEO draft title";
  await dialog.getByRole("textbox", { name: /^SEO title/ }).fill(draft);
  await dialog.getByText(draft, { exact: true }).first().waitFor();
  // Closing and reopening verifies that the preview changed a draft only.
  await closeDialog(dialog);
  dialog = await v2Edit(page, record, fixture.ids.page);
  await dialog.getByRole("tab", { name: "SEO", exact: true }).click();
  await dialog
    .getByText(fixture.pageTitle.ru, { exact: true })
    .first()
    .waitFor();
  expect(
    await dialog.getByRole("textbox", { name: /^SEO title/ }).inputValue(),
  ).toBe(fixture.pageTitle.ru);
  await closeDialog(dialog);
  dialog = await v2Edit(page, record, fixture.ids.dynamicPage);
  await dialog.getByRole("tab", { name: "SEO", exact: true }).click();
  await dialog
    .getByRole("textbox", { name: "Preview path", exact: true })
    .fill(fixture.articlePath);
  for (const [locale, label] of [
    ["ru", "Russian (ru)"],
    ["en", "English (en)"],
  ]) {
    await choose(page, dialog, "Content language", label);
    await dialog
      .getByText(`${fixture.title[locale]} — BDD`, { exact: true })
      .first()
      .waitFor();
    await dialog
      .getByText(fixture.subtitle[locale], { exact: true })
      .first()
      .waitFor();
    await dialog
      .getByText("Current source · Linked Metadata template", { exact: true })
      .first()
      .waitFor();
    expect(
      await dialog.getByRole("textbox", { name: /^SEO title/ }).inputValue(),
    ).toBe("");
    expect(
      await dialog.getByText("Legacy metadata value", { exact: true }).count(),
    ).toBe(0);
  }
}, 240000);

/**
 * BDD Scenario: Profile → Skills can be created from each admin panel.
 * Given: a saved Profile and two unlinked Skills.
 * When: Add new opens the relation form and the editor chooses a Skill.
 * Then: the current Profile is already selected and the new relation is saved and visible.
 */
test("Profile → Skills имеет Add new в обеих админках и предвыбирает открытый Profile", async () => {
  const page = await openBrowser();
  const record = records[2];
  for (const [index, mode] of ["v2", "legacy"].entries()) {
    let profileDialog;
    if (mode === "v2") {
      profileDialog = await v2Edit(page, record, fixture.ids.profile);
      await profileDialog.getByRole("tab", { name: /^Relations/ }).click();
      await profileDialog
        .getByRole("tab", { name: "Skills", exact: true })
        .click();
    } else {
      await session(page, true);
      profileDialog = await legacyEdit(page, record, fixture.ids.profile);
    }
    const table =
      mode === "v2"
        ? profileDialog.getByRole("tabpanel", { name: "Skills", exact: true })
        : profileDialog.locator(
            '[data-module="social"][data-relation="profiles-to-skills"][data-variant="admin-table"]',
          );
    await table.getByRole("button", { name: "Add new", exact: true }).click();
    const relation = page
      .getByRole("dialog")
      .filter({ has: page.getByPlaceholder("Select skill") });
    const selectedProfile = relation
      .getByRole("option")
      .filter({ hasText: fixture.profileTitle });
    await selectedProfile.waitFor();
    expect(await selectedProfile.getAttribute("data-is-selected")).toBe("true");
    await relation
      .getByPlaceholder("Select skill")
      .fill(fixture.skillTitles[index]);
    const skill = relation
      .getByRole("option")
      .filter({ hasText: fixture.skillTitles[index] });
    await skill.click();
    const [response] = await Promise.all([
      waitForWrite(page, "/api/social/profiles-to-skills", "POST"),
      relation.getByRole("button", { name: "Create", exact: true }).click(),
    ]);
    expect(response.status()).toBe(201);
    const links = await fixture.skillLinks();
    const link = links.find(
      (item) => item.skillId === fixture.ids.skills[index],
    );
    expect(link?.profileId).toBe(fixture.ids.profile);
    expect(link?.skillId).toBe(fixture.ids.skills[index]);
    await closeDialog(relation);
    if (mode === "v2") {
      const row = table.getByRole("article").filter({
        has: page.getByRole("checkbox", {
          name: `Select row ${link.id}`,
          exact: true,
        }),
      });
      await row.getByRole("button", { name: "Skill", exact: true }).click();
      const skillDialog = page.getByRole("dialog", {
        name: "Skill",
        exact: true,
      });
      await skillDialog
        .getByRole("heading", { name: "Update Skill", exact: true })
        .waitFor();
      await skillDialog
        .getByText(fixture.ids.skills[index], { exact: true })
        .waitFor();
      await closeDialog(skillDialog);
    } else {
      await table.getByRole("button", { name: link.id, exact: true }).waitFor();
    }
    await closeDialog(profileDialog);
  }
}, 300000);

/**
 * BDD Scenario: a File has localized SEO text in both admins and in its rendered image.
 * Given: a saved PNG with existing alternative text and no public title.
 * When: Admin V2 saves the SEO fields and legacy Admin reopens the same File.
 * Then: the stored URL is retained, translations persist, and the actual File renderer emits alt and title.
 */
test("File SEO сохраняет title и alt без замены файла в обеих админках", async () => {
  const file = await fixture.createSeoFile();
  const record = { module: "file-storage", model: "file", title: "File" };
  const page = await openBrowser();
  const title = { en: "BDD public image title", ru: "Публичное название BDD" };
  const alt = { en: "A small BDD image", ru: "Маленькое изображение BDD" };
  const dialog = await v2Edit(page, record, file.id);
  await assertTabs(dialog, ["Details", "SEO", "Relations"]);
  expect(
    await dialog.getByRole("textbox", { name: "Title (English)" }).count(),
  ).toBe(0);
  await dialog.getByRole("tab", { name: "SEO", exact: true }).click();
  expect(
    await dialog
      .getByRole("textbox", { name: "English", exact: true })
      .inputValue(),
  ).toBe(file.alt.en);
  await dialog.getByRole("textbox", { name: "Title (English)" }).fill(title.en);
  await dialog.getByRole("textbox", { name: "Title (Russian)" }).fill(title.ru);
  await dialog
    .getByRole("textbox", { name: "English", exact: true })
    .fill(alt.en);
  await dialog
    .getByRole("textbox", { name: "Russian", exact: true })
    .fill(alt.ru);
  const [saved] = await Promise.all([
    waitForWrite(page, `/api/file-storage/files/${file.id}`, "PATCH"),
    dialog.getByRole("button", { name: "Save Changes", exact: true }).click(),
  ]);
  expect(saved.ok()).toBe(true);
  expect(await fixture.readSeoFile(file.id)).toMatchObject({
    title,
    alt,
    file: file.file,
  });
  await v2List(page, record);
  await page.getByPlaceholder("Search entities...").fill(file.id);
  const row = page
    .getByRole("article")
    .filter({ has: page.getByText(file.id, { exact: true }) });
  const image = row.getByAltText(alt[fixture.defaultLanguage], { exact: true });
  await image.waitFor();
  expect(await image.getAttribute("title")).toBe(
    title[fixture.defaultLanguage],
  );

  await session(page, true);
  const legacy = await legacyEdit(page, record, file.id);
  await legacy
    .getByRole("heading", { name: "SEO metadata", exact: true })
    .waitFor();
  expect(
    await legacy.getByRole("textbox", { name: "Title (English)" }).inputValue(),
  ).toBe(title.en);
  expect(
    await legacy
      .getByRole("textbox", { name: "Russian", exact: true })
      .inputValue(),
  ).toBe(alt.ru);
  const ordering = await legacy.ariaSnapshot();
  expect(ordering.indexOf('heading "SEO metadata"')).toBeLessThan(
    ordering.indexOf('button "widgets-to-files"'),
  );
  await legacy
    .getByRole("textbox", { name: "Title (Russian)" })
    .fill("Название из legacy");
  const [legacySaved] = await Promise.all([
    waitForWrite(page, `/api/file-storage/files/${file.id}`, "PATCH"),
    legacy.getByRole("button", { name: "Update", exact: true }).click(),
  ]);
  expect(legacySaved.ok()).toBe(true);
  expect(await fixture.readSeoFile(file.id)).toMatchObject({
    title: { ...title, ru: "Название из legacy" },
    alt,
    file: file.file,
  });

  // Selecting a replacement remains an explicit upload and preserves SEO text.
  const replacement = await v2Edit(page, record, file.id);
  await replacement.locator('input[type="file"]').setInputFiles({
    name: "replacement.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  const [replaced] = await Promise.all([
    waitForWrite(page, `/api/file-storage/files/${file.id}`, "PATCH"),
    replacement
      .getByRole("button", { name: "Save Changes", exact: true })
      .click(),
  ]);
  expect(replaced.ok()).toBe(true);
  const updated = await fixture.readSeoFile(file.id);
  expect(updated.file).not.toBe(file.file);
  expect(updated).toMatchObject({
    title: { ...title, ru: "Название из legacy" },
    alt,
  });
}, 420000);
