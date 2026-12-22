import { expect } from "bun:test";
import { button, submitLogin, visit } from "../authentication/session.mjs";

const adminPages = "/ru/admin/host/page";
const createPublicRead = "Создать публичное GET-разрешение";
const pageForm =
  '[data-module="host"][data-model="page"][data-variant="admin-v2-form"]';
const pageRow =
  '[data-module="host"][data-model="page"][data-variant="admin-v2-table-row"]';
const productWidget = {
  id: "54446c64-94e5-4972-b634-c6bb9cf73873",
  option: "Untitled | EC | Product | Overview | default",
};
const publicLayout = {
  id: "288ea6c6-10eb-41f6-9f9c-1771e6608a23",
  option: "Public Page Layout",
};

export async function adminSignIn(page, account) {
  await visit(page, adminPages);
  await submitLogin(page, account);
  await page.waitForURL(adminPages);
  await page.getByTestId("admin-v2-body").waitFor();
  await button(page, "Add new").waitFor();
}

async function createRecord(page, form, collection) {
  await form.getByRole("checkbox", { name: createPublicRead }).check();
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === collection,
    ),
    button(form, "Create").click(),
  ]);
  expect(response.status()).toBe(201);
  const { data } = await response.json();
  expect(data.id).toBeTruthy();
  return data;
}

async function openSavedPage(page, id) {
  await page.getByPlaceholder("Search entities...").fill(id);
  const row = page.locator(pageRow).filter({ hasText: id });
  await button(row, "Edit").click();
  const form = page.locator(pageForm);
  await form
    .getByRole("heading", { name: "Update Page", exact: true })
    .waitFor();
  await form.getByText(id, { exact: true }).waitFor();
  return form;
}

export async function createHostProductPage(page, { slug, title }) {
  const url = `/${slug}/[ecommerce.products.slug]`;
  if (new URL(page.url()).pathname !== adminPages)
    await visit(page, adminPages);
  await button(page, "Add new").click();
  const form = page.locator(pageForm);
  await form.getByLabel("Title", { exact: true }).fill(title);
  await form.getByLabel("Slug", { exact: true }).fill(slug);
  await form.getByLabel("Url", { exact: true }).fill(url);
  const created = await createRecord(page, form, "/api/host/pages");
  expect(created.slug).toBe(slug);
  expect(created.url).toBe(url);
  await form
    .locator('xpath=ancestor::*[@role="dialog"]')
    .getByRole("button", { name: "Close", exact: true })
    .click();
  const savedForm = await openSavedPage(page, created.id);
  expect(await savedForm.getByLabel("Url", { exact: true }).inputValue()).toBe(
    url,
  );
  return created;
}

async function attachPageRelation(
  page,
  record,
  { target, tab, entity, orderIndex },
) {
  const form = page.locator(pageForm);
  await form.getByRole("tab", { name: /^Relations/ }).click();
  await form.getByRole("tab", { name: tab, exact: true }).click();
  await button(form, "Add new").click();
  const collection = `pages-to-${entity}s`;
  const placement = page.locator(
    `[data-module="host"][data-relation="${collection}"][data-variant="admin-v2-form"]`,
  );
  await placement.getByPlaceholder("Select page").fill(record.id);
  await placement
    .getByRole("option", { name: record.title, exact: true })
    .click();
  await placement.getByPlaceholder(`Select ${entity}`).fill(target.id);
  await placement
    .getByRole("option", { name: target.option, exact: true })
    .click();
  await placement
    .getByLabel("Order index", { exact: true })
    .fill(String(orderIndex));
  const relation = await createRecord(
    page,
    placement,
    `/api/host/${collection}`,
  );
  expect(relation.pageId).toBe(record.id);
  expect(relation[`${entity}Id`]).toBe(target.id);
  await placement
    .locator('xpath=ancestor::*[@role="dialog"]')
    .getByRole("button", { name: "Close", exact: true })
    .click();
  return relation;
}

export function attachPublicLayout(
  page,
  record,
  { layout = publicLayout, orderIndex = 0 } = {},
) {
  return attachPageRelation(page, record, {
    target: layout,
    tab: "Layouts",
    entity: "layout",
    orderIndex,
  });
}

export function attachProductWidget(
  page,
  record,
  { widget = productWidget, orderIndex = 0 } = {},
) {
  return attachPageRelation(page, record, {
    target: widget,
    tab: "Widgets",
    entity: "widget",
    orderIndex,
  });
}

export async function openPublishedProduct(page, record, product) {
  const path = `/ru/${record.slug}/${encodeURIComponent(product.slug)}`;
  await visit(page, path);
  expect(new URL(page.url()).pathname).toBe(path);
  await page
    .getByRole("heading", { name: product.title, exact: true })
    .waitFor();
  return path;
}
