import { randomUUID } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { bootstrap as bootstrapEcommerce } from "@sps/ecommerce/backend/app/api/src/lib/bootstrap";
import {
  route as offersRoute,
  type IOfferQuote,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import {
  bootstrap,
  configureSubjectRecordAccess,
} from "../../../../../bootstrap";
import { criteria } from "../../customer-work/utils";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  FILE_STORAGE_PROVIDER: "local",
}));

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("quotes a new store product to guests and replaces its currency without accepting the old price", async () => {
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  const { service: subject } = await bootstrap(assembly);
  const { app } = await bootstrapEcommerce(assembly);
  const http = new Hono();
  http.route("/api/ecommerce", app.hono);
  const rollback = new Error("Roll back the store and its prices");
  const result = withConsistencyTransaction(getDrizzle({}), async () => {
    const owner = await subject.create({ data: {} });
    const store = await subject.modules.ecommerce.store.create({
      data: { title: { en: "Guest pricing" } },
    });
    await subject.recordAccess.createPublicReadPermission(
      "/api/ecommerce/stores",
      store.id,
    );
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: owner.id,
        ecommerceModuleStoreId: store.id,
        variant: "owner",
      },
    });
    const currencies = subject.modules.billing.currency;
    const first = await currencies.create({
      data: { slug: randomUUID(), title: "First currency", symbol: "X" },
    });
    const second = await currencies.create({
      data: { slug: randomUUID(), title: "Second currency", symbol: "Y" },
    });
    for (const currency of [first, second]) {
      await subject.recordAccess.createPublicReadPermission(
        "/api/billing/currencies",
        currency.id,
      );
    }
    const { product, offer } = await subject.ecommerceCatalog.createOffer({
      subjectId: owner.id,
      data: {
        storeId: store.id,
        product: {
          title: { en: "Video lessons" },
          kind: "digital",
          formula: "unit_price * quantity",
        },
        prices: [{ currencyId: first.id, amount: "12.50" }],
      },
    });
    const quote = async (currencyId: string, quantity = 1) => {
      const response = await http.request(`${offersRoute}/${offer.id}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currencyId, quantity }),
      });
      expect(response.status).toBe(200);
      return ((await response.json()) as { data: IOfferQuote }).data;
    };

    expect((await quote("")).currencyIds).toEqual([first.id]);
    const initial = await quote(first.id);
    expect(initial.issues).toEqual([]);
    expect(Number(initial.amount)).toBe(12.5);

    const scope = { storeId: store.id, productId: product.id };
    const detail = await subject.storeProducts.detail(owner.id, scope);
    const [price] = detail.offers[0].prices;
    await subject.storeProducts.update(owner.id, scope, {
      language: "en",
      offer: {
        id: offer.id,
        prices: [],
        removedPrices: [
          {
            attributeId: price.attributeId,
            currencyId: first.id,
            expectedAmount: price.amount,
          },
        ],
        newPrices: [{ currencyId: second.id, amount: "7.25" }],
      },
    });
    expect((await quote("")).currencyIds).toEqual([second.id]);
    expect((await quote(first.id)).amount).toBeNull();
    const updated = await quote(second.id, 2);
    expect(updated.issues).toEqual([]);
    expect(Number(updated.amount)).toBe(14.5);
    throw rollback;
  });
  await expect(result).rejects.toBe(rollback);
});

it("creates a multipart store product, isolates its feature edit and removes its public photo when PostgreSQL rejects the commit", async () => {
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  const { app, service: subject } = await bootstrap(assembly);
  const ecommerce = subject.modules.ecommerce;
  const http = new Hono();
  http.route("/api/rbac/subjects", app.hono);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=",
    "base64",
  );
  let productId = "";
  let fileId = "";
  let path = "";
  const db = getDrizzle({});
  const result = withConsistencyTransaction(db, async () => {
    const store = await ecommerce.store.create({
      data: { title: { en: "Integration store" } },
    });
    const owner = await subject.create({ data: {} });
    const identity = await subject.module.identity.create({
      data: { email: randomUUID() + "@example.test" },
    });
    await subject.module.subjectsToIdentities.create({
      data: { subjectId: owner.id, identityId: identity.id },
    });
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: owner.id,
        ecommerceModuleStoreId: store.id,
        variant: "owner",
      },
    });
    const category = await ecommerce.category.create({ data: {} });
    const attribute = await subject.storeCatalogDirectories.create(
      owner.id,
      store.id,
      {
        kind: "attributes",
        language: "en",
        newKey: { title: "Integration color", field: "string" },
        value: "blue",
      },
    );
    const currencies = subject.modules.billing.currency;
    const first = await currencies.create({
      data: { slug: randomUUID(), title: "First test currency", symbol: "X" },
    });
    const second = await currencies.create({
      data: { slug: randomUUID(), title: "Second test currency", symbol: "Y" },
    });
    const prices = [
      { currencyId: first.id, amount: "2.25" },
      { currencyId: second.id, amount: "3.5" },
    ];
    const form = new FormData();
    form.set(
      "data",
      JSON.stringify({
        storeId: store.id,
        language: "en",
        product: {
          title: { en: "Integration desk" },
          kind: "physical",
          formula: "unit_price * quantity",
        },
        prices,
        categoryIds: [category.id],
        attributeIds: [attribute.id],
      }),
    );
    form.append(
      "images",
      new File([Uint8Array.from(png)], "desk.png", { type: "image/png" }),
    );
    const token = await signJwt(
      { subjectId: owner.id, type: "access", lifetimeInSeconds: 300 },
      RBAC_JWT_SECRET!,
    );
    const response = await http.request(
      `/api/rbac/subjects/${owner.id}/ecommerce-module/offers`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      },
    );
    const body = (await response.json()) as {
      data?: { product: { id: string } };
    };
    expect({ status: response.status, body }).toMatchObject({
      status: 201,
      body: { data: { product: { id: expect.any(String) } } },
    });
    productId = body.data!.product.id;
    const scope = { storeId: store.id, productId };
    const detail = await subject.storeProducts.detail(
      owner.id,
      scope,
      undefined,
      true,
    );
    expect(
      detail.offers[0].prices.map(({ currencyId, amount }) => [
        currencyId,
        Number(amount),
      ]),
    ).toEqual(
      expect.arrayContaining([
        [first.id, 2.25],
        [second.id, 3.5],
      ]),
    );
    const firstPrice = detail.offers[0].prices.find(
      ({ currencyId }) => currencyId === first.id,
    )!;
    const secondPrice = detail.offers[0].prices.find(
      ({ currencyId }) => currencyId === second.id,
    )!;
    const storedPrice = await ecommerce.attribute.findById({
      id: firstPrice.attributeId,
    });
    expect(storedPrice?.adminTitle).toBe(
      "Integration store | Integration desk | 2.25 First test currency",
    );
    expect(detail.relations?.categories.map((row) => row.categoryId)).toEqual([
      category.id,
    ]);
    const feature = detail.relations!.attributes.find(
      (row) => row.attributeId === attribute.id,
    )!;
    const offerId = detail.offers[0].id;
    expect(feature).toMatchObject({
      offerId,
      editable: true,
      value: { en: "blue" },
    });
    const secondOffer = await subject.ecommerceCatalog.createOffer({
      subjectId: owner.id,
      data: {
        storeId: store.id,
        productId,
        prices,
        configurationKey: "second",
      },
    });
    const otherStore = await ecommerce.store.create({ data: {} });
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: owner.id,
        ecommerceModuleStoreId: otherStore.id,
        variant: "owner",
      },
    });
    const foreign = await subject.ecommerceCatalog.createOffer({
      subjectId: owner.id,
      data: {
        storeId: otherStore.id,
        product: { title: { en: "Other desk" }, kind: "physical" },
        prices,
      },
    });
    const legacy = await ecommerce.productsToAttributes.create({
      data: { productId, attributeId: attribute.id },
    });
    await ecommerce.productsToAttributes.create({
      data: { productId, attributeId: firstPrice.attributeId },
    });
    const third = await currencies.create({
      data: { slug: randomUUID(), title: "Third test currency", symbol: "Z" },
    });
    const priceUpdate = await subject.storeProducts.update(owner.id, scope, {
      language: "en",
      offer: {
        id: offerId,
        prices: [
          {
            attributeId: firstPrice.attributeId,
            currencyId: first.id,
            amount: "5.25",
            expectedAmount: firstPrice.amount,
          },
        ],
        removedPrices: [
          {
            attributeId: secondPrice.attributeId,
            currencyId: second.id,
            expectedAmount: secondPrice.amount,
          },
        ],
        newPrices: [{ currencyId: third.id, amount: "4.75" }],
      },
    });
    const editedOffer = priceUpdate.offers.find(({ id }) => id === offerId)!;
    expect(
      editedOffer.prices.map(({ currencyId, amount }) => [
        currencyId,
        Number(amount),
      ]),
    ).toEqual(
      expect.arrayContaining([
        [first.id, 5.25],
        [third.id, 4.75],
      ]),
    );
    expect(editedOffer.prices).toHaveLength(2);
    const editedPrices = await Promise.all(
      editedOffer.prices.map(({ attributeId }) =>
        ecommerce.attribute.findById({ id: attributeId }),
      ),
    );
    expect(editedPrices.map((price) => price?.adminTitle)).toEqual(
      expect.arrayContaining([
        "Integration store | Integration desk | 5.25 First test currency",
        "Integration store | Integration desk | 4.75 Third test currency",
      ]),
    );
    expect(priceUpdate.productPrices).toContainEqual(
      expect.objectContaining({
        attributeId: firstPrice.attributeId,
        amount: firstPrice.amount,
      }),
    );
    expect(
      await ecommerce.attribute.findById({ id: firstPrice.attributeId }),
    ).toMatchObject({
      adminTitle: storedPrice?.adminTitle,
      number: firstPrice.amount,
    });
    expect(
      await ecommerce.attribute.findById({ id: secondPrice.attributeId }),
    ).toBeTruthy();
    expect(
      priceUpdate.offers.find(({ id }) => id === secondOffer.offer.id)?.prices,
    ).toHaveLength(2);
    const attach = {
      kind: "attach-attribute" as const,
      offerId: secondOffer.offer.id,
      attributeId: attribute.id,
    };
    await subject.storeProducts.update(owner.id, scope, { relation: attach });
    await subject.storeProducts.update(owner.id, scope, { relation: attach });
    await expect(
      subject.storeProducts.update(owner.id, scope, {
        relation: { ...attach, offerId: foreign.offer.id },
      }),
    ).rejects.toThrow("Permission error");
    await expect(
      subject.storeProducts.update(owner.id, scope, {
        relation: {
          kind: "remove-attribute",
          offerId: secondOffer.offer.id,
          id: feature.id,
        },
      }),
    ).rejects.toThrow("Permission error");
    await expect(
      subject.storeProducts.update(owner.id, scope, {
        relation: { kind: "remove-attribute", offerId, id: legacy.id },
      }),
    ).rejects.toThrow("Permission error");
    fileId = detail.relations!.images[0].fileId;
    const file = await subject.modules.fileStorage.file.findById({
      id: fileId,
    });
    path = join(process.cwd(), "public", file!.file);
    expect(await readFile(path)).toEqual(png);
    await subject.storeProducts.update(owner.id, scope, {
      relation: {
        kind: "update-attribute",
        offerId,
        id: feature.id,
        expectedUpdatedAt: feature.updatedAt,
        value: { en: "green" },
      },
    });
    const original = await ecommerce.attribute.findById({ id: attribute.id });
    expect(original?.string).toMatchObject({ en: "blue" });
    const edited = await subject.storeProducts.detail(
      owner.id,
      scope,
      undefined,
      true,
    );
    expect(edited.relations?.attributes).toContainEqual(
      expect.objectContaining({
        id: feature.id,
        value: expect.objectContaining({ en: "green" }),
      }),
    );
    const secondFeatures = edited.relations!.attributes.filter(
      (row) =>
        row.offerId === secondOffer.offer.id &&
        row.attributeId === attribute.id,
    );
    expect(secondFeatures).toHaveLength(1);
    expect(secondFeatures[0].value).toEqual({ en: "blue" });
    expect(edited.relations!.attributes).toContainEqual(
      expect.objectContaining({
        id: legacy.id,
        editable: false,
        value: { en: "blue" },
      }),
    );
    await subject.storeProducts.update(owner.id, scope, {
      relation: {
        kind: "remove-attribute",
        offerId: secondOffer.offer.id,
        id: secondFeatures[0].id,
      },
    });
    const updated = await subject.storeProducts.update(
      owner.id,
      scope,
      {
        relation: {
          kind: "add-attribute",
          offerId: secondOffer.offer.id,
          keyId: attribute.keyId!,
          value: { en: "white" },
        },
      },
      true,
    );
    expect(updated.relations?.attributes).toContainEqual(
      expect.objectContaining({
        offerId: secondOffer.offer.id,
        value: { en: "white" },
      }),
    );
    const otherDetail = await subject.storeProducts.detail(
      owner.id,
      { storeId: otherStore.id, productId: foreign.product.id },
      undefined,
      true,
    );
    expect(
      otherDetail.relations!.attributes.filter((row) => row.offerId),
    ).toEqual([]);
    // Let all file and database writes succeed before failing at COMMIT.
    await subject.repository.db.execute(
      sql`CREATE TEMP TABLE product_commit_check (value integer UNIQUE DEFERRABLE INITIALLY DEFERRED) ON COMMIT DROP`,
    );
    await subject.repository.db.execute(
      sql`INSERT INTO product_commit_check VALUES (1), (1)`,
    );
  });
  await expect(result).rejects.toMatchObject({ code: "23505" });
  expect(await ecommerce.product.findById({ id: productId })).toBeFalsy();
  expect(
    await subject.modules.fileStorage.file.findById({ id: fileId }),
  ).toBeFalsy();
  await expect(access(path)).rejects.toMatchObject({ code: "ENOENT" });
});

it("recalculates a store product quote after a formula save and leaves a shared attribute's other product intact", async () => {
  const assembly = createAppAssembly();
  configureSubjectRecordAccess(assembly);
  const { app, service: subject } = await bootstrap(assembly);
  const ecommerce = subject.modules.ecommerce;
  const http = new Hono();
  http.route("/api/rbac/subjects", app.hono);
  const rollback = new Error("Rollback catalogue fixtures");
  const result = withConsistencyTransaction(getDrizzle({}), async () => {
    const store = await ecommerce.store.create({ data: {} });
    const owner = await subject.create({ data: {} });
    const identity = await subject.module.identity.create({
      data: { email: randomUUID() + "@example.test" },
    });
    await subject.module.subjectsToIdentities.create({
      data: { subjectId: owner.id, identityId: identity.id },
    });
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: owner.id,
        ecommerceModuleStoreId: store.id,
        variant: "owner",
      },
    });
    const currency = await subject.modules.billing.currency.create({
      data: { slug: randomUUID(), title: "Test currency", symbol: "T" },
    });
    const previousFormula = "unit_price * quantity";
    const nextFormula = "unit_price * quantity * 2";
    const createOffer = async (title: string) =>
      subject.ecommerceCatalog.createOffer({
        subjectId: owner.id,
        data: {
          storeId: store.id,
          product: {
            title: { en: title },
            kind: "physical",
            formula: previousFormula,
            formulaVersion: "custom-label",
          },
          prices: [{ currencyId: currency.id, amount: "10" }],
        },
      });
    const primary = await createOffer("Primary product");
    const other = await createOffer("Other product");
    const productOwner = await subject.create({ data: {} });
    const productGrants = subject.module.subjectsToEcommerceModuleProducts;
    // A previous personal grant must not block a store administrator.
    await productGrants.create({
      data: {
        subjectId: productOwner.id,
        ecommerceModuleProductId: primary.product.id,
        variant: "owner",
      },
    });
    const catalog = await ecommerce.storesToProducts.catalog.catalog([
      primary.offer.id,
      other.offer.id,
    ]);
    // The catalog stores new formulas on the offer. This test exercises the
    // inherited product formula shared by two legacy catalog entries.
    let sharedFormulaId: string | undefined;
    for (const { product, offer } of [primary, other]) {
      const attributes = catalog.offerAttributes.get(offer.id) ?? [];
      for (const attribute of attributes) {
        if (!["price_formula", "formula_version"].includes(attribute.key)) {
          continue;
        }
        const [link] = await ecommerce.storesToProductsToAttributes.find(
          criteria({ storesToProductsId: offer.id, attributeId: attribute.id }),
        );
        await ecommerce.storesToProductsToAttributes.delete({ id: link.id });
        if (attribute.key === "price_formula") {
          sharedFormulaId ??= attribute.id;
        }
        await ecommerce.productsToAttributes.create({
          data: {
            productId: product.id,
            attributeId:
              attribute.key === "price_formula"
                ? sharedFormulaId!
                : attribute.id,
          },
        });
      }
    }

    const quote = async (offerId: string) =>
      ecommerce.storesToProducts.quote({
        offerId,
        quantity: 2,
        currencyId: currency.id,
      });
    const before = await quote(primary.offer.id);
    expect(before.charges[0]).toMatchObject({
      amount: "20.00",
      formula: previousFormula,
    });
    const token = await signJwt(
      { subjectId: owner.id, type: "access", lifetimeInSeconds: 300 },
      RBAC_JWT_SECRET!,
    );
    const response = await http.request(
      `/api/rbac/subjects/${owner.id}/ecommerce-module/stores/${store.id}/products/${primary.product.id}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          data: {
            priceFormula: {
              expected: previousFormula,
              expression: nextFormula,
            },
          },
        }),
      },
    );
    const body = await response.json();
    expect({ status: response.status, body }).toMatchObject({
      status: 200,
      body: {
        data: {
          canEditProduct: true,
          priceFormula: { expression: nextFormula, editable: true },
        },
      },
    });

    const after = await quote(primary.offer.id);
    expect(after.version).not.toEqual(before.version);
    expect(after.charges[0]).toMatchObject({
      amount: "40.00",
      formula: nextFormula,
      formulaVersion: "custom-label",
    });
    const otherQuote = await quote(other.offer.id);
    expect(otherQuote.charges[0]).toMatchObject({
      amount: "20.00",
      formula: previousFormula,
    });
    throw rollback;
  });
  await expect(result).rejects.toBe(rollback);
});
