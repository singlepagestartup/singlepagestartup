/**
 * BDD Suite: Discover and execute server SDK methods over MCP
 * Given a connected user with a profile and store
 * When a client discovers a method and previews or commits a change
 * Then the SDK receives the selected data under that user's session.
 */
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer } from "../../actions";

afterEach(() => jest.restoreAllMocks());

it("finds operations by purpose and distinguishes personal profiles, drafts and record reads", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "method-discovery", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const discover = async (
    query: string,
    extra: Record<string, unknown> = {},
  ) => {
    const result = await client.callTool({
      name: "sdk-methods",
      arguments: { query, ...extra },
    });
    const [part] = CallToolResultSchema.parse(result).content;
    if (part.type !== "text") throw new Error("Missing SDK documentation");
    return JSON.parse(part.text).data;
  };
  const fetch = jest.spyOn(globalThis, "fetch");
  try {
    await server.connect(writer);
    await client.connect(reader);
    const employee =
      "rbac.subject.ecommerceModuleStoreFindByIdEmployeeFindById";
    expect((await discover(employee)).readOnly).toBe(true);
    expect((await discover(employee + "WorkWalletUpdate")).total).toBe(0);
    const rotations = [
      "rbac.subject.rotateStoreProvider",
      "rbac.subject.rotateAdminProvider",
    ];
    expect((await discover("replace provider account")).methods).toEqual(
      expect.arrayContaining(rotations),
    );
    for (const method of rotations) {
      const details = await discover(method);
      expect(details.tool).toBeNull();
      expect(details).not.toHaveProperty("props");
      for (const dryRun of [true, false]) {
        const response = await client.callTool({
          name: "sdk-call",
          arguments: { method, props: {}, dryRun },
          _meta: { authorization: "Bearer test-owner" },
        });
        const [part] = CallToolResultSchema.parse(response).content;
        if (part.type !== "text") throw new Error("Missing SDK response");
        expect(JSON.parse(part.text).ok).toBe(false);
      }
    }
    const workspace = "rbac.subject.articleWorkspace";
    const compact = await discover("author profiles");
    expect(compact.methods).toContain(workspace);
    expect(compact.methods).not.toContain("rbac.subject.telegramBootstrap");
    expect(compact).not.toHaveProperty("descriptions");
    const details = await discover(workspace);
    expect(details.readOnly).toBe(true);
    expect(
      (await discover("rbac.subject.ecommerceModuleCatalogContext")).readOnly,
    ).toBe(true);
    expect(await discover("rbac.subject.updateArticle")).not.toHaveProperty(
      "readOnly",
    );
    expect(details.description).toMatch(
      /socialModuleProfileId.*drafts.*articleId/,
    );
    const page = await discover("rbac.subject AUTHOR profiles", {
      includeDescriptions: true,
    });
    expect(page.descriptions[workspace]).toBe(details.description);
    expect(Object.keys(page.descriptions)).toEqual(page.methods);
    const first = await discover("rbac.subject", {
      includeDescriptions: true,
      limit: 2,
    });
    expect(Object.keys(first.descriptions)).toHaveLength(2);
    expect(first.nextOffset).toBe(2);
    expect((await discover("rbac.subject.createArticle")).description).toMatch(
      /draft.*teaser.*createArticleWidget/i,
    );
    const blocks = await discover("Website Builder body");
    expect(blocks.methods).toContain("rbac.subject.createArticleWidget");
    expect(
      (await discover("rbac.subject.createArticleWidget")).description,
    ).toMatch(/public or private/i);
    expect(
      (
        await discover(
          "rbac.subject.socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind",
        )
      ).description,
    ).toMatch(/placementId.*orderIndex/);
    expect((await discover("rbac.subject.updateArticle")).description).toMatch(
      /slug.*seo.*published.*draft.*guest/i,
    );
    expect(
      (await discover("rbac.subject.blogModuleArticleCreate")).description,
    ).toMatch(
      /publish immediately.*automatically selected personal profile.*createArticle/i,
    );
    const cover = await discover("rbac.subject.updateArticleCover");
    expect(cover.props.data).toContain("fileStorageModuleFileId");
    expect(cover.description).toMatch(/separate public copy/);
    expect((await discover("host.page.resolvePageSeo")).readOnly).toBe(true);
    const edit = "rbac.subject.updateArticleWidget";
    expect((await discover("attach image")).methods).toContain(edit);
    expect((await discover(edit)).description).toMatch(
      /placementId.*media.*omit title and description/i,
    );
    const receipt = await discover("billing.transaction.findByIdReceipt");
    const record = await discover("billing.transaction.findById");
    expect(receipt.description).toMatch(/receipt/i);
    expect(record.description).not.toEqual(receipt.description);
    expect((await discover("blog.article.findById")).description).toEqual(
      record.description,
    );
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await client.close();
    await server.close();
  }
});

it("keeps agent key masks out of the model context while returning provider metadata", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "provider-settings", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const id = randomUUID();
  const agentSubjectId = randomUUID();
  const connection = {
    subjectId: agentSubjectId,
    provider: "openai",
    active: true,
  };
  try {
    await server.connect(writer);
    await client.connect(reader);
    jest.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname;
      if (path === "/api/rbac/subjects/authentication/me")
        return Response.json({ data: { id, authenticated: true } });
      if (!path.endsWith("/agents/" + agentSubjectId + "/provider-connections"))
        throw new Error("Unexpected route");
      return Response.json({
        data: { connections: [{ ...connection, maskedKey: "ab••••••••12" }] },
      });
    });
    for (const store of [false, true]) {
      const response = await client.callTool({
        name: "sdk-call",
        arguments: {
          method: store
            ? "rbac.subject.storeAgentProviderConnections"
            : "rbac.subject.adminAgentProviderConnections",
          props: { agentSubjectId, ...(store && { storeId: randomUUID() }) },
          dryRun: false,
        },
        _meta: { authorization: "Bearer test-owner" },
      });
      const [part] = CallToolResultSchema.parse(response).content;
      if (part.type !== "text") throw new Error("Missing SDK response");
      expect(JSON.parse(part.text).data).toEqual({ connections: [connection] });
    }
  } finally {
    await client.close();
    await server.close();
  }
});

it("reports a failed workspace read as repeatable, without making failed writes repeatable", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "article-recovery", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const id = randomUUID();
  const props = {
    socialModuleProfileId: randomUUID(),
    articleId: randomUUID(),
  };
  const method = "rbac.subject.articleWorkspace";
  const call = async (dryRun = false, data?: Record<string, unknown>) => {
    const response = await client.callTool({
      name: "sdk-call",
      arguments: {
        method: data ? "rbac.subject.updateArticleCover" : method,
        props: data ? { ...props, data } : props,
        dryRun,
      },
      _meta: { authorization: "Bearer mock-author" },
    });
    const [part] = CallToolResultSchema.parse(response).content;
    if (part.type !== "text") throw new Error("Missing SDK response");
    return JSON.parse(part.text);
  };
  try {
    await server.connect(writer);
    await client.connect(reader);
    const requests: string[] = [];
    jest.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
      const path = new URL(String(url)).pathname;
      if (path === "/api/rbac/subjects/authentication/me")
        return Response.json({ data: { id, authenticated: true } });
      requests.push(options?.method || "GET");
      return Response.json(
        { message: "Conflict error. Publication file ownership changed" },
        { status: 409 },
      );
    });
    expect(await call()).toMatchObject({
      ok: false,
      status: 409,
      type: "sdk-call",
      meta: { method, readOnly: true },
    });
    const source = { fileStorageModuleFileId: randomUUID() };
    expect(await call(true, source)).toMatchObject({
      ok: true,
      data: { dryRun: true },
    });
    for (const dryRun of [true, false]) {
      expect(
        await call(dryRun, { ...source, coverUploadId: null }),
      ).toMatchObject({ ok: false });
    }
    expect(requests).toEqual(["GET"]);
    const failed = await call(false, source);
    expect(failed).toMatchObject({ ok: false, status: 409 });
    expect(failed).not.toHaveProperty("meta.readOnly");
    expect(requests).toEqual(["GET", "PATCH"]);
  } finally {
    await client.close();
    await server.close();
  }
});

it("previews and forwards just the image to the selected article placement as the caller", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "widget-image", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const id = randomUUID();
  const authorization = "Bearer widget-test";
  const method = "rbac.subject.updateArticleWidget";
  const props = {
    socialModuleProfileId: randomUUID(),
    articleId: randomUUID(),
    placementId: randomUUID(),
    data: {
      material: {
        kind: "media",
        items: [{ fileStorageModuleFileId: randomUUID() }],
      },
    },
  };
  const call = async (dryRun: boolean) => {
    const result = await client.callTool({
      name: "sdk-call",
      arguments: { method, props, dryRun },
      _meta: { authorization },
    });
    const [part] = CallToolResultSchema.parse(result).content;
    if (part.type !== "text") throw new Error("Missing widget result");
    return JSON.parse(part.text);
  };
  const writes: unknown[] = [];
  try {
    await server.connect(writer);
    await client.connect(reader);
    jest.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
      expect(new Headers(options?.headers).get("authorization")).toBe(
        authorization,
      );
      const path = new URL(String(url)).pathname;
      if (path === "/api/rbac/subjects/authentication/me")
        return Response.json({ data: { id, authenticated: true } });
      expect(path).toBe(
        `/api/rbac/subjects/${id}/social-module/profiles/${props.socialModuleProfileId}/blog-module/articles/${props.articleId}/widgets/${props.placementId}`,
      );
      expect(options?.method).toBe("PATCH");
      writes.push(JSON.parse(String(options?.body)));
      return Response.json({ data: { id: props.articleId } });
    });
    expect(await call(true)).toMatchObject({
      ok: true,
      data: { method, dryRun: true },
    });
    expect(writes).toEqual([]);
    expect(await call(false)).toMatchObject({
      ok: true,
      data: { id: props.articleId },
    });
    expect(writes).toEqual([{ data: props.data }]);
  } finally {
    await client.close();
    await server.close();
  }
});

it("forwards SDK fields and only the selected attachment under the signed-in user", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "article-author", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const name = "sdk-call";
  const id = randomUUID(),
    profileId = randomUUID(),
    threadId = randomUUID(),
    messageId = randomUUID(),
    attachmentId = randomUUID();
  const authorization = "Bearer article-test";
  const source = { threadId, messageId, imageIds: [attachmentId] };
  const prefix = "/api/rbac/subjects/" + id;
  const articleId = randomUUID();
  const method = "rbac.subject.updateArticleCover";
  const input = { coverUploadId: attachmentId };
  const call = async (extra: Record<string, unknown>, dryRun = true) => {
    const response = await client.callTool({
      name,
      arguments: {
        method,
        props: {
          socialModuleProfileId: profileId,
          articleId,
          data: input,
          inlineImages: [{ id: attachmentId, file: { attachment: 1 } }],
          ...extra,
        },
        dryRun,
      },
      _meta: { authorization, "singlepagestartup.com/message": source },
    });
    const [part] = CallToolResultSchema.parse(response).content;
    if (part.type !== "text") throw new Error("Missing draft result");
    return JSON.parse(part.text);
  };
  const writes: FormData[] = [];
  let downloads = 0;
  let saved: {
    id: string;
    variant: string;
    title: { en: string };
    description: { en: string };
  } | null = null;
  try {
    await server.connect(writer);
    await client.connect(reader);
    const tool = (await client.listTools()).tools.find((t) => t.name === name);
    expect(tool?.inputSchema.properties).toHaveProperty("props");
    const schema = await client.callTool({
      name: "sdk-methods",
      arguments: { query: method },
    });
    const [part] = CallToolResultSchema.parse(schema).content;
    if (part.type !== "text") throw new Error("Missing article schema");
    expect(JSON.parse(part.text).data).toMatchObject({
      method,
      tool: name,
      props: {
        socialModuleProfileId: "string",
        data: expect.stringContaining("coverUploadId"),
      },
    });
    expect(JSON.parse(part.text).data.props).not.toHaveProperty("id");
    jest.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
      expect(new Headers(options?.headers).get("authorization")).toBe(
        authorization,
      );
      const path = new URL(String(url)).pathname;
      if (path === "/api/rbac/subjects/authentication/me")
        return Response.json({ data: { id, authenticated: true } });
      if (
        path ===
        prefix +
          "/customer-work/threads/" +
          threadId +
          "/messages/" +
          messageId +
          "/attachments/" +
          attachmentId
      ) {
        downloads++;
        return new Response("original photo");
      }
      if (
        path ===
          prefix +
            "/social-module/profiles/" +
            profileId +
            "/blog-module/articles/" +
            articleId +
            "/cover" &&
        options?.method === "PATCH" &&
        options.body instanceof FormData
      ) {
        writes.push(options.body);
        saved = {
          ...JSON.parse(String(options.body.get("data"))),
          id: articleId,
          variant: "hidden",
        };
        return Response.json({ data: saved });
      }
      throw new Error("Unexpected draft request");
    });
    expect(await call({})).toMatchObject({
      ok: true,
      type: name,
      data: { method, dryRun: true },
    });
    expect(
      await call({
        inlineImages: [{ id: attachmentId, file: { attachment: 2 } }],
      }),
    ).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining("Image count: 1") },
    });
    for (const invalid of [
      { id: randomUUID() },
      { subjectId: randomUUID() },
      { host: "https://example.test" },
      { options: { headers: { Authorization: "other" } } },
      { data: { ...input, subjectId: randomUUID() } },
      {
        inlineImages: [
          { id: attachmentId, file: { url: "https://example.com/image.jpg" } },
        ],
      },
    ])
      expect(await call(invalid, false)).toMatchObject({ ok: false });
    expect(downloads).toBe(0);
    expect(writes).toHaveLength(0);
    expect(await call({}, false)).toMatchObject({
      ok: true,
      data: { id: articleId, variant: "hidden" },
    });
    expect(writes).toHaveLength(1);
    const data = JSON.parse(String(writes[0].get("data")));
    expect(data).toEqual({ coverUploadId: attachmentId });
    const photo = writes[0].get("inlineImage:" + attachmentId);
    if (!photo || typeof photo === "string") throw new Error("Missing upload");
    expect(await photo.text()).toBe("original photo");
  } finally {
    await client.close();
    await server.close();
  }
});

it("keeps the normal Article API and its caller permissions even with chat metadata", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "article-editor", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const authorization = "Bearer ordinary-article-test";
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ message: "Permission denied" }, { status: 403 }),
    );
  try {
    await server.connect(writer);
    await client.connect(reader);
    const call = async (dryRun: boolean) => {
      const result = await client.callTool({
        name: "model-record-create",
        arguments: {
          module: "blog",
          model: "article",
          data: { variant: "card", title: { en: "Card" } },
          dryRun,
        },
        _meta: {
          authorization,
          "singlepagestartup.com/message": {
            threadId: randomUUID(),
            messageId: randomUUID(),
            imageIds: [],
          },
        },
      });
      const [part] = CallToolResultSchema.parse(result).content;
      if (part.type !== "text") throw new Error("Missing model result");
      return JSON.parse(part.text);
    };
    expect(await call(true)).toMatchObject({
      ok: true,
      data: { operation: "create", data: { variant: "card" } },
    });
    expect(request).not.toHaveBeenCalled();
    expect(await call(false)).toMatchObject({ ok: false });
    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe("/api/blog/articles");
    expect(options?.method).toBe("POST");
    expect(new Headers(options?.headers).get("authorization")).toBe(
      authorization,
    );
  } finally {
    await client.close();
    await server.close();
  }
});

it("discovers an offer method by name and calls the store route with the caller's session", async () => {
  const server = createMcpServer();
  const client = new Client({ name: "catalog-manager", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const authorization = "Bearer offer-test";
  const method =
    "rbac.subject.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet";
  const id = randomUUID();
  const store = randomUUID();
  const offer = randomUUID();
  const data = { key: "weight", field: "number", number: 125 };
  const props = {
    ecommerceModuleStoreId: store,
    ecommerceModuleOfferId: offer,
    data,
  };
  const call = async (
    name: string,
    args: Record<string, unknown>,
    meta = { authorization },
  ) => {
    const result = await client.callTool({
      name,
      arguments: args,
      _meta: meta,
    });
    const [part] = CallToolResultSchema.parse(result).content;
    if (part.type !== "text") throw new Error("Missing SDK response");
    return JSON.parse(part.text);
  };
  const request = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, options) => {
      expect(new Headers(options?.headers).get("authorization")).toBe(
        authorization,
      );
      const path = new URL(String(url)).pathname;
      if (path === "/api/rbac/subjects/authentication/me")
        return Response.json({ data: { id, authenticated: true } });
      expect(path).toBe(
        "/api/rbac/subjects/" +
          id +
          "/ecommerce-module/stores/" +
          store +
          "/offers/" +
          offer +
          "/attributes",
      );
      expect(options?.method).toBe("POST");
      expect(JSON.parse(String(options?.body))).toEqual({ data });
      return Response.json({ data: { attributeId: "saved" } });
    });
  try {
    await server.connect(writer);
    await client.connect(reader);
    const purpose = await call("sdk-methods", {
      query: "catalog attribute",
      includeDescriptions: true,
    });
    expect(purpose.data.methods).toEqual(
      expect.arrayContaining([
        method,
        "rbac.subject.ecommerceModuleStoreFindByIdAttributeSet",
        "rbac.subject.ecommerceModuleProductFindByIdAttributeSet",
      ]),
    );
    expect(purpose.data.descriptions[method]).toMatch(/offer ID/);
    const query = "rbac.subject AttributeSet";
    const first = await call("sdk-methods", { query, limit: 1 });
    expect(first.data.methods).toHaveLength(1);
    expect(first.data.nextOffset).toBe(1);
    const rest = await call("sdk-methods", {
      query,
      offset: first.data.nextOffset,
    });
    expect(rest.data.methods).not.toContain(first.data.methods[0]);
    expect([...first.data.methods, ...rest.data.methods]).toContain(method);
    const schema = await call("sdk-methods", { query: method });
    expect(schema.data).toMatchObject({
      method,
      tool: "sdk-call",
      authorization: expect.stringContaining("Subject.id"),
      props: {
        ecommerceModuleStoreId: "string",
        ecommerceModuleOfferId: "string",
        data: expect.stringContaining("key:"),
      },
    });
    expect(Object.keys(schema.data.props).sort()).toEqual(
      Object.keys(props).sort(),
    );
    for (const [query, tool] of [
      ["blog.article.create", "model-record-create"],
      [
        "blog.categories-to-articles.destroy",
        "relation-record-destroy-preview",
      ],
      ["rbac.subject.authenticationRefresh", null],
      ["rbac.subject.connectStoreProvider", null],
      ["rbac.subject.ecommerceModuleOrderPaymentCheck", null],
      ["rbac.subject.ecommerceModuleOrderPaymentProvider", null],
      ["rbac.subject.ecommerceModuleOrderFreezeSubscriptionPeriod", null],
      ["rbac.subject.telegramBootstrap", null],
      ["rbac.subject.customerWorkTelegramCheckout", null],
    ]) {
      const match = await call("sdk-methods", { query });
      expect(match.data.tool).toBe(tool);
      expect(match.data).not.toHaveProperty("props");
      expect(
        await call("sdk-call", { method: query, dryRun: false }),
      ).toMatchObject({ ok: false });
    }
    for (const other of [
      "rbac.subject.constructor",
      "rbac.subject.anything",
      method + ".call",
      "bogus.subject.createArticle",
    ])
      expect(
        await call("sdk-call", { method: other, props, dryRun: false }),
      ).toMatchObject({ ok: false });
    for (const extra of [
      { id: randomUUID() },
      { ecommerceModuleStoreId: ".." },
      { authorization },
      { options: {} },
      { ecommerceModuleOfferId: undefined },
    ])
      expect(
        await call("sdk-call", {
          method,
          props: { ...props, ...extra },
          dryRun: false,
        }),
      ).toMatchObject({ ok: false });
    expect(request).not.toHaveBeenCalled();
    expect(await call("sdk-call", { method, props })).toMatchObject({
      ok: true,
      data: { dryRun: true },
      meta: { method, readOnly: true },
    });
    expect(request).toHaveBeenCalledTimes(1);
    const committed = await call("sdk-call", { method, props, dryRun: false });
    expect(committed).toMatchObject({
      ok: true,
      data: { attributeId: "saved" },
    });
    expect(committed).not.toHaveProperty("meta.readOnly");
    expect(request).toHaveBeenCalledTimes(3);
  } finally {
    await client.close();
    await server.close();
  }
});
