import assert from "node:assert/strict";
import { createAdminRelationsFixture } from "../admin-relations-fixture";
import { steps } from "./steps.mjs";

export const ids = (records) => records.map(({ id }) => id).sort();
export const assertIds = (records, expected) =>
  assert.deepEqual(ids(records), [...expected].sort());

export function checkActions(row, editable) {
  assert.equal(row.actions.includes("Edit"), editable);
  assert.equal(row.actions.includes("Delete"), editable);
  assert.equal(row.selectable, editable);
}

export function findRow(rows, id) {
  const row = rows.find((entry) => entry.id === id);
  assert.ok(row, `Saved relation ${id} is not visible`);
  return row;
}

export async function json(response, expectedStatus = 200) {
  assert.equal(response.status(), expectedStatus);
  return (await response.json()).data;
}

export async function openRelations(page, module, model, record, tab) {
  const form = await steps.relationOpenRecord(page, module, model, record.id);
  await steps.relationTabs(form);
  return steps.relationOpenTab(page, form, tab);
}

export function relationTable(page, module, name) {
  const collection = `/api/${module}/${name}`;
  const row = (panel, id) => steps.relationRow(panel, module, name, id);
  return {
    collection,
    row,
    rows: (panel, count) => steps.relationReadRows(panel, module, name, count),
    add: (panel) =>
      steps.relationOpenEditor(page, panel, module, name, "Add new"),
    edit: (panel, id) =>
      steps.relationOpenEditor(page, row(panel, id), module, name, "Edit"),
    save: (editor, id) =>
      steps.relationSave(
        page,
        editor,
        id ? `${collection}/${id}` : collection,
        id ? "PATCH" : "POST",
      ),
    async remove(panel, relationIds, bulk = false) {
      const scope = bulk ? panel : row(panel, relationIds[0]);
      for (const response of await steps.relationDelete(
        page,
        scope,
        collection,
        relationIds,
        bulk,
      ))
        assert.ok(response.ok());
    },
    async endpoints(panel, id, targets) {
      for (const [label, module, model, record, readOnly] of targets) {
        const opened = await steps.relationEndpoint(
          page,
          row(panel, id),
          label,
          model,
          module,
          record.id,
        );
        assert.equal(opened.id, record.id);
        if (readOnly && model === "execution") {
          assert.equal(
            await steps.relationDecisionInputEditable(opened.dialog),
            false,
          );
        } else if (readOnly) {
          assert.equal(await steps.relationCanSave(opened.endpoint), false);
        }
        await steps.relationClose(opened.dialog);
      }
    },
  };
}

export async function apiReader(page, origin, response) {
  assert.equal(new URL(response.url()).origin, origin);
  const authorization = await response.request().headerValue("authorization");
  assert.ok(authorization);
  const options = {
    headers: { authorization, "Cache-Control": "no-store" },
    maxRedirects: 0,
  };
  return {
    async list(collection, params) {
      const result = await page.request.get(origin + collection, {
        ...options,
        params,
      });
      assert.equal(result.status(), 200);
      return (await result.json()).data;
    },
    async read(collection, id, params) {
      const result = await page.request.get(`${origin}${collection}/${id}`, {
        ...options,
        params,
      });
      return { status: result.status(), data: (await result.json()).data };
    },
    async delete(collection, id) {
      return page.request.delete(`${origin}${collection}/${id}`, options);
    },
  };
}

export async function assertRemoved(api, collection, id, params) {
  const result = await api.read(collection, id, params);
  assert.ok(result.status === 404 || (result.status === 200 && !result.data));
}

export async function relationScenario(
  visitors,
  administrator,
  purpose,
  scenario,
) {
  const origin = visitors.servers.api;
  const fixture = await createAdminRelationsFixture(origin, purpose);
  try {
    const { page } = await visitors.arrive();
    await steps.adminSignIn(page, administrator.credentials);
    await scenario(page, origin, fixture);
  } finally {
    await fixture.cleanup();
  }
}
