/**
 * BDD Scenario: administrator maintains Order attachments while workflow records stay protected (#240, 0271-01).
 * Given: an Order with saved private and legacy receipts, an original result and a receipt template.
 * When: the administrator opens their File references, adds an ordinary attachment, changes its File and deletes it.
 * Then: the reference forms are read-only, the ordinary attachment is stored with the changed File,
 * and the four workflow associations remain present with their original variant and File ID.
 */
import assert from "node:assert/strict";
import { steps } from "./steps.mjs";
import {
  apiReader,
  assertIds,
  assertRemoved,
  checkActions,
  findRow,
  json,
  openRelations,
  relationScenario,
  relationTable,
} from "./relations.mjs";

async function orderFiles(page, origin, fixture) {
  const { order, firstFile, secondFile, protectedFile, protectedLinks } =
    fixture;
  const table = relationTable(
    page,
    "ecommerce",
    "orders-to-file-storage-module-files",
  );
  const form = await steps.relationOpenRecord(
    page,
    "ecommerce",
    "order",
    order.id,
  );
  await steps.relationTabs(form);
  const { panel, response } = await steps.relationOpenTab(
    page,
    form,
    "Files",
    table.collection,
  );
  const api = await apiReader(page, origin, response);
  const originalIds = protectedLinks.map(({ id }) => id);
  assertIds(await json(response), originalIds);
  const rows = await table.rows(panel, originalIds.length);
  assertIds(rows, originalIds);
  for (const item of protectedLinks) {
    const row = findRow(rows, item.id);
    assert.equal(row.values.Variant, item.variant);
    checkActions(row, false);
    await table.endpoints(panel, item.id, [
      ["File", "file-storage", "file", protectedFile, true],
    ]);
  }
  const add = await table.add(panel);
  await steps.relationPrivateCreation(add.editor);
  assert.equal(await steps.relationSelected(add.editor, order.id), true);
  await steps.relationChoose(
    add.editor,
    "file",
    firstFile.id,
    firstFile.adminTitle,
  );
  const created = await json(await table.save(add.editor), 201);
  assert.equal(created.orderId, order.id);
  assert.equal(created.fileStorageModuleFileId, firstFile.id);
  const persisted = await api.read(table.collection, created.id);
  assert.equal(persisted.status, 200);
  assert.equal(persisted.data.orderId, order.id);
  assert.equal(persisted.data.fileStorageModuleFileId, firstFile.id);
  await steps.relationClose(add.opened);
  checkActions(
    findRow(await table.rows(panel, rows.length + 1), created.id),
    true,
  );

  const edit = await table.edit(panel, created.id);
  assert.equal(
    await steps.relationSelected(edit.editor, firstFile.adminTitle),
    true,
  );
  await steps.relationChoose(
    edit.editor,
    "file",
    secondFile.id,
    secondFile.adminTitle,
  );
  const changed = await table.save(edit.editor, created.id);
  assert.equal((await json(changed)).fileStorageModuleFileId, secondFile.id);
  const savedFile = await api.read(table.collection, created.id);
  assert.equal(savedFile.status, 200);
  assert.equal(savedFile.data.id, created.id);
  assert.equal(savedFile.data.orderId, order.id);
  assert.equal(savedFile.data.fileStorageModuleFileId, secondFile.id);
  await steps.relationClose(edit.opened);

  const saved = (
    await openRelations(page, "ecommerce", "order", order, "Files")
  ).panel;
  assertIds(await table.rows(saved, rows.length + 1), [
    ...originalIds,
    created.id,
  ]);
  const reopened = await table.edit(saved, created.id);
  assert.equal(
    await steps.relationSelected(reopened.editor, secondFile.adminTitle),
    true,
  );
  await steps.relationClose(reopened.opened);
  await table.endpoints(saved, created.id, [
    ["File", "file-storage", "file", secondFile],
  ]);
  await table.remove(saved, [created.id]);
  assertIds(await table.rows(saved, rows.length), originalIds);
  await assertRemoved(api, table.collection, created.id);
  for (const original of protectedLinks) {
    const savedLink = await api.read(table.collection, original.id);
    assert.equal(savedLink.status, 200);
    assert.equal(savedLink.data.variant, original.variant);
    assert.equal(savedLink.data.fileStorageModuleFileId, protectedFile.id);
  }
}

export function adminOrderFiles(visitors, administrator) {
  return relationScenario(visitors, administrator, "files", orderFiles);
}
