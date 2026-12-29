import { button } from "../authentication/session.mjs";

export async function showDeletedRows(page, table, deleted) {
  const toggle = table.getByRole("checkbox", {
    name: "Удалённые",
    exact: true,
  });
  await toggle.setChecked(deleted);
  return new URL(page.url()).searchParams.get("deleted");
}

export async function resultCount(page, rows, count) {
  const body = page.getByTestId("admin-v2-body");
  await body
    .getByText(`Page 1 of 1 (${count} total)`, { exact: true })
    .waitFor();
  if (count === 0) await rows.first().waitFor({ state: "detached" });
  else await rows.nth(count - 1).waitFor();
  return rows.count();
}

export async function deletedRowActions(row) {
  await button(row, "Восстановить").waitFor();
  await button(row, "Удалить навсегда").waitFor();
  return {
    editable: await button(row, "Edit").isVisible(),
    selectable: await row.getByRole("checkbox").isVisible(),
    title: await row.getByRole("heading").innerText(),
  };
}

export async function changeDeletedRow(page, row, collection, id, action) {
  const restoring = action === "restore";
  const label = restoring ? "Восстановить" : "Удалить навсегда";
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
        new URL(result.url()).pathname ===
          `${collection}/trash/${id}${restoring ? "/restore" : ""}`,
    ),
    button(dialog, label).click(),
  ]);
  if (response.ok()) {
    await dialog.waitFor({ state: "detached" });
    await row.waitFor({ state: "detached" });
  }
  return response;
}
