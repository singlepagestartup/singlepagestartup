/**
 * BDD Scenario: administrator distinguishes Widgets from different modules (#240, 0271-03).
 * Given: existing Host and Website Builder Widgets linked by an external placement.
 * When: the administrator opens the Website Builder Widget and follows the Host
 * placement to its container and back to the external Widget.
 * Then: the five module-qualified tabs are distinct, both forms show the same
 * saved placement, and each endpoint opens the record from its own module.
 */
import assert from "node:assert/strict";
import { apiReader } from "./relations.mjs";
import { steps } from "./steps.mjs";

const relationName = "widgets-to-external-widgets";
const collection = `/api/host/${relationName}`;
const websiteBuilder = "website-builder";

async function signInAndRead(page, account, origin) {
  const [response] = await Promise.all([
    page.waitForResponse(
      async (response) => {
        const url = new URL(response.url());
        return (
          response.ok() &&
          response.request().method() === "GET" &&
          url.origin === origin &&
          url.pathname === "/api/host/pages" &&
          Boolean(await response.request().headerValue("authorization"))
        );
      },
      { timeout: 120000 },
    ),
    steps.adminSignIn(page, account),
  ]);
  return apiReader(page, origin, response);
}

async function readPlacement(api) {
  const records = await api.list(collection, {
    "filters[and][0][column]": "externalModule",
    "filters[and][0][method]": "eq",
    "filters[and][0][value]": websiteBuilder,
    "orderBy[and][0][column]": "id",
    "orderBy[and][0][method]": "asc",
    limit: "10",
  });
  assert.ok(
    Array.isArray(records) && records.length,
    "Missing a Website Builder placement",
  );

  // Collection responses may contain only metadata, so resolve the actual
  // association and check both endpoints through independent reads.
  for (const { id } of records) {
    const { status, data: placement } = await api.read(collection, id);
    assert.equal(status, 200);
    assert.equal(placement.id, id);
    assert.equal(placement.externalModule, websiteBuilder);
    assert.ok(
      placement.widgetId && placement.externalWidgetId,
      "Placement is missing its endpoints",
    );
    const [host, external] = await Promise.all([
      api.read("/api/host/widgets", placement.widgetId),
      api.read("/api/website-builder/widgets", placement.externalWidgetId),
    ]);
    // Deleting an external widget can leave its old Host placement.
    if ([host, external].some((endpoint) => endpoint.status === 404)) continue;
    assert.equal(host.status, 200);
    assert.equal(external.status, 200);
    assert.equal(host.data.id, placement.widgetId);
    assert.equal(external.data.id, placement.externalWidgetId);
    return placement;
  }
  assert.fail("Missing a saved Website Builder placement with both endpoints");
}

async function visiblePlacement(page, api, opened, tab, placement, scope) {
  const { response, panel } = await steps.relationOpenTab(
    page,
    opened,
    tab,
    collection,
  );
  assert.equal(response.status(), 200);

  let records = (await response.json()).data;
  assert.ok(Array.isArray(records), "Expected placement records");
  const limit = Number(new URL(response.url()).searchParams.get("limit"));
  if (
    !records.some(({ id }) => id === placement.id) ||
    (limit > 0 && records.length >= limit)
  ) {
    // Use exact search when pagination may hide the placement (including a lookahead row).
    const searched = await steps.relationSearch(
      page,
      panel,
      "id",
      placement.id,
      collection,
    );
    assert.equal(searched.status(), 200);

    records = (await searched.json()).data;
    assert.deepEqual(
      records.map(({ id }) => id),
      [placement.id],
    );
  }
  const rows = await steps.relationReadRows(
    panel,
    "host",
    relationName,
    records.length,
  );
  assert.deepEqual(
    rows.map(({ id }) => id).sort(),
    records.map(({ id }) => id).sort(),
  );
  for (const { id } of rows) {
    const saved = await api.read(collection, id);
    assert.equal(saved.status, 200);
    for (const [field, expected] of Object.entries(scope))
      assert.equal(saved.data[field], expected);
  }
  const row = rows.find(({ id }) => id === placement.id);
  assert.ok(row, `Saved placement ${placement.id} is missing from ${tab}`);
  return {
    row,
    locator: steps.relationRow(panel, "host", relationName, placement.id),
  };
}

export async function adminWidgetRelations(visitors, account) {
  const { page } = await visitors.arrive();
  const origin = visitors.servers.api;
  const api = await signInAndRead(page, account, origin);
  const placement = await readPlacement(api);

  const externalWidget = await steps.relationOpenRecord(
    page,
    websiteBuilder,
    "widget",
    placement.externalWidgetId,
  );
  const externalTabs = await steps.relationTabs(externalWidget);
  for (const module of ["host", "blog", "crm", "rbac", "social"]) {
    assert.equal(
      externalTabs.filter((tab) => tab === `Widgets · ${module}`).length,
      1,
    );
  }
  const reverse = await visiblePlacement(
    page,
    api,
    externalWidget,
    "Widgets · host",
    placement,
    {
      externalWidgetId: placement.externalWidgetId,
      externalModule: websiteBuilder,
    },
  );
  assert.equal(reverse.row.values["Relation ID"], placement.id);
  assert.equal(reverse.row.values.Widget, placement.widgetId);
  assert.equal(
    reverse.row.values["External widget"],
    placement.externalWidgetId,
  );
  assert.ok(reverse.row.actions.includes("Website Builder Widget"));
  const host = await steps.relationEndpoint(
    page,
    reverse.locator,
    "Widget",
    "widget",
    "host",
    placement.widgetId,
  );
  assert.equal(host.id, placement.widgetId);

  const hostTabs = await steps.relationTabs(host.endpoint);
  assert.equal(hostTabs.filter((tab) => tab === "External widgets").length, 1);
  const forward = await visiblePlacement(
    page,
    api,
    host.endpoint,
    "External widgets",
    placement,
    {
      widgetId: placement.widgetId,
    },
  );
  const target = await steps.relationEndpoint(
    page,
    forward.locator,
    "External Widget",
    "widget",
    websiteBuilder,
    placement.externalWidgetId,
  );
  assert.equal(target.id, placement.externalWidgetId);
  await steps.relationClose(target.dialog);
  await steps.relationClose(host.dialog);
}
