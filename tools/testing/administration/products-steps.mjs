import { button } from "../authentication/session.mjs";
import {
  changeDeletedRow,
  deletedRowActions,
  resultCount,
  showDeletedRows,
} from "./table.mjs";

const product = '[data-module="ecommerce"][data-model="product"]';
const table = (page) =>
  page
    .getByTestId("admin-v2-body")
    .locator(`${product}[data-variant="admin-v2-table"]:visible`);
const rows = (page) =>
  table(page).locator(`${product}[data-variant="admin-v2-table-row"]:visible`);
const editor = (page) =>
  page.getByRole("dialog").filter({
    has: page.locator(`${product}[data-variant="admin-v2-form"]`),
  });

function fields(dialog) {
  const localized = (name, placeholder) =>
    dialog
      .getByRole("textbox", { name, exact: true })
      .and(dialog.getByPlaceholder(placeholder, { exact: true }));
  return {
    adminTitle: dialog.getByLabel("Admin Title", { exact: true }),
    ru: localized("Russian", "Type title"),
    en: localized("English", "Type title"),
    slug: dialog.getByLabel("Slug", { exact: true }),
    shortRu: localized("Russian", "Type short description"),
    shortEn: localized("English", "Type short description"),
  };
}

export async function newProduct(page) {
  await button(table(page), "Add new").click();
  const dialog = editor(page);
  await dialog
    .getByRole("heading", { name: "Create Product", exact: true })
    .waitFor();
  return dialog;
}

export async function fillProduct(dialog, values) {
  const inputs = fields(dialog);
  for (const [name, value] of Object.entries(values)) {
    await inputs[name].fill(value);
  }
}

export async function allowPublicProductRead(dialog) {
  await dialog
    .getByRole("checkbox", { name: "Создать публичное GET-разрешение" })
    .check();
}

export async function waitForProductCreation(dialog) {
  // The form also saves the public GET permission after the product POST.
  await button(dialog, "Create").waitFor();
}

export async function readProduct(dialog) {
  const result = {};
  for (const [name, input] of Object.entries(fields(dialog))) {
    result[name] = await input.inputValue();
  }
  return result;
}

export async function dismissProduct(page, action) {
  const dialog = editor(page);
  if (action === "backdrop") {
    const bounds = await dialog.boundingBox();
    if (!bounds || bounds.x <= 0)
      throw new Error("Product backdrop is not visible");
    await page.mouse.click(bounds.x / 2, bounds.y + bounds.height / 2);
  } else {
    await page.keyboard.press("Escape");
  }
  const prompt = page.getByRole("alertdialog", {
    name: "Закрыть форму без сохранения?",
  });
  await prompt.waitFor();
  return prompt;
}

export async function answerProductPrompt(prompt, discard) {
  await button(
    prompt,
    discard ? "Закрыть без сохранения" : "Продолжить редактирование",
  ).click();
  await prompt.waitFor({ state: "hidden" });
}

export async function filterProducts(page, value) {
  await table(page).getByPlaceholder("Search entities...").fill(value);
}

export async function filterProductsBySlug(page, slug) {
  await table(page).getByText("Field: Id", { exact: true }).click();
  await page.getByRole("option", { name: "Field: Slug", exact: true }).click();
  await filterProducts(page, slug);
}

export function productRow(page, id) {
  return rows(page).and(page.locator(`[data-id="${id}"]`));
}

export function productResultCount(page, count) {
  return resultCount(page, rows(page), count);
}

export function showDeletedProducts(page, deleted) {
  return showDeletedRows(page, table(page), deleted);
}

export function deletedProductActions(page, id) {
  return deletedRowActions(productRow(page, id));
}

export function changeDeletedProduct(page, collection, id, action) {
  return changeDeletedRow(page, productRow(page, id), collection, id, action);
}

export async function editProduct(page, id) {
  await button(productRow(page, id), "Edit").click();
  const dialog = editor(page);
  await dialog.locator("header").getByText(id, { exact: true }).waitFor();
  return dialog;
}
