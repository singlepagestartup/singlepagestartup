import { Service as CreateStoreAttribute } from "../../../startup/ecommerce/catalog/store-attribute/create";
import { Service as CreateAttributeCurrency } from "../../../startup/ecommerce/catalog/attribute-currency/create";
import { Service as CreateOffer } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/offer/create";
import { Service as UpdateAttribute } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/attribute/update";
import { Service as UpdateStore } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/store/update";
import { Service as CreateStore } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/store/create";
import { randomUUID } from "node:crypto";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { Service, type IConstructorProps, type IRecord } from "./index";
import { Service as StoreProducts } from "../product/store-management";

const owner = randomUUID();
const other = randomUUID();
const admin = randomUUID();
const storeId = randomUUID();
const otherStoreId = randomUUID();
const productId = randomUUID();
const currencyId = randomUUID();
const offerId = randomUUID();

function setup(onCommit?: () => void) {
  const tables: Record<string, IRecord[]> = Object.fromEntries(
    [
      "stores",
      "products",
      "attributes",
      "categories",
      "categories-to-products",
      "products-to-file-storage-module-files",
      "files",
      "attribute-keys",
      "currencies",
      "stores-to-products",
      "stores-to-products-to-stores-to-products",
      "stores-to-attributes",
      "products-to-attributes",
      "stores-to-products-to-attributes",
      "attribute-keys-to-attributes",
      "attributes-to-billing-module-currencies",
      "subjects-to-ecommerce-module-stores",
      "subjects-to-ecommerce-module-products",
      "profiles-to-ecommerce-module-products",
      "subjects-to-ecommerce-module-orders",
      "orders-to-billing-module-payment-intents",
      "orders-to-billing-module-payment-intents-to-stores-to-products",
      "orders-to-products-to-stores-to-products",
      "orders-to-products",
    ].map((name) => [name, []]),
  );
  const held: Record<string, number> = {};
  const locks: string[][] = [];
  const dependencies: IConstructorProps = {
    lockStoreMemberships: jest.fn().mockResolvedValue(undefined),
    lockProductGrant: async (id) =>
      tables["subjects-to-ecommerce-module-products"].find(
        (row) => row.id === id,
      ),
    issueRecordPermissions: jest.fn().mockResolvedValue(undefined),
    repository: {
      async withCatalogLock(_keys, operation) {
        const previous = structuredClone(tables);
        try {
          const database = {
            async transaction<T>(run: (tx: unknown) => Promise<T>) {
              const value = await run(tables);
              onCommit?.();
              return value;
            },
          };
          return await withConsistencyTransaction(
            database as Parameters<typeof withConsistencyTransaction>[0],
            operation,
          );
        } catch (error) {
          for (const name of Object.keys(tables)) {
            tables[name] = previous[name];
          }
          throw error;
        }
      },
    },
    entities: {},
    validateWorkTariff: jest.fn(async () => undefined),
    stock: {
      async withOfferLocks({ offerIds }, operation) {
        locks.push([...offerIds].sort());
        return operation();
      },
      async reservedQuantities({ offerIds }) {
        return Object.fromEntries(offerIds.map((id) => [id, held[id] ?? 0]));
      },
    },
  };
  for (const name of Object.keys(tables)) {
    dependencies.entities[name] = {
      async find(props) {
        const filters = props?.params?.filters?.and ?? [];
        return tables[name].filter(
          (row) =>
            Boolean(row.deletedAt) === (props?.params?.deleted === "only") &&
            filters.every((filter: any) =>
              filter.method === "inArray"
                ? filter.value.includes(row[filter.column])
                : JSON.stringify(row[filter.column]) ===
                  JSON.stringify(filter.value),
            ),
        );
      },
      async findById({ id }) {
        return tables[name].find((row) => row.id === id);
      },
      async create({ data }) {
        const row = { id: randomUUID(), ...data } as IRecord;
        tables[name].push(row);
        return row;
      },
      async delete({ id }) {
        const index = tables[name].findIndex((row) => row.id === id);
        return tables[name].splice(index, 1)[0];
      },
      async update({ id, data }) {
        const row = tables[name].find((item) => item.id === id)!;
        Object.assign(row, data);
        return row;
      },
    };
  }
  tables.stores.push(
    { id: storeId, title: { en: "Main Store", ru: "Основной магазин" } },
    { id: otherStoreId, adminTitle: "Outlet" },
  );
  tables.products.push({ id: productId, title: { en: "Wardrobe" } });
  tables.currencies.push({
    id: currencyId,
    slug: "rub",
    title: "Russian Ruble",
  });
  tables["subjects-to-ecommerce-module-stores"].push(
    {
      id: randomUUID(),
      subjectId: owner,
      ecommerceModuleStoreId: storeId,
      variant: "owner",
    },
    {
      id: randomUUID(),
      subjectId: other,
      ecommerceModuleStoreId: otherStoreId,
      variant: "owner",
    },
  );
  tables["subjects-to-ecommerce-module-products"].push({
    id: randomUUID(),
    subjectId: other,
    ecommerceModuleProductId: productId,
    variant: "owner",
  });
  tables["stores-to-products"].push({ id: offerId, storeId, productId });
  return {
    service: new Service(dependencies),
    tables,
    held,
    locks,
    dependencies,
  };
}

function stock(tables: Record<string, IRecord[]>, number = "3") {
  const attributeId = randomUUID();
  const keyId = randomUUID();
  const linkId = randomUUID();
  tables.attributes.push({ id: attributeId, number });
  tables["attribute-keys"].push({
    id: keyId,
    slug: "stock_quantity",
    field: "number",
    type: "feature",
  });
  tables["attribute-keys-to-attributes"].push({
    id: randomUUID(),
    attributeId,
    attributeKeyId: keyId,
  });
  tables["stores-to-products-to-attributes"].push({
    id: linkId,
    storesToProductsId: offerId,
    attributeId,
  });
  return { attributeId, keyId, linkId };
}

function newStoreProduct(onCommit?: () => void) {
  const { service, tables, dependencies } = setup(onCommit);
  const entities = dependencies.entities;
  const secondCurrency = randomUUID();
  const categoryId = randomUUID();
  const attributeId = randomUUID();
  tables.currencies.push({ id: secondCurrency, slug: "token", title: "Token" });
  tables.categories.push({ id: categoryId, variant: "default" });
  tables.attributes.push({ id: attributeId, string: { en: "Blue" } });
  const findAttributes = jest.fn().mockResolvedValue([{ id: attributeId }]);
  const discarded: string[] = [];
  const storePublicImage = jest.fn(async (file: File) => {
    const entity = await entities.files.create({ data: { id: file.name } });
    return {
      entity,
      discard: async () => {
        discarded.push(file.name);
      },
    };
  });
  const subject = {
    repository: dependencies.repository,
    protectedContent: {
      issueRecordPermissions: dependencies.issueRecordPermissions,
    },
    ecommerceCatalog: service,
    ecommerceModuleStoreFind: {
      execute: async () => [{ id: storeId, variants: ["owner"] }],
    },
    storeCatalogDirectories: { findAttributes },
    modules: {
      ecommerce: {
        store: entities.stores,
        category: entities.categories,
        storesToProductsToAttributes:
          entities["stores-to-products-to-attributes"],
        categoriesToProducts: entities["categories-to-products"],
        productsToFileStorageModuleFiles:
          entities["products-to-file-storage-module-files"],
      },
      fileStorage: { file: { storePublicImage } },
    },
  };
  const storeProducts = new StoreProducts(
    subject as unknown as ConstructorParameters<typeof StoreProducts>[0],
  );
  const data = {
    storeId,
    product: {
      title: { en: "Desk" },
      kind: "physical",
    },
    prices: [
      { currencyId, amount: "90.25" },
      { currencyId: secondCurrency, amount: "100" },
    ],
    categoryIds: [categoryId],
    attributeIds: [attributeId],
  };
  const images = [new File(["a"], "first.png"), new File(["b"], "second.png")];
  return {
    storeProducts,
    tables,
    findAttributes,
    discarded,
    storePublicImage,
    data,
    images,
  };
}

describe("seller catalogue ownership and atomic writes", () => {
  test("allows each active co-owner to manage the store and product while excluding other subjects", async () => {
    const { service, tables } = setup();
    const outsider = randomUUID();
    tables["subjects-to-ecommerce-module-stores"].push({
      id: randomUUID(),
      subjectId: other,
      ecommerceModuleStoreId: storeId,
      variant: "owner",
    });
    tables["subjects-to-ecommerce-module-products"].push({
      id: randomUUID(),
      subjectId: owner,
      ecommerceModuleProductId: productId,
      variant: "owner",
    });
    for (const [type, id] of [
      ["store", storeId],
      ["product", productId],
      ["offer", offerId],
    ] as const) {
      for (const subjectId of [owner, other]) {
        await expect(
          service.assertOwner(subjectId, type, id),
        ).resolves.toBeUndefined();
      }
      await expect(service.assertOwner(outsider, type, id)).rejects.toThrow(
        "another owner",
      );
    }
  });

  test("projects complete Store rate currencies without selecting one from multiple links", async () => {
    const { service, tables } = setup();
    const rate = await service.setAttribute({
      subjectId: owner,
      data: {
        owner: { type: "store", id: storeId },
        key: "dispatch_fee",
        field: "number",
        number: "20",
        currencyId,
      },
    });
    expect((await service.context(owner)).attributes).toMatchObject([
      { key: "dispatch_fee", currencyId, currencyIds: [currencyId] },
    ]);

    const secondCurrency = randomUUID();
    tables.currencies.push({ id: secondCurrency });
    tables["attributes-to-billing-module-currencies"].push({
      id: randomUUID(),
      attributeId: rate.id,
      billingModuleCurrencyId: secondCurrency,
    });
    expect((await service.context(owner)).attributes).toMatchObject([
      {
        key: "dispatch_fee",
        currencyId: undefined,
        currencyIds: [currencyId, secondCurrency],
      },
    ]);
  });

  test("creates two currency prices and links the selected category, existing attribute and ordered photos", async () => {
    const f = newStoreProduct();
    const { product, offer } = await f.storeProducts.createOffer(
      owner,
      f.data,
      f.images,
    );
    expect(
      f.tables["attributes-to-billing-module-currencies"].map(
        (row) => row.billingModuleCurrencyId,
      ),
    ).toEqual(f.data.prices.map((price) => price.currencyId));
    expect(f.tables.attributes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          adminTitle: "Основной магазин | Desk | 90.25 RUB",
        }),
        expect.objectContaining({
          adminTitle: "Основной магазин | Desk | 100 Token",
        }),
      ]),
    );
    expect(f.findAttributes).toHaveBeenCalledWith(
      storeId,
      f.data.attributeIds,
      true,
    );
    expect(f.tables["stores-to-products-to-attributes"]).toContainEqual(
      expect.objectContaining({
        storesToProductsId: offer.id,
        attributeId: f.data.attributeIds[0],
      }),
    );
    expect(f.tables["categories-to-products"]).toContainEqual(
      expect.objectContaining({
        productId: product.id,
        categoryId: f.data.categoryIds[0],
      }),
    );
    expect(
      f.tables["products-to-file-storage-module-files"].map(
        ({ fileStorageModuleFileId, orderIndex }) => [
          fileStorageModuleFileId,
          orderIndex,
        ],
      ),
    ).toEqual([
      ["first.png", 0],
      ["second.png", 1],
    ]);
    expect(f.discarded).toEqual([]);
  });

  test("names a reused product's offer price from its localized title and the store's admin title", async () => {
    const { service, tables } = setup();
    tables["stores-to-products"] = [];
    tables.products[0].title = { en: "Wardrobe", de: "Kleiderschrank" };
    const { offer } = await service.createOffer({
      subjectId: other,
      data: {
        storeId: otherStoreId,
        productId,
        language: "de",
        prices: [{ currencyId, amount: "1250" }],
      },
    });
    const link = tables["stores-to-products-to-attributes"].find(
      ({ storesToProductsId }) => storesToProductsId === offer.id,
    );
    expect(tables.attributes).toContainEqual(
      expect.objectContaining({
        id: link?.attributeId,
        number: "1250",
        adminTitle: "Outlet | Kleiderschrank | 1250 RUB",
      }),
    );
  });

  test("rolls back the offer and directory links and discards stored bytes if the next photo fails", async () => {
    const f = newStoreProduct();
    const before = structuredClone(f.tables);
    f.storePublicImage
      .mockImplementationOnce(async () => ({
        entity: { id: "first" },
        discard: async () => {
          f.discarded.push("first");
        },
      }))
      .mockRejectedValueOnce(new Error("invalid image"));
    await expect(
      f.storeProducts.createOffer(owner, f.data, f.images),
    ).rejects.toThrow("invalid image");
    expect(f.tables).toEqual(before);
    expect(f.discarded).toEqual(["first"]);
  });

  test("removes both uploaded files and their metadata if the database rejects the final commit", async () => {
    const f = newStoreProduct(() => {
      throw new Error("commit failed");
    });
    const before = structuredClone(f.tables);
    await expect(
      f.storeProducts.createOffer(owner, f.data, f.images),
    ).rejects.toThrow("commit failed");
    expect(f.storePublicImage).toHaveBeenCalledTimes(2);
    expect(f.discarded).toEqual(["second.png", "first.png"]);
    expect(f.tables).toEqual(before);
  });

  test("rejects another store, an inaccessible attribute, a hidden category and attachments on an existing product", async () => {
    const f = newStoreProduct();
    const before = structuredClone(f.tables);
    await expect(
      f.storeProducts.createOffer(other, f.data, f.images),
    ).rejects.toThrow("another owner");
    await expect(
      f.storeProducts.createOffer(
        owner,
        { ...f.data, attributeIds: [randomUUID()] },
        f.images,
      ),
    ).rejects.toThrow("unavailable");
    await expect(
      f.storeProducts.createOffer(
        owner,
        {
          ...f.data,
          productId,
          product: undefined,
          categoryIds: [],
          attributeIds: [],
        },
        f.images,
      ),
    ).rejects.toThrow("new product");
    f.tables.categories[0].variant = "hidden";
    before.categories[0].variant = "hidden";
    await expect(
      f.storeProducts.createOffer(owner, f.data, f.images),
    ).rejects.toThrow("Category is unavailable");
    expect(f.storePublicImage).not.toHaveBeenCalled();
    expect(f.tables).toEqual(before);
  });
  test("only a store owner or an authorized operator can change delivery and add-on links for its product", async () => {
    const { service, tables } = setup();
    const targetStoresToProductsId = randomUUID();
    const data = {
      sourceStoresToProductsId: offerId,
      targetStoresToProductsId,
      variant: "delivery",
    };
    const create = {
      resource: service.offerLinkAccess,
      method: "POST",
      data,
    };
    const save = jest.fn(async () => undefined);
    await expect(
      service.withCatalogWrite({ ...create, subjectId: other }, save),
    ).rejects.toThrow("another owner");
    expect(save).not.toHaveBeenCalled();
    await service.withCatalogWrite({ ...create, subjectId: owner }, save);
    await service.withCatalogWrite({ ...create, operator: true }, save);
    expect(save).toHaveBeenCalledTimes(2);

    const id = randomUUID();
    tables["stores-to-products-to-stores-to-products"].push({ id, ...data });
    await expect(
      service.withCatalogWrite(
        {
          ...create,
          id,
          subjectId: other,
          method: "PATCH",
          data: { variant: "fulfilled-by" },
        },
        save,
      ),
    ).rejects.toThrow("another owner");
    await expect(
      service.withCatalogWrite(
        {
          resource: service.offerAccess,
          method: "DELETE",
          subjectId: owner,
          id: offerId,
          data: {},
        },
        save,
      ),
    ).rejects.toThrow("product services");
    expect(save).toHaveBeenCalledTimes(2);
  });
  test("an owner can stop sales with held stock while used offers refuse physical deletion", async () => {
    const { service, tables, held, dependencies } = setup();
    stock(tables, "invalid");
    held[offerId] = 2;
    tables[
      "orders-to-billing-module-payment-intents-to-stores-to-products"
    ].push({
      id: randomUUID(),
      offerId,
      orderPaymentAllocationId: randomUUID(),
    });
    await service.withCatalogWrite(
      {
        subjectId: owner,
        resource: service.offerAccess,
        id: offerId,
        method: "PATCH",
        data: { variant: "hidden" },
      },
      () =>
        dependencies.entities["stores-to-products"].update({
          id: offerId,
          data: { variant: "hidden" },
        }),
    );
    expect(tables["stores-to-products"][0].variant).toBe("hidden");
    await expect(
      service.withCatalogWrite(
        {
          subjectId: owner,
          resource: service.offerAccess,
          id: offerId,
          method: "DELETE",
          data: {},
        },
        async () => undefined,
      ),
    ).rejects.toThrow("archived");
  });
  test("a second SKU keeps the same store and has independent prices and stock", async () => {
    const { service, tables } = setup();
    const oldSettings = {
      receiptMethod: "pickup" as const,
      pickupPointIds: ["former-collection-point"],
    };
    const result = await service.createOffer({
      subjectId: owner,
      data: {
        productId,
        prices: [{ currencyId, amount: "5000" }],
        stockQuantity: "3",
        settings: oldSettings,
      },
    });
    expect(result.offer.storeId).toBe(storeId);
    expect(result.offer.productId).toBe(productId);
    expect(result.offer.settings).toMatchObject({ receiptMethod: "pickup" });
    expect(result.offer.settings).not.toHaveProperty("pickupPointIds");
    expect(
      tables["subjects-to-ecommerce-module-products"].map(
        (row) => row.subjectId,
      ),
    ).toEqual([other]);
    expect(tables.attributes.map((row) => row.number)).toEqual(["5000", "3"]);
    await expect(
      service.assertOwner(owner, "product", productId),
    ).resolves.toBeUndefined();
    await expect(
      service.assertOwner(other, "product", productId),
    ).rejects.toThrow("another owner");
  });

  test("new Product, offer and prices roll back when a currency is missing", async () => {
    const { service, tables } = setup();
    const before = structuredClone(tables);
    await expect(
      service.createOffer({
        subjectId: owner,
        data: {
          product: {
            title: { en: "New wardrobe" },
            kind: "physical",
          },
          prices: [{ currencyId: randomUUID(), amount: "5000" }],
        },
      }),
    ).rejects.toThrow("unavailable");
    expect(tables).toEqual(before);
  });

  test("rejects additional store offers for a profile's publication product", async () => {
    const { service, tables } = setup();
    tables["profiles-to-ecommerce-module-products"].push({
      id: randomUUID(),
      profileId: randomUUID(),
      ecommerceModuleProductId: productId,
      variant: "publication",
    });
    await expect(
      service.createOffer({
        subjectId: owner,
        data: {
          storeId,
          productId,
          prices: [{ currencyId, amount: "0.01" }],
        },
      }),
    ).rejects.toThrow("original store offer");
    await expect(
      new CreateOffer({ ecommerceCatalog: service }).execute({
        subjectId: owner,
        storeId: storeId,
        data: { productId: productId, sku: randomUUID() },
      }),
    ).rejects.toThrow("original store offer");
    expect(tables["stores-to-products"]).toHaveLength(1);
  });

  test("creates a physical Product with offer prices and stock and no formula attributes", async () => {
    const { service, tables } = setup();
    const { product, offer } = await service.createOffer({
      subjectId: owner,
      data: {
        product: { title: { en: "New wardrobe" }, kind: "physical" },
        prices: [{ currencyId, amount: "5000" }],
        stockQuantity: 3,
      },
    });

    expect(offer.productId).toBe(product.id);
    expect(tables["products-to-attributes"]).toEqual([]);
    expect(tables["attribute-keys"].map(({ slug }) => slug)).toEqual([
      "price",
      "stock_quantity",
    ]);
    expect(tables.attributes.map(({ number }) => number)).toEqual([
      "5000",
      "3",
    ]);
  });

  test("a new product follows the store and validates its formula", async () => {
    const { service, tables } = setup();
    const result = await service.createOffer({
      subjectId: owner,
      data: {
        product: {
          title: { en: "New wardrobe" },
          kind: "physical",
          formula: "unit_price * quantity + 5",
        },
        prices: [{ currencyId, amount: "5000" }],
      },
    });
    await expect(
      service.assertOwner(owner, "product", result.product.id),
    ).resolves.toBeUndefined();
    await expect(
      service.assertOwner(other, "product", result.product.id),
    ).rejects.toThrow("another owner");
    expect(tables["attribute-keys"]).toContainEqual(
      expect.objectContaining({ slug: "price_formula", field: "formula" }),
    );
    expect(tables.attributes).toContainEqual(
      expect.objectContaining({
        adminTitle: "price_formula",
        formula: "unit_price * quantity + 5",
      }),
    );
    expect(
      tables.attributes.find(({ adminTitle }) => adminTitle === "price_formula")
        ?.string,
    ).toBeUndefined();
    expect(tables.attributes).toContainEqual(
      expect.objectContaining({
        adminTitle: "formula_version",
        string: { en: "1" },
      }),
    );
    await expect(
      service.createOffer({
        subjectId: owner,
        data: {
          product: {
            title: { en: "Invalid" },
            kind: "physical",
            formula: "process.exit()",
          },
          prices: [{ currencyId, amount: "5000" }],
        },
      }),
    ).rejects.toThrow("Validation error.");
  });

  test("keeps one canonical price formula through scoped edits and attribute changes", async () => {
    const { service, tables } = setup();
    const scope = {
      owner: { type: "product" as const, id: productId },
      key: "price_formula",
    };
    const created = await service.setAttribute({
      subjectId: owner,
      data: { ...scope, field: "formula", formula: "unit_price * quantity" },
    });
    const legacy = await service.setAttribute({
      subjectId: owner,
      data: { ...scope, field: "string", string: "unit_price * quantity + 1" },
    });
    expect(legacy).toMatchObject({
      id: created.id,
      formula: "unit_price * quantity + 1",
    });
    expect(legacy.string).toBeUndefined();
    const edit = (data: Record<string, unknown>) =>
      new UpdateAttribute({ ecommerceCatalog: service }).execute({
        subjectId: owner,
        storeId,
        attributeId: created.id,
        data: data,
      });
    await expect(
      edit({ string: { en: "unit_price * quantity", ru: "unit_price" } }),
    ).rejects.toThrow("Supply one price formula");
    await expect(
      edit({ formula: "unit_price / usd_per_million_wallet_tokens" }),
    ).rejects.toThrow("Wallet-token conversion inputs");
    await expect(edit({ formula: "process.exit()" })).rejects.toThrow(
      "Validation error.",
    );
    await expect(edit({ formula: null })).rejects.toThrow(
      "A Product formula is required",
    );
    await expect(
      edit({ formula: "unit_price", string: { en: "unit_price", ru: "" } }),
    ).resolves.toMatchObject({ formula: "unit_price", string: {} });
    await expect(
      edit({ adminTitle: "Unit price", string: { en: "", ru: "" } }),
    ).resolves.toMatchObject({
      adminTitle: "Unit price",
      formula: "unit_price",
    });
    await expect(
      edit({ string: { en: "unit_price", ru: "unit_price" } }),
    ).resolves.toMatchObject({
      formula: "unit_price",
      string: null,
    });
    expect(tables.attributes).toHaveLength(1);
    expect((await service.context(owner)).attributes).toEqual([
      expect.objectContaining({
        key: "price_formula",
        field: "formula",
        formula: "unit_price",
        text: "",
      }),
    ]);
  });

  test("accepts owner formula edits and preserves localized text on an attribute with two keys", async () => {
    const { service, tables } = setup();
    const created = await service.setAttribute({
      subjectId: owner,
      data: {
        owner: { type: "product", id: productId },
        key: "price_formula",
        field: "formula",
        formula: "unit_price",
      },
    });
    const keyId = randomUUID();
    tables["attribute-keys"].push({
      id: keyId,
      slug: "description",
      field: "string",
    });
    tables["attribute-keys-to-attributes"].push({
      id: randomUUID(),
      attributeId: created.id,
      attributeKeyId: keyId,
    });
    const edit = (data: Record<string, unknown>) =>
      new UpdateAttribute({ ecommerceCatalog: service }).execute({
        subjectId: owner,
        storeId,
        attributeId: created.id,
        data: data,
      });
    const string = { en: "Shipping surcharge", ru: "Доплата за доставку" };
    await expect(
      edit({ string, formula: "unit_price + 1" }),
    ).resolves.toMatchObject({
      string,
      formula: "unit_price + 1",
    });
    await expect(edit({ string: { en: "Delivery" } })).resolves.toMatchObject({
      string: { en: "Delivery" },
      formula: "unit_price + 1",
    });
    await expect(
      service.setAttribute({
        subjectId: owner,
        data: {
          owner: { type: "product", id: productId },
          key: "price_formula",
          field: "formula",
          formula: "unit_price + 2",
        },
      }),
    ).resolves.toMatchObject({
      id: created.id,
      adminTitle: created.adminTitle,
      string: { en: "Delivery" },
      formula: "unit_price + 2",
    });
  });

  test("accepts offer formulas and rejects formulas attached to stores or currencies", async () => {
    const { service } = setup();
    const formula = {
      key: "price_formula",
      field: "formula" as const,
      formula: "unit_price",
    };
    for (const data of [
      { ...formula, owner: { type: "store" as const, id: storeId } },
      {
        ...formula,
        owner: { type: "product" as const, id: productId },
        currencyId,
      },
    ]) {
      await expect(
        service.setAttribute({ subjectId: owner, data }),
      ).rejects.toThrow();
    }
    await expect(
      service.setAttribute({
        subjectId: owner,
        data: { ...formula, owner: { type: "offer", id: offerId } },
      }),
    ).resolves.toMatchObject({ formula: "unit_price" });
    const value = await service.setAttribute({
      subjectId: owner,
      data: { ...formula, owner: { type: "product", id: productId } },
    });
    for (const link of [
      () =>
        new CreateStoreAttribute({ ecommerceCatalog: service }).execute({
          subjectId: owner,
          storeId,
          data: { attributeId: value.id },
        }),
      () =>
        new CreateAttributeCurrency({ ecommerceCatalog: service }).execute({
          subjectId: owner,
          storeId,
          attributeId: value.id,
          data: { billingModuleCurrencyId: currencyId },
        }),
    ]) {
      await expect(link()).rejects.toThrow(
        "A price formula belongs to a product or offer and has no currency",
      );
    }
  });

  test("allows a non-pricing formula on a store", async () => {
    const { service } = setup();
    await expect(
      service.setAttribute({
        subjectId: owner,
        data: {
          owner: { type: "store", id: storeId },
          key: "surface_area",
          field: "formula",
          formula: "length * width",
        },
      }),
    ).resolves.toMatchObject({ formula: "length * width" });
  });

  test("refuses unrelated subjects on the seller path and accepts the operator path", async () => {
    const { service } = setup();
    for (const subjectId of [other, admin, randomUUID()]) {
      await expect(
        service.withCatalogWrite(
          {
            subjectId,
            resource: service.offerAccess,
            id: offerId,
            method: "PATCH",
            data: { variant: "hidden" },
          },
          async () => undefined,
        ),
      ).rejects.toThrow("another owner");
    }
    await expect(
      service.withCatalogWrite(
        {
          operator: true,
          resource: service.offerAccess,
          id: offerId,
          method: "PATCH",
          data: { variant: "hidden" },
        },
        async () => "saved",
      ),
    ).resolves.toBe("saved");
  });

  test("default links retain no new owner privilege and caller payload cannot assign ownership", async () => {
    const { service, tables } = setup();
    tables["subjects-to-ecommerce-module-stores"].push({
      id: randomUUID(),
      subjectId: other,
      ecommerceModuleStoreId: storeId,
      variant: "default",
    });
    await expect(service.assertOwner(other, "store", storeId)).rejects.toThrow(
      "another owner",
    );
    await expect(
      new CreateStore({ ecommerceCatalog: service }).execute({
        subjectId: owner,
        data: { slug: "forged", subjectId: owner, variant: "owner" } as never,
      }),
    ).rejects.toThrow();
    expect(
      tables["subjects-to-ecommerce-module-stores"].filter(
        (row) =>
          row.subjectId === owner &&
          row.ecommerceModuleStoreId === otherStoreId,
      ),
    ).toHaveLength(0);
  });

  test("raw stock update, unlink, retarget and key deletion refuse outstanding holds", async () => {
    const { service, tables, held, locks } = setup();
    const { attributeId, keyId, linkId } = stock(tables);
    held[offerId] = 2;
    for (const mutation of [
      {
        resource: service.attributeAccess,
        id: attributeId,
        method: "PATCH",
        data: { number: "1" },
      },
      {
        resource: service.attributeAccess,
        id: attributeId,
        method: "DELETE",
        data: {},
      },
      {
        resource: service.offerAttributeAccess,
        id: linkId,
        method: "DELETE",
        data: {},
      },
      {
        resource: service.offerAttributeAccess,
        id: linkId,
        method: "PATCH",
        data: { attributeId: randomUUID() },
      },
      {
        resource: service.attributeKeyAccess,
        id: keyId,
        method: "DELETE",
        data: {},
      },
    ]) {
      await expect(
        service.withCatalogWrite(
          { operator: true, ...mutation },
          async () => "saved",
        ),
      ).rejects.toThrow(/reservations/);
    }
    expect(locks.some((ids) => ids.includes(offerId))).toBe(true);
  });

  test("scoped stock update rejects malformed integers and values below holds", async () => {
    const { service, tables, held } = setup();
    stock(tables);
    held[offerId] = 2;
    await expect(
      service.setAttribute({
        subjectId: owner,
        data: {
          owner: { type: "offer", id: offerId },
          key: "stock_quantity",
          field: "number",
          number: "1",
        },
      }),
    ).rejects.toThrow("outstanding reservations");
    for (const value of ["", "1.5", "-1", "1e3"]) {
      await expect(
        service.createOffer({
          subjectId: owner,
          data: {
            productId,
            prices: [{ currencyId, amount: "1" }],
            stockQuantity: value,
          },
        }),
      ).rejects.toThrow();
    }
  });

  test("direct attribute and relation endpoints cannot bypass the product’s store owner", async () => {
    const { service, tables } = setup();
    const attributeId = randomUUID();
    tables.attributes.push({
      id: attributeId,
      string: { en: "unit_price * quantity" },
    });
    tables["products-to-attributes"].push({
      id: randomUUID(),
      productId,
      attributeId,
    });
    await expect(
      service.withCatalogWrite(
        {
          subjectId: other,
          resource: service.attributeAccess,
          id: attributeId,
          method: "PATCH",
          data: { string: { en: "0" } },
        },
        async () => undefined,
      ),
    ).rejects.toThrow("another owner");
    await expect(
      service.withCatalogWrite(
        {
          subjectId: other,
          resource: service.storeAttributeAccess,
          method: "POST",
          data: { storeId: otherStoreId, attributeId },
        },
        async () => undefined,
      ),
    ).rejects.toThrow("another owner");
  });

  test("batch authorization rejects a foreign record before any write", async () => {
    const { service, tables } = setup();
    let writes = 0;
    await expect(
      service.mutateBatch(
        [
          {
            subjectId: owner,
            resource: service.storeAccess,
            id: storeId,
            method: "PATCH",
            data: {},
          },
          {
            subjectId: owner,
            resource: service.storeAccess,
            id: otherStoreId,
            method: "PATCH",
            data: {},
          },
        ],
        async () => ++writes,
      ),
    ).rejects.toThrow("another owner");
    expect(writes).toBe(0);
    expect(tables.stores).toHaveLength(2);
  });

  test("find-or-create authorizes an existing match without granting its ownership", async () => {
    const { service, tables } = setup();
    await expect(
      service.findOrCreate(
        {
          subjectId: other,
          resource: service.productAccess,
          method: "POST",
          data: { title: { en: "Wardrobe" } },
        },
        async () => "existing",
        async () => tables.products[0],
      ),
    ).rejects.toThrow("another owner");
    await expect(
      service.findOrCreate(
        {
          operator: true,
          resource: service.productAccess,
          method: "POST",
          data: { title: { en: "Wardrobe" } },
        },
        async () => "existing",
        async () => tables.products[0],
      ),
    ).resolves.toBe("existing");
    expect(tables["subjects-to-ecommerce-module-products"]).toHaveLength(1);
  });
});

test("a stale store form cannot overwrite translations saved by another editor", async () => {
  const { service, tables } = setup();
  const store = tables.stores[0];
  store.updatedAt = new Date("2026-01-05T12:30:00.123Z");
  store.title = { ru: "Студия", en: "Studio" };
  const patch = {
    data: { title: { ru: "Мастерская", en: "Studio" } },
  } as const;
  await expect(
    new UpdateStore({ ecommerceCatalog: service }).execute({
      subjectId: owner,
      storeId: store.id,
      expectedUpdatedAt: "2026-01-05T12:30:00.122Z",
      data: patch.data,
    }),
  ).rejects.toThrow("Store settings have changed");
  expect(tables.stores[0].title).toEqual({ ru: "Студия", en: "Studio" });
  const updated = await new UpdateStore({ ecommerceCatalog: service }).execute({
    subjectId: owner,
    storeId: store.id,
    expectedUpdatedAt: "2026-01-05T12:30:00.123Z",
    data: patch.data,
  });
  expect(updated?.title).toEqual(patch.data.title);
});

test("assigns a new store to its creator and rejects unrelated subjects, including a project admin", async () => {
  const { service, tables } = setup();
  const store = await new CreateStore({ ecommerceCatalog: service }).execute({
    subjectId: owner,
    data: { title: { en: "New store" } },
  });
  expect(
    tables["subjects-to-ecommerce-module-stores"].find(
      (grant) => grant.ecommerceModuleStoreId === store.id,
    )?.subjectId,
  ).toBe(owner);
  await expect(
    new UpdateStore({ ecommerceCatalog: service }).execute({
      subjectId: other,
      storeId: store.id,
      data: { title: { en: "Other store" } },
    }),
  ).rejects.toThrow("another owner");
  await expect(
    new UpdateStore({ ecommerceCatalog: service }).execute({
      subjectId: admin,
      storeId: store.id,
      data: { title: { en: "Admin store" } },
    }),
  ).rejects.toThrow("another owner");
  expect(tables.stores.find((row) => row.id === store.id)?.title).toEqual({
    en: "New store",
  });
});

describe("administrator-managed offers", () => {
  test("a seller cannot enable wallet deposits in either catalogue entry point", async () => {
    const { service, tables } = setup();
    const save = jest.fn();
    await expect(
      service.withCatalogWrite(
        {
          resource: service.productAccess,
          method: "PATCH",
          id: productId,
          subjectId: owner,
          data: { kind: "deposit" },
        },
        save,
      ),
    ).rejects.toThrow("require an administrator");
    await expect(
      service.createOffer({
        subjectId: owner,
        data: {
          product: { title: { en: "Top up" }, kind: "deposit" },
          storeId,
          prices: [{ currencyId, amount: "0" }],
        },
      }),
    ).rejects.toThrow("require an administrator");
    expect(save).not.toHaveBeenCalled();
    expect(tables["stores-to-products"]).toHaveLength(1);
  });

  test("only an administrator can change a wallet deposit product or its associations", async () => {
    const { service, tables } = setup();
    tables.products.find((row) => row.id === productId)!.kind = "deposit";
    const attributeId = randomUUID();
    tables.attributes.push({ id: attributeId, number: "3000" });
    tables["products-to-attributes"].push({
      id: randomUUID(),
      productId,
      attributeId,
    });
    const save = jest.fn(async () => ({}));
    for (const mutation of [
      {
        resource: service.productAccess,
        method: "PATCH",
        id: productId,
        data: { title: { en: "Changed" } },
        subjectId: other,
      },
      {
        resource: service.attributeAccess,
        method: "PATCH",
        id: attributeId,
        data: { number: "9000" },
        subjectId: other,
      },
      {
        resource: service.productAttributeAccess,
        method: "POST",
        data: { productId, attributeId },
        subjectId: other,
      },
      {
        resource: service.offerAccess,
        method: "PATCH",
        id: offerId,
        data: { settings: { closedForNewOrders: true } },
        subjectId: owner,
      },
    ]) {
      await expect(service.withCatalogWrite(mutation, save)).rejects.toThrow(
        "require an administrator",
      );
    }
    await expect(
      service.setAttribute({
        subjectId: other,
        data: {
          owner: { type: "product", id: productId },
          key: "price",
          field: "number",
          type: "price",
          number: "9000",
          currencyId,
        },
      }),
    ).rejects.toThrow("require an administrator");
    expect(save).not.toHaveBeenCalled();
    await service.withCatalogWrite(
      {
        resource: service.offerAccess,
        method: "PATCH",
        id: offerId,
        data: { settings: { closedForNewOrders: true } },
        operator: true,
      },
      save,
    );
    expect(save).toHaveBeenCalledTimes(1);
  });
});
