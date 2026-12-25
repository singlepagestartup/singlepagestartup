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

export async function showDeletedWidgets(page, deleted) {
  const toggle = tables(page).getByRole("checkbox", {
    name: "Удалённые",
    exact: true,
  });
  await toggle.setChecked(deleted);
  return new URL(page.url()).searchParams.get("deleted");
}

export async function widgetResultCount(page, count) {
  const body = page.getByTestId("admin-v2-body");
  await body
    .getByText(`Page 1 of 1 (${count} total)`, { exact: true })
    .waitFor();
  if (count === 0) await rows(page).first().waitFor({ state: "detached" });
  else
    await rows(page)
      .nth(count - 1)
      .waitFor();
  return rows(page).count();
}

export async function deletedWidgetActions(page, id) {
  const row = websiteBuilderWidgetRow(page, id);
  await button(row, "Восстановить").waitFor();
  await button(row, "Удалить навсегда").waitFor();
  return {
    editable: await button(row, "Edit").isVisible(),
    selectable: await row.getByRole("checkbox").isVisible(),
    title: await row.getByRole("heading").innerText(),
  };
}

export async function changeDeletedWidget(page, collection, id, action) {
  const restoring = action === "restore";
  const label = restoring ? "Восстановить" : "Удалить навсегда";
  const row = websiteBuilderWidgetRow(page, id);
  await button(row, label).click();
  const dialog = page.getByRole("dialog", { name: label, exact: true });
  await dialog.getByText(id, { exact: true }).waitFor();
  if (action === "cancel") {
    await button(dialog, "Отмена").click();
    await dialog.waitFor({ state: "detached" });
    return;
  }
  const [response] = await Promise.all([
    page.waitForResponse(
      (result) =>
        result.request().method() === (restoring ? "POST" : "DELETE") &&
        new URL(result.url()).pathname === `${collection}/${id}/${action}`,
    ),
    button(dialog, label).click(),
  ]);
  if (response.ok()) {
    await dialog.waitFor({ state: "detached" });
    await row.waitFor({ state: "detached" });
  }
  return response;
}
