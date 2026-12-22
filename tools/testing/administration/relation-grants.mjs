/**
 * BDD Scenario: administrator manages ordinary Store grants (#240, 0271-01).
 * Given: a Subject, two ordinary Store grants, an assistant binding and another Subject's grant.
 * When: the administrator creates a grant, changes its Store, searches, opens both endpoints,
 * and removes ordinary grants individually and in bulk.
 * Then: the saved endpoints and search agree, selection excludes the assistant binding,
 * direct deletion of that binding is refused and the other Subject's grant survives.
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

async function storeGrants(page, origin, fixture) {
  const {
    subject,
    customer,
    firstStore,
    secondStore,
    thirdStore,
    grant,
    secondGrant,
    assistant,
    unrelated,
  } = fixture;
  const table = relationTable(
    page,
    "rbac",
    "subjects-to-ecommerce-module-stores",
  );
  const form = await steps.relationOpenRecord(
    page,
    "rbac",
    "subject",
    subject.id,
  );
  const tabs = await steps.relationTabs(form);
  for (const title of ["Identities", "Stores", "Transactions"]) {
    assert.equal(tabs.filter((tab) => tab === title).length, 1);
  }
  const { response, panel } = await steps.relationOpenTab(
    page,
    form,
    "Stores",
    table.collection,
  );
  const api = await apiReader(page, origin, response);
  const originals = [grant.id, secondGrant.id, assistant.id];
  assertIds(await json(response), originals);
  const initial = await table.rows(panel, originals.length);
  assertIds(initial, originals);
  for (const expected of [grant, secondGrant, assistant]) {
    const row = findRow(initial, expected.id);
    assert.equal(row.values.Variant, expected.variant);
    checkActions(row, expected.variant !== "assistant");
  }
  await table.endpoints(panel, assistant.id, [
    ["Store", "ecommerce", "store", firstStore],
  ]);
  await table.endpoints(panel, grant.id, [
    ["Subject", "rbac", "subject", subject],
  ]);

  const add = await table.add(panel);
  await steps.relationPrivateCreation(add.editor);
  assert.ok(await steps.relationDisplaysId(add.editor, subject.id));
  await steps.relationChoose(
    add.editor,
    "store",
    secondStore.id,
    secondStore.title.ru,
  );
  const created = await json(await table.save(add.editor), 201);
  assert.equal(created.subjectId, subject.id);
  assert.equal(created.ecommerceModuleStoreId, secondStore.id);
  const persisted = await api.read(table.collection, created.id);
  assert.equal(persisted.status, 200);
  assert.equal(persisted.data.subjectId, subject.id);
  assert.equal(persisted.data.ecommerceModuleStoreId, secondStore.id);
  await steps.relationClose(add.opened);
  assertIds(await table.rows(panel, 4), [...originals, created.id]);

  const edit = await table.edit(panel, created.id);
  assert.equal(
    await steps.relationSelected(edit.editor, secondStore.title.ru),
    true,
  );
  await steps.relationChoose(
    edit.editor,
    "store",
    thirdStore.id,
    thirdStore.title.ru,
  );
  const changed = await table.save(edit.editor, created.id);
  const updated = await json(changed);
  assert.equal(updated.ecommerceModuleStoreId, thirdStore.id);
  assert.equal(updated.subjectId, subject.id);
  const saved = await api.read(table.collection, created.id);
  assert.equal(saved.status, 200);
  assert.equal(saved.data.id, created.id);
  assert.equal(saved.data.subjectId, subject.id);
  assert.equal(saved.data.ecommerceModuleStoreId, thirdStore.id);
  await steps.relationClose(edit.opened);

  // Another Subject is also connected to the second Store.
  const searched = await steps.relationSearch(
    page,
    panel,
    "Ecommerce Module Store Id",
    secondStore.id,
    table.collection,
  );
  assertIds(await json(searched), [secondGrant.id]);
  assertIds(await table.rows(panel, 1), [secondGrant.id]);
  await steps.relationClearSearch(panel);
  assertIds(await table.rows(panel, 4), [...originals, created.id]);

  const reverse = (
    await openRelations(page, "ecommerce", "store", thirdStore, "Subjects")
  ).panel;
  assertIds(await table.rows(reverse, 1), [created.id]);
  await table.endpoints(reverse, created.id, [
    ["Subject", "rbac", "subject", subject],
    ["Store", "ecommerce", "store", thirdStore],
  ]);
  const reopened = await table.edit(reverse, created.id);
  assert.ok(await steps.relationDisplaysId(reopened.editor, thirdStore.id));
  await steps.relationClose(reopened.opened);
  await table.remove(reverse, [created.id]);
  assertIds(await table.rows(reverse, 0), []);
  await assertRemoved(api, table.collection, created.id);

  const back = (await openRelations(page, "rbac", "subject", subject, "Stores"))
    .panel;
  assertIds(await table.rows(back, 3), originals);
  assert.equal(await steps.relationSelect(back, grant.id), "1 selected");
  const ordinaryIds = [grant.id, secondGrant.id].sort();
  assert.deepEqual((await steps.relationSelectAll(back)).sort(), ordinaryIds);
  await table.remove(back, ordinaryIds, true);
  assertIds(await table.rows(back, 1), [assistant.id]);
  for (const id of ordinaryIds) await assertRemoved(api, table.collection, id);

  assert.equal(
    (await api.delete(table.collection, assistant.id)).status(),
    403,
  );
  assert.equal(
    (await api.read(table.collection, assistant.id)).data.id,
    assistant.id,
  );
  assert.equal(
    (await api.read(table.collection, unrelated.id)).data.subjectId,
    customer.id,
  );
}

export function adminStoreGrants(visitors, administrator) {
  return relationScenario(visitors, administrator, "grants", storeGrants);
}
