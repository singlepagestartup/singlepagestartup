import { button, visit } from "../authentication/session.mjs";

const record = (module, model, id) =>
  `[data-module="${module}"][data-model="${model}"][data-id="${id}"]`;
const relation = (module, name) =>
  `[data-module="${module}"][data-relation="${name}"]`;
const form = '[data-variant="admin-v2-form"]';
const row = '[data-variant="admin-v2-table-row"]';

export async function relationOpenRecord(page, module, model, id) {
  const detail = [
    "billing/transaction",
    "billing/wallet",
    "rbac/execution",
  ].includes(`${module}/${model}`);
  await visit(page, `/ru/admin/${module}/${model}${detail ? `/${id}` : ""}`);
  const body = page.getByTestId("admin-v2-body");
  if (!detail) {
    await body.getByPlaceholder("Search entities...").fill(id);
    // A row on the first page can already match while the filtered list is loading.
    await body.getByText("Page 1 of 1 (1 total)", { exact: true }).waitFor();
    const selected = body.locator(record(module, model, id) + row);
    await button(selected, "Edit").click();
  }
  const opened = page.locator(record(module, model, id) + form + ":visible");
  await opened.locator("header").getByText(id, { exact: true }).waitFor();
  return opened;
}

export async function relationTabs(opened) {
  const recordTabs = opened.getByRole("tablist", {
    name: "Record",
    exact: true,
  });
  await recordTabs.getByRole("tab", { name: /^Relations/ }).click();
  const tabs = opened.getByRole("tablist", { name: "Relations", exact: true });
  await tabs.getByRole("tab").first().waitFor();
  return tabs.getByRole("tab").allTextContents();
}

export async function relationOpenTab(page, opened, name, collection) {
  const tabs = opened.getByRole("tablist", { name: "Relations", exact: true });
  const trigger = tabs.getByRole("tab", { name, exact: true });
  const response = collection
    ? waitForRelationResponse(page, collection, "GET")
    : undefined;
  await trigger.click();
  return {
    panel: opened.getByRole("tabpanel", { name, exact: true }),
    ...(response ? { response: await response } : {}),
  };
}

export function relationRow(panel, module, name, id) {
  return panel.locator(relation(module, name) + row + `[data-id="${id}"]`);
}

export async function relationReadRows(panel, module, name, expectedCount) {
  const rows = panel.locator(relation(module, name) + row);
  if (expectedCount === 0) {
    await panel.getByText("No records", { exact: true }).waitFor();
  } else {
    await rows.nth(expectedCount - 1).waitFor();
    await rows.nth(expectedCount).waitFor({ state: "detached" });
  }
  return rows.evaluateAll((elements) =>
    elements.map((element) => {
      const article = element.querySelector("article");
      const fields = [...article.querySelectorAll("dt")];
      return {
        id: element.dataset.id,
        values: Object.fromEntries(
          fields
            .filter((entry) => entry.nextElementSibling)
            .map((label) => [
              label.innerText,
              label.nextElementSibling.innerText,
            ]),
        ),
        actions: [...article.querySelectorAll("button")].map(
          (control) => control.getAttribute("aria-label") || control.innerText,
        ),
        selectable: Boolean(article.querySelector('[role="checkbox"]')),
      };
    }),
  );
}

export async function relationEndpoint(
  page,
  relationRow,
  label,
  model,
  module,
  id,
) {
  await button(relationRow, label).click();
  const dialog = page.getByRole("dialog", { name: label, exact: true });
  const endpoint = dialog.locator(record(module, model, id) + form);
  await endpoint.locator("header").getByText(id, { exact: true }).waitFor();
  return {
    dialog,
    endpoint,
    id: await endpoint.locator("header p").innerText(),
  };
}

export async function relationClose(dialog) {
  await button(dialog, "Close").click();
  await dialog.waitFor({ state: "hidden" });
}

export async function relationOpenEditor(page, scope, module, name, action) {
  await button(scope, action).click();
  const opened = page
    .getByRole("dialog")
    .filter({ has: page.locator(relation(module, name) + form) });
  const editor = opened.locator(relation(module, name) + form);
  await editor.locator("header").waitFor();
  return { opened, editor };
}

export async function relationChoose(editor, model, targetId, label) {
  const picker = editor.getByPlaceholder(`Select ${model}`);
  await picker.fill(targetId);
  const option = editor.getByRole("option", {
    name: label,
    exact: model !== "file",
  });
  // File options also contain a link to the preview. Select the text beside it.
  if (model === "file")
    await option.getByRole("paragraph").filter({ hasText: label }).click();
  else await option.click();
}

export async function relationSelected(editor, label) {
  const option = editor.getByRole("option", { name: label });
  await option.waitFor();
  return (await option.getAttribute("data-is-selected")) === "true";
}

function waitForRelationResponse(page, collection, method) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === method &&
      new URL(response.url()).pathname === collection,
  );
}

export async function relationSave(page, editor, collection, method) {
  const [response] = await Promise.all([
    waitForRelationResponse(page, collection, method),
    button(editor, method === "POST" ? "Create" : "Save Changes").click(),
  ]);
  return response;
}

export async function relationSearch(page, panel, field, value, collection) {
  await panel
    .getByRole("combobox")
    .filter({ hasText: /^Field:/ })
    .click();
  await page
    .getByRole("option", { name: `Field: ${field}`, exact: true })
    .click();
  const [response] = await Promise.all([
    waitForRelationResponse(page, collection, "GET"),
    panel.getByPlaceholder("Search entities...").fill(value),
  ]);
  return response;
}

export async function relationClearSearch(panel) {
  await panel.getByPlaceholder("Search entities...").clear();
}

export async function relationSelect(panel, id) {
  await panel
    .getByRole("checkbox", { name: `Select row ${id}`, exact: true })
    .check();
  await panel.getByText("1 selected", { exact: true }).waitFor();
  return panel.getByText("1 selected", { exact: true }).innerText();
}

export async function relationSelectAll(panel) {
  await panel
    .getByRole("checkbox", { name: "Select visible rows", exact: true })
    .check();
  return panel
    .getByRole("checkbox", { name: /^Select row / })
    .evaluateAll((controls) =>
      controls
        .filter((control) => control.getAttribute("aria-checked") === "true")
        .map((control) =>
          control.getAttribute("aria-label").slice("Select row ".length),
        ),
    );
}

export async function relationDelete(
  page,
  scope,
  collection,
  ids,
  bulk = false,
) {
  const label = bulk ? "Delete selected" : "Delete";
  await button(scope, label).click();
  const confirmations = ids.map((id) =>
    waitForRelationResponse(page, `${collection}/${id}`, "DELETE"),
  );
  await button(page.getByRole("alertdialog"), label).click();
  return Promise.all(confirmations);
}

export async function relationPrivateCreation(editor) {
  const grant = editor.getByRole("checkbox", {
    name: "Создать публичное GET-разрешение",
    exact: true,
  });
  if (await grant.count()) await grant.uncheck();
}

export async function relationCanCreate(panel) {
  const add = button(panel, "Add new");
  return (await add.isVisible()) && (await add.isEnabled());
}

export async function relationDecisionInputEditable(dialog) {
  await dialog
    .getByRole("tab", { name: "Execution details", exact: true })
    .click();
  const input = dialog.getByRole("textbox", {
    name: "Decision input",
    exact: true,
  });
  await input.waitFor();
  return input.isEditable();
}

export function relationDisplaysId(editor, id) {
  return editor.getByText(id, { exact: true }).isVisible();
}

export async function relationCanSave(endpoint) {
  return button(endpoint, "Save Changes").isVisible();
}

export function relationPeerHref(row, id) {
  return row.getByRole("link", { name: id, exact: true }).getAttribute("href");
}
