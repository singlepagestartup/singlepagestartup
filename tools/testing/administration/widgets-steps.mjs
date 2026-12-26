import {
  changeDeletedRow,
  deletedRowActions,
  resultCount,
  showDeletedRows,
} from "./table.mjs";
import { button } from "../authentication/session.mjs";

const widget = '[data-module="website-builder"][data-model="widget"]';
const widgetTable = `${widget}[data-variant="admin-v2-table"]`;
const widgetRow = `${widget}[data-variant="admin-v2-table-row"]`;
const widgetForm = `${widget}[data-variant="admin-v2-form"]`;

function tables(page) {
  return page.getByTestId("admin-v2-body").locator(`${widgetTable}:visible`);
}

function rows(page) {
  return tables(page).locator(`${widgetRow}:visible`);
}

export async function readWebsiteBuilderWidgets(page) {
  await rows(page).first().waitFor();
  return {
    tableCount: await tables(page).count(),
    rows: await rows(page).evaluateAll((items) =>
      items.map((row) => {
        const fields = [...row.querySelectorAll("article p")];
        const value = (label) =>
          fields.find((field) => field.innerText === label)?.nextElementSibling
            ?.innerText;
        return {
          id: value("ID"),
          adminTitle: value("Admin Title"),
          variant: value("Variant"),
        };
      }),
    ),
  };
}

export async function filterWebsiteBuilderWidgets(page, id) {
  await tables(page).getByPlaceholder("Search entities...").fill(id);
  await rows(page).nth(1).waitFor({ state: "detached" });
  await rows(page).filter({ hasText: id }).waitFor();
}

export async function openWebsiteBuilderWidget(page, id) {
  const row = rows(page).filter({ hasText: id });
  await button(row, "Edit").click();
  const form = page.getByRole("dialog", { name: "Edit" }).locator(widgetForm);
  await form
    .getByRole("heading", { name: "Update Widget", exact: true })
    .waitFor();
  return {
    id: await form.locator("header p").innerText(),
    adminTitle: await form
      .getByLabel("Admin title", { exact: true })
      .inputValue(),
    variant: await form
      .getByRole("combobox", { name: "Variant", exact: true })
      .innerText(),
    slug: await form.getByLabel("Slug", { exact: true }).inputValue(),
  };
}

export function websiteBuilderWidgetRow(page, id) {
  return tables(page).locator(`${widgetRow}[data-id="${id}"]`);
}

export function showDeletedWidgets(page, deleted) {
  return showDeletedRows(page, tables(page), deleted);
}

export function widgetResultCount(page, count) {
  return resultCount(page, rows(page), count);
}

export function deletedWidgetActions(page, id) {
  return deletedRowActions(websiteBuilderWidgetRow(page, id));
}

export function changeDeletedWidget(page, collection, id, action) {
  return changeDeletedRow(
    page,
    websiteBuilderWidgetRow(page, id),
    collection,
    id,
    action,
  );
}
