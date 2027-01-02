/**
 * BDD Suite: создание и удаление товара через Admin V2 (#603).
 * Given: администратор открывает список товаров Ecommerce.
 * When: он заполняет форму и решает, сохранить товар или отказаться от черновика.
 * Then: отмена закрытия сохраняет ввод, а в каталоге появляются только сохранённые товары.
 */
import assert from "node:assert/strict";
import { trackAdminProduct } from "../admin-product-fixture";
import { apiReader, assertRemoved, json } from "./relations.mjs";
import { steps } from "./steps.mjs";

const collection = "/api/ecommerce/products";
const trash = collection + "/trash";

async function openCatalog(visitors, account) {
  const { page } = await visitors.arrive();
  await steps.adminSignIn(page, account);
  await steps.openAdminOverviewModule(page, "ecommerce");
  const opened = await steps.openAdminOverviewModel(
    page,
    "ecommerce",
    "product",
    collection,
  );
  assert.equal(opened.path, "/ru/admin/ecommerce/product");
  return { page, response: opened.response };
}

async function productScenario(visitors, account, scenario) {
  const { page, response } = await openCatalog(visitors, account);
  const api = await apiReader(page, visitors.servers.api, response);
  const fixture = trackAdminProduct();
  const draft = {
    adminTitle: `Товар ${fixture.slug}`,
    ru: "Кружка для чая",
    en: "Tea mug",
    slug: fixture.slug,
  };
  try {
    await scenario({ page, api, draft });
    assert.deepEqual(
      await fixture.stored(),
      [],
      "The disposable product must not remain in storage",
    );
  } finally {
    await fixture.cleanup();
  }
}

export function adminProductDraft(visitors, account) {
  return productScenario(visitors, account, async ({ page, draft }) => {
    const dialog = await steps.newProduct(page);
    await steps.fillProduct(dialog, draft);
    for (const action of ["escape", "backdrop"]) {
      const prompt = await steps.dismissProduct(page, action);
      await steps.answerProductPrompt(prompt, false);
      assert.deepEqual(await steps.readProduct(dialog), {
        ...draft,
        shortRu: "",
        shortEn: "",
      });
    }
    const prompt = await steps.dismissProduct(page, "escape");
    await steps.answerProductPrompt(prompt, true);
    await dialog.waitFor({ state: "hidden" });
    const fresh = await steps.newProduct(page);
    const values = await steps.readProduct(fresh);
    assert.notEqual(values.slug, draft.slug);
    assert.notEqual(values.adminTitle, draft.adminTitle);
    assert.equal(values.ru, "");
    assert.equal(values.en, "");
    await steps.relationClose(fresh);
  });
}

/**
 * BDD Scenario: товар проходит полный цикл через форму и корзину.
 * Given: администратор открывает каталог в двух независимых сеансах. Гость работает в третьем.
 * When: он создаёт товар, добавляет описание на одном языке, удаляет его,
 * восстанавливает, снова удаляет и подтверждает окончательное удаление.
 * Then: после восстановления открывается тот же товар со всеми правками.
 * Во втором сеансе список и счётчик меняются без перезагрузки и повторного поиска.
 * Гость видит товар до удаления и после восстановления, а корзину читать не может.
 * Отмена уничтожения оставляет его в корзине. После подтверждения его нет в обоих списках.
 */
export function adminProductLifecycle(visitors, account) {
  return productScenario(visitors, account, async ({ page, api, draft }) => {
    const { page: observer } = await openCatalog(visitors, account);
    // Detect a missed event before the periodic recovery check can mask it.
    observer.setDefaultTimeout(10000);
    await steps.filterProductsBySlug(observer, draft.slug);
    assert.equal(await steps.productResultCount(observer, 0), 0);
    const navigations = [];
    observer.on("request", (request) => {
      if (
        request.isNavigationRequest() &&
        request.frame() === observer.mainFrame()
      ) {
        navigations.push(request.url());
      }
    });

    const form = await steps.newProduct(page);
    await steps.fillProduct(form, draft);
    await steps.allowPublicProductRead(form);
    const created = await json(
      await steps.relationSave(page, form, collection, "POST"),
      201,
    );
    assert.equal(created.slug, draft.slug);
    const { id } = created;
    assert.ok(id);
    await steps.waitForProductCreation(form);
    await steps.relationClose(form);
    const observedRow = steps.productRow(observer, id);
    assert.equal(await steps.productResultCount(observer, 1), 1);
    await observedRow.getByText(draft.adminTitle, { exact: true }).waitFor();
    const { page: guest } = await visitors.arrive();
    const publicUrl = visitors.servers.api + collection + "/" + id;
    async function readAsGuest(params, url = publicUrl) {
      const response = await guest.request.get(url, {
        headers: { "Cache-Control": "no-store" },
        maxRedirects: 0,
        params,
      });
      return { status: response.status(), data: (await response.json()).data };
    }

    const publicProduct = await readAsGuest();
    assert.equal(publicProduct.status, 200);
    assert.equal(publicProduct.data.id, id);
    assert.equal(publicProduct.data.title.en, draft.en);
    await steps.filterProducts(page, id);
    assert.equal(await steps.productResultCount(page, 1), 1);

    const editor = await steps.editProduct(page, id);
    const initial = { ...draft, shortRu: "", shortEn: "" };
    assert.deepEqual(await steps.readProduct(editor), initial);
    const shortRu = "Керамика, 350 мл";
    await steps.fillProduct(editor, { shortRu });
    const updated = await json(
      await steps.relationSave(page, editor, collection + "/" + id, "PATCH"),
    );
    assert.equal(updated.id, id);
    await steps.relationClose(editor);
    await observedRow.getByText(shortRu, { exact: true }).waitFor();

    async function moveToDeleted() {
      const row = steps.productRow(page, id);
      await row.getByText(shortRu, { exact: true }).waitFor();
      const [response] = await steps.relationDelete(page, row, collection, [
        id,
      ]);
      assert.equal((await json(response)).id, id);
      assert.equal(await steps.productResultCount(observer, 0), 0);
      assert.equal(await steps.productResultCount(page, 0), 0);
      await assertRemoved(api, collection, id);
      assert.deepEqual(await readAsGuest(), { status: 404, data: undefined });
      assert.deepEqual(await readAsGuest({ deleted: "only" }), {
        status: 403,
        data: undefined,
      });
      assert.deepEqual(
        await readAsGuest(undefined, visitors.servers.api + trash + "/" + id),
        {
          status: 403,
          data: undefined,
        },
      );
      assert.equal(await steps.showDeletedProducts(page, true), "only");
      assert.equal(await steps.productResultCount(page, 1), 1);
      assert.deepEqual(await steps.deletedProductActions(page, id), {
        title: draft.adminTitle,
        editable: false,
        selectable: false,
      });
    }

    await moveToDeleted();
    const restored = await json(
      await steps.changeDeletedProduct(page, collection, id, "restore"),
    );
    assert.equal(restored.id, id);
    assert.equal(await steps.productResultCount(observer, 1), 1);
    await observedRow.getByText(shortRu, { exact: true }).waitFor();
    assert.equal(await steps.productResultCount(page, 0), 0);
    assert.equal(await steps.showDeletedProducts(page, false), null);
    assert.equal(await steps.productResultCount(page, 1), 1);
    const visibleAgain = await readAsGuest();
    assert.equal(visibleAgain.status, 200);
    assert.equal(visibleAgain.data.id, id);
    assert.equal(visibleAgain.data.shortDescription.ru, shortRu);
    // Let the filtered list replace the initial page before opening its editor.
    await page.reload();
    await steps.filterProducts(page, id);
    assert.equal(await steps.productResultCount(page, 1), 1);
    const reopened = await steps.editProduct(page, id);
    assert.deepEqual(await steps.readProduct(reopened), {
      ...initial,
      shortRu,
    });
    await steps.relationClose(reopened);

    await moveToDeleted();
    assert.equal(await steps.showDeletedProducts(observer, true), "only");
    assert.equal(await steps.productResultCount(observer, 1), 1);
    assert.equal(
      (await steps.deletedProductActions(observer, id)).title,
      draft.adminTitle,
    );
    await steps.changeDeletedProduct(page, collection, id, "cancel");
    assert.equal(
      (await steps.deletedProductActions(page, id)).title,
      draft.adminTitle,
    );
    const archived = await api.read(trash, id);
    assert.equal(archived.status, 200);
    assert.equal(archived.data.id, id);
    assert.ok(archived.data.deletedAt);
    const destroyed = await json(
      await steps.changeDeletedProduct(page, collection, id, "destroy"),
    );
    assert.deepEqual(destroyed, { id, destroyed: true });
    assert.equal(await steps.productResultCount(observer, 0), 0);
    assert.deepEqual(
      navigations,
      [],
      "The observer must stay on the open catalog",
    );
    assert.equal(await steps.productResultCount(page, 0), 0);
    await assertRemoved(api, trash, id);
    assert.equal(await steps.showDeletedProducts(page, false), null);
    assert.equal(await steps.productResultCount(page, 0), 0);
    await assertRemoved(api, collection, id);
  });
}
