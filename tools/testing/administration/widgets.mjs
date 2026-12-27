/**
 * BDD Scenario: общий список Widgets в Website Builder (#240, 0930-02).
 * Given: администратор вошёл в Admin V2, в каталоге есть разные варианты виджетов.
 * When: он открывает Widgets из меню, ищет по ID и открывает выбранную запись.
 * Then: общая таблица показывает разные варианты. Поиск оставляет только
 * искомую запись, в форме совпадают её ID, заголовок, вариант и адрес.
 */
import assert from "node:assert/strict";
import { steps } from "./steps.mjs";
import {
  apiReader,
  assertRemoved,
  json,
  relationScenario,
} from "./relations.mjs";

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

/**
 * BDD Scenario: восстановление и окончательное удаление виджета (#603).
 * Given: администратор открыл временный виджет по ID в двух сеансах.
 * When: администратор удаляет и восстанавливает виджет, затем удаляет снова,
 * отменяет первое подтверждение и подтверждает удаление навсегда.
 * Then: открытый список и счётчик обновляются в обоих сеансах. Отмена сохраняет
 * запись в удалённых, а подтверждение убирает её из обоих списков и базы.
 */
export async function adminWidgetDeletion(visitors, administrator) {
  return relationScenario(
    visitors,
    administrator,
    "widget",
    async (page, origin, fixture) => {
      const { id, adminTitle } = fixture.widget;
      async function openWidgetTable(tab) {
        await steps.openAdminOverviewModule(tab, "website-builder");
        const opened = await steps.openAdminOverviewModel(
          tab,
          "website-builder",
          "widget",
          collection,
        );
        await steps.filterWebsiteBuilderWidgets(tab, id);
        assert.equal(await steps.widgetResultCount(tab, 1), 1);
        return opened.response;
      }
      const api = await apiReader(page, origin, await openWidgetTable(page));
      const { page: observer } = await visitors.arrive();
      await steps.adminSignIn(observer, administrator.credentials);
      await openWidgetTable(observer);

      async function moveToDeleted() {
        assert.equal(await steps.widgetResultCount(page, 1), 1);
        const row = steps.websiteBuilderWidgetRow(page, id);
        const [response] = await steps.relationDelete(page, row, collection, [
          id,
        ]);
        const removed = await json(response);
        assert.equal(removed.id, id);
        assert.ok(removed.deletedAt);
        assert.equal(await steps.widgetResultCount(page, 0), 0);
        assert.equal(await steps.widgetResultCount(observer, 0), 0);
        await assertRemoved(api, collection, id);
        assert.equal(await steps.showDeletedWidgets(page, true), "only");
        assert.deepEqual(await steps.deletedWidgetActions(page, id), {
          editable: false,
          selectable: false,
          title: adminTitle,
        });
        assert.equal(await steps.widgetResultCount(page, 1), 1);
        return removed.deletedAt;
      }

      await moveToDeleted();
      const restored = await json(
        await steps.changeDeletedWidget(page, collection, id, "restore"),
      );
      assert.equal(restored.id, id);
      assert.equal(restored.adminTitle, adminTitle);
      assert.equal(restored.deletedAt, null);
      assert.equal(await steps.widgetResultCount(observer, 1), 1);
      assert.deepEqual((await steps.readWebsiteBuilderWidgets(observer)).rows, [
        tableRecord(fixture.widget),
      ]);
      assert.equal(await steps.widgetResultCount(page, 0), 0);
      assert.equal(await steps.showDeletedWidgets(page, false), null);
      assert.deepEqual((await steps.readWebsiteBuilderWidgets(page)).rows, [
        tableRecord(fixture.widget),
      ]);
      const version = await moveToDeleted();
      assert.equal(await steps.showDeletedWidgets(observer, true), "only");
      assert.equal(
        (await steps.deletedWidgetActions(observer, id)).title,
        adminTitle,
      );
      assert.equal(await steps.widgetResultCount(observer, 1), 1);
      await steps.changeDeletedWidget(page, collection, id, "cancel");
      assert.equal(
        (await steps.deletedWidgetActions(page, id)).title,
        adminTitle,
      );
      assert.equal(
        (await fixture.storedWidget()).deletedAt.toISOString(),
        version,
      );
      const destroyed = await json(
        await steps.changeDeletedWidget(page, collection, id, "destroy"),
      );
      assert.deepEqual(destroyed, { id, destroyed: true });
      assert.equal(await steps.widgetResultCount(observer, 0), 0);
      assert.equal(await steps.widgetResultCount(page, 0), 0);
      assert.equal(await fixture.storedWidget(), undefined);
      await assertRemoved(api, collection, id);
      assert.equal(await steps.showDeletedWidgets(page, false), null);
      assert.equal(await steps.widgetResultCount(page, 0), 0);
    },
  );
}
