import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer } from "../../actions";
import { randomUUID } from "node:crypto";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  createEcommerceOffer,
  setEcommerceCatalogueAttribute,
} from "./ecommerce-catalog";

afterEach(() => jest.restoreAllMocks());
test("offer dry run validates the complete graph without a write", async () => {
  const action = jest.spyOn(
    rbacModuleSubjectApi,
    "ecommerceModuleStoreFindByIdProductFindByIdOfferCreate",
  );
  const result = await createEcommerceOffer(
    {
      subjectId: randomUUID(),
      data: {
        storeId: randomUUID(),
        productId: randomUUID(),
        prices: [{ currencyId: randomUUID(), amount: "5000" }],
        stockQuantity: "3",
      },
    },
    {},
  );
  expect(result).toMatchObject({
    operation: "ecommerce-offer-create",
    dryRun: true,
  });
  expect(action).not.toHaveBeenCalled();
});
test("offer apply delegates to the same Subject operation with caller credentials", async () => {
  const subjectId = randomUUID();
  const productId = randomUUID();
  const storeId = randomUUID();
  const now = new Date();
  const common = { createdAt: now, updatedAt: now, variant: "default" };
  const action = jest
    .spyOn(
      rbacModuleSubjectApi,
      "ecommerceModuleStoreFindByIdProductFindByIdOfferCreate",
    )
    .mockResolvedValue({
      product: {
        ...common,
        id: productId,
        kind: "physical",
        type: "one_off",
        singleUnitPerOrder: false,
        slug: "test-product",
        adminTitle: "Test product",
        title: {},
        shortDescription: {},
        description: {},
        metadata: {},
      },
      offer: {
        ...common,
        id: randomUUID(),
        productId,
        storeId,
        sku: "test-offer",
        orderIndex: 0,
        className: null,
        configurationKey: "",
        settings: {},
      },
    });
  const headers = { Authorization: "Bearer caller-access-token" };
  const result = await createEcommerceOffer(
    {
      subjectId,
      data: {
        productId,
        storeId,
        prices: [{ currencyId: randomUUID(), amount: "5000" }],
      },
      dryRun: false,
    },
    headers,
  );
  expect(action).toHaveBeenCalledWith(
    expect.objectContaining({
      id: subjectId,
      ecommerceModuleStoreId: storeId,
      ecommerceModuleProductId: productId,
      options: { headers },
    }),
  );
  expect(result).toMatchObject({
    product: { id: productId },
    offer: { productId },
  });
});
test("stock dry run rejects fractional values and mismatched ownership scope", async () => {
  for (const ownerType of ["store", "offer"]) {
    await expect(
      setEcommerceCatalogueAttribute(
        {
          subjectId: randomUUID(),
          data: {
            owner: { type: ownerType, id: randomUUID() },
            key: "stock_quantity",
            field: "number",
            number: "1.5",
          },
        },
        {},
      ),
    ).rejects.toThrow();
  }
});

/**
 * Given a caller who knows only the offer ID, preview the change without HTTP.
 * On commit both the parent lookup and the scoped write use that caller's session.
 */
test("the published catalogue tool previews and applies a seller's offer attribute", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "seller", version: "1.0" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const name = "ecommerce-catalogue-attribute-set";
  const subjectId = randomUUID(),
    storeId = randomUUID(),
    offerId = randomUUID(),
    attributeId = randomUUID();
  const prefix = "/api/rbac/subjects/" + subjectId + "/ecommerce-module";
  const authorization = "Bearer seller-session";
  const data = {
    owner: { type: "offer", id: offerId },
    key: "stock_quantity",
    field: "number",
    number: "12",
  };
  const requests: unknown[] = [];
  const call = async (dryRun?: boolean) => {
    const response = await client.callTool({
      name,
      arguments: { subjectId, data, dryRun },
      _meta: { authorization },
    });
    const [block] = CallToolResultSchema.parse(response).content;
    if (block?.type !== "text")
      throw new Error("Missing catalogue tool response");
    return JSON.parse(block.text);
  };
  try {
    await server.connect(writer);
    await client.connect(reader);
    const tool = (await client.listTools()).tools.find((t) => t.name === name);
    expect(tool?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    });
    expect(tool?.inputSchema.properties).toHaveProperty("data");
    jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname;
      requests.push([
        init?.method,
        path,
        new Headers(init?.headers).get("authorization"),
        init?.body ? JSON.parse(String(init.body)) : undefined,
      ]);
      if (path === prefix + "/catalogue-context")
        return Response.json({ data: { offers: [{ id: offerId, storeId }] } });
      if (
        path ===
        prefix + "/stores/" + storeId + "/offers/" + offerId + "/attributes"
      )
        return Response.json({ data: { id: attributeId, number: "12" } });
      throw new Error("Unexpected request");
    });
    expect(await call()).toMatchObject({
      ok: true,
      data: { dryRun: true, data },
    });
    expect(requests).toEqual([]);
    expect(await call(false)).toMatchObject({
      ok: true,
      data: { id: attributeId, number: "12" },
    });
    expect(requests).toEqual([
      ["GET", prefix + "/catalogue-context", authorization, undefined],
      [
        "POST",
        prefix + "/stores/" + storeId + "/offers/" + offerId + "/attributes",
        authorization,
        {
          data: {
            key: "stock_quantity",
            field: "number",
            number: "12",
            type: "feature",
          },
        },
      ],
    ]);
  } finally {
    await client.close();
    await server.close();
  }
});
