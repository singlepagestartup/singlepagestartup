/**
 * BDD Scenario: общий список Widgets в Website Builder (#240, 0930-02).
 * Given: администратор вошёл в Admin V2, в каталоге есть разные варианты виджетов.
 * When: он открывает Widgets из меню, ищет по ID и открывает выбранную запись.
 * Then: общая таблица показывает разные варианты. Поиск оставляет только
 * искомую запись, в форме совпадают её ID, заголовок, вариант и адрес.
 */
import assert from "node:assert/strict";
import { steps } from "./steps.mjs";

function tableRecord({ id, adminTitle, variant }) {
  return { id, adminTitle, variant };
}

function recordIds(records) {
  return records.map(({ id }) => id).sort();
}

const collection = "/api/website-builder/widgets";

// Lists may contain only metadata. Compare the rendered rows to an independent
// read under the same administrator, regardless of how the UI populates them.
async function readSavedWidget(page, origin, authorization, id) {
  const result = await page.evaluate(
    async ({ url, authorization }) => {
      const response = await fetch(url, {
        headers: { authorization },
        cache: "no-store",
        redirect: "error",
      });
      return { status: response.status, data: (await response.json()).data };
    },
    { url: origin + collection + "/" + encodeURIComponent(id), authorization },
  );
  assert.equal(result.status, 200);
  assert.equal(result.data.id, id);
  return result.data;
}

export async function adminWidgets(visitors, account) {
  const { page } = await visitors.arrive();
  const origin = visitors.servers.api;
  await steps.adminSignIn(page, account);

  await steps.openAdminOverviewModule(page, "website-builder");
  const opened = await steps.openAdminOverviewModel(
    page,
    "website-builder",
    "widget",
    collection,
  );
  assert.equal(opened.path, "/ru/admin/website-builder/widget");
  assert.equal(opened.response.status(), 200);
  const url = new URL(opened.response.url());
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, collection);
  const authorization = await opened.response
    .request()
    .headerValue("authorization");
  assert.ok(authorization, "Missing signed-in widget request");
  assert.ok(Array.isArray(opened.records) && opened.records.length > 1);

  const initial = await steps.readWebsiteBuilderWidgets(page);
  assert.equal(initial.tableCount, 1);
  assert.deepEqual(recordIds(initial.rows), recordIds(opened.records));
  assert.equal(new Set(recordIds(initial.rows)).size, initial.rows.length);

  const first = initial.rows[0];
  assert.ok(first?.variant, "Missing a visible saved Widget variant");
  const other = initial.rows.find(
    ({ variant }) => variant && variant !== first.variant,
  );
  assert.ok(other, "The widget catalogue must show different saved variants");

  const [firstSaved, otherSaved] = await Promise.all(
    [first, other].map(({ id }) =>
      readSavedWidget(page, origin, authorization, id),
    ),
  );
  assert.deepEqual(first, tableRecord(firstSaved));
  assert.deepEqual(other, tableRecord(otherSaved));

  await steps.filterWebsiteBuilderWidgets(page, other.id);
  assert.deepEqual(await steps.readWebsiteBuilderWidgets(page), {
    tableCount: 1,
    rows: [tableRecord(otherSaved)],
  });

  assert.deepEqual(await steps.openWebsiteBuilderWidget(page, other.id), {
    ...tableRecord(otherSaved),
    slug: otherSaved.slug,
  });
}
