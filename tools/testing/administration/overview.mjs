/**
 * BDD Scenario: administrator navigates between Website Builder and Ecommerce models (#240, 0930-01, 0385-01).
 * Given: an authenticated administrator and saved Buttons, Buttons Arrays and Products.
 * When: the administrator opens the Website Builder models, follows the Product
 * card in Ecommerce, selects Attribute Key and returns to Website Builder.
 * Then: each overview links to its models, each table shows the corresponding
 * API records (including an empty attribute-key collection), and the previous
 * module's navigation and tables disappear.
 */
import assert from "node:assert/strict";
import { steps } from "./steps.mjs";

const websiteBuilder = "website-builder";
const ecommerce = "ecommerce";
const websiteBuilderCollections = {
  button: "buttons",
  "buttons-array": "buttons-arrays",
  feature: "features",
};
const ecommerceCollections = {
  product: "products",
  attribute: "attributes",
  "attribute-key": "attribute-keys",
  category: "categories",
  order: "orders",
  store: "stores",
  widget: "widgets",
};

async function checkOverview(page, module, collections) {
  const overview = await steps.readAdminOverview(page);
  assert.equal(overview.path, `/admin/${module}`);
  assert.deepEqual(overview.tables, []);
  // Startup can add models without changing the links to the existing ones.
  for (const [model, collection] of Object.entries(collections)) {
    assert.deepEqual(
      overview.cards.filter(
        (card) => card.module === module && card.model === model,
      ),
      [
        {
          module,
          model,
          route: `/api/${module}/${collection}`,
          href: `/admin/${module}/${model}`,
        },
      ],
    );
    assert.ok(
      overview.sidebar.some(
        (item) => item.module === module && item.model === model,
      ),
    );
  }
  return overview;
}

async function checkModel(
  page,
  origin,
  module,
  model,
  collection,
  opened,
  { requireRecords = true } = {},
) {
  assert.equal(opened.response.status(), 200);
  const url = new URL(opened.response.url());
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, collection);
  assert.ok(
    Array.isArray(opened.records),
    `Expected a collection for ${module}/${model}`,
  );
  if (requireRecords) {
    assert.ok(
      opened.records.length,
      `The ${module}/${model} catalogue must contain saved records`,
    );
  }

  const overview = await steps.readAdminOverview(page);
  assert.equal(overview.path, `/admin/${module}/${model}`);
  assert.deepEqual(overview.cards, []);
  assert.deepEqual(overview.tables, [{ module, model }]);
  for (const row of overview.rows) {
    assert.equal(row.module, module);
    assert.equal(row.model, model);
    assert.equal(row.id, row.recordId);
  }
  assert.deepEqual(
    overview.rows.map(({ id }) => id).sort(),
    opened.records.map(({ id }) => id).sort(),
  );
  return overview;
}

export async function adminOverview(visitors, account) {
  const { page } = await visitors.arrive();
  const origin = visitors.servers.api;
  await steps.adminSignIn(page, account);

  await steps.openAdminOverviewModule(page, websiteBuilder);
  await checkOverview(page, websiteBuilder, websiteBuilderCollections);

  const buttons = "/api/website-builder/buttons";
  const button = await steps.openAdminOverviewCard(
    page,
    websiteBuilder,
    "button",
    buttons,
  );
  await checkModel(page, origin, websiteBuilder, "button", buttons, button);

  const buttonsArrays = "/api/website-builder/buttons-arrays";
  const buttonsArray = await steps.openAdminOverviewModel(
    page,
    websiteBuilder,
    "buttons-array",
    buttonsArrays,
  );
  await checkModel(
    page,
    origin,
    websiteBuilder,
    "buttons-array",
    buttonsArrays,
    buttonsArray,
  );

  await steps.openAdminOverviewModule(page, ecommerce);
  await checkOverview(page, ecommerce, ecommerceCollections);

  const products = "/api/ecommerce/products";
  const product = await steps.openAdminOverviewCard(
    page,
    ecommerce,
    "product",
    products,
  );
  const ecommerceOverview = await checkModel(
    page,
    origin,
    ecommerce,
    "product",
    products,
    product,
  );
  assert.ok(
    ecommerceOverview.sidebar.some(
      ({ module, model }) => module === ecommerce && model === "product",
    ),
  );
  assert.equal(
    ecommerceOverview.sidebar.some(({ module }) => module === websiteBuilder),
    false,
  );

  const attributeKeys = "/api/ecommerce/attribute-keys";
  const attributeKey = await steps.openAdminOverviewModel(
    page,
    ecommerce,
    "attribute-key",
    attributeKeys,
  );
  await checkModel(
    page,
    origin,
    ecommerce,
    "attribute-key",
    attributeKeys,
    attributeKey,
    { requireRecords: false },
  );

  await steps.openAdminOverviewModule(page, websiteBuilder);
  const returned = await checkOverview(
    page,
    websiteBuilder,
    websiteBuilderCollections,
  );
  assert.equal(
    returned.cards.some(({ module }) => module === ecommerce),
    false,
  );
  assert.equal(
    returned.sidebar.some(({ module }) => module === ecommerce),
    false,
  );
}
