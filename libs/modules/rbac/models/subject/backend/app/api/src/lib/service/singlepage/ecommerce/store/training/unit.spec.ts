import { createHash, randomUUID } from "node:crypto";
import { Service as KnowledgeService } from "@sps/knowledge/backend/app/api/src/lib/service";
import { Service as ProfileSources } from "../../../social-module/profile/knowledge/sources";
import { Service, refersToTrainingImage } from "./index";

jest.mock("@sps/knowledge/backend/app/api/src/lib/service", () => ({
  Service: jest.fn(),
}));

const scope = {
  storeId: "store",
  subjectId: "employee",
  profileId: "employee-profile",
  actorProfileId: "trainer-profile",
  chatId: "private-chat",
  threadId: randomUUID(),
};

function setup() {
  let withinTransaction = false;
  const profileLinks: Array<{ knowledgeModuleSourceId: string }> = [];
  const originLinks: Array<{ knowledgeModuleSourceId: string }> = [];
  const messages: Array<{
    id: string;
    description: string;
    sourceSystemId: string;
  }> = [];
  const social = {
    message: {
      find: jest.fn(async ({ params }) =>
        messages.filter(({ sourceSystemId }) =>
          params.filters.and[0].method === "inArray"
            ? params.filters.and[0].value.includes(sourceSystemId)
            : sourceSystemId === params.filters.and[0].value,
        ),
      ),
      createWorkMessage: jest.fn(async (data) => {
        const message = {
          id: `message-${messages.length + 1}`,
          variant: "customer-work",
          ...data,
        };
        messages.push(message);
        return message;
      }),
    },
    profilesToMessages: {
      create: jest.fn(),
      find: jest.fn(async () => [{ id: "author" }]),
    },
    chatsToMessages: { create: jest.fn() },
    threadsToMessages: {
      append: jest.fn(),
      find: jest.fn(async () => [{ id: "placement" }]),
    },
    profilesToKnowledgeModuleSources: {
      create: jest.fn(async ({ data }) => {
        profileLinks.push(data);
      }),
      findWithScopes: jest.fn(async () => profileLinks),
    },
    messagesToKnowledgeModuleSources: {
      create: jest.fn(async ({ data }) => {
        originLinks.push(data);
      }),
      find: jest.fn(async () => originLinks),
    },
    chatsToCrmModuleTasks: {
      forThread: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  social.chatsToCrmModuleTasks.forThread.mockResolvedValue(undefined);
  const stored = {
    id: "source",
    content: "",
    title: "",
    variant: "default",
    contentHash: "current",
    indexedContentHash: null as string | null,
  };
  const source = {
    attachPrivateImage: jest.fn(),
    upsertSourceBySlug: jest.fn(async (input) => {
      expect(withinTransaction).toBe(true);
      if (!stored.content) {
        Object.assign(stored, input);
      }
      return stored;
    }),
    findById: jest.fn(async () => stored),
    lock: jest.fn(async () => [stored]),
    findSourcesByIds: jest.fn().mockResolvedValue([]),
  };
  const indexAuthorizedSource = jest.fn(async () => {
    expect(withinTransaction).toBe(true);
    expect(profileLinks).toHaveLength(1);
    stored.indexedContentHash = stored.contentHash;
  });
  const searchAuthorizedSources = jest.fn().mockResolvedValue([]);
  jest
    .mocked(KnowledgeService)
    .mockImplementation(
      () => ({ indexAuthorizedSource, searchAuthorizedSources }) as never,
    );
  const task = {
    id: "task",
    storeId: scope.storeId,
    publicationId: "publication",
    funnelId: "marketplace-funnel",
    openingKey: `store-employee-training:${scope.threadId}:publication`,
    customerId: "owner",
    revision: 1,
  };
  const storeFunnels = { trainingFunnel: jest.fn() };
  const crm = {
    tasksToStages: { setPending: jest.fn() },
    task: {
      get: jest.fn(async () => task),
      openEmployeeTraining: jest.fn(async () => task),
      withTask: jest.fn(async (_scope, callback) => callback(task)),
      assign: jest.fn(async () => ({
        ...task,
        assigneeId: scope.subjectId,
        assigneeKind: "ai",
        revision: 2,
      })),
      activity: jest.fn(async () => ({ event: { id: "event" } })),
    },
  };
  const writeOpaque = jest.fn(async ({ name, bytes }) => {
    expect(withinTransaction).toBe(true);
    return {
      id: randomUUID(),
      name,
      digest: createHash("sha256").update(bytes).digest("hex"),
      size: bytes.length,
    };
  });
  const grantNewPersonalFile = jest.fn(
    async (_subjectId: string, _fileId: string) => {
      expect(withinTransaction).toBe(true);
    },
  );
  const subject = {
    repository: {
      withSubjectLock: jest.fn(async (_scope, callback) => {
        withinTransaction = true;
        const snapshot = { ...stored };
        const counts = [
          messages.length,
          profileLinks.length,
          originLinks.length,
        ];
        try {
          return await callback();
        } catch (error) {
          Object.assign(stored, snapshot);
          messages.length = counts[0];
          profileLinks.length = counts[1];
          originLinks.length = counts[2];
          throw error;
        } finally {
          withinTransaction = false;
        }
      }),
    },
    customerWork: { priorEmployeeImage: jest.fn() },
    storeEmployees: { scopeForChat: jest.fn(async () => scope) },
    modules: {
      social,
      knowledge: { source },
      ecommerce: { storesToCrmModuleFunnels: storeFunnels },
      crm,
      fileStorage: {
        file: { privateContent: { writeOpaque } },
      },
    },
    protectedFile: { grantNewPersonalFile },
    module: {
      subjectsToEcommerceModuleStores: {
        find: jest.fn(async () => [{ variant: "owner" }]),
      },
    },
    providerConnections: {
      resolve: jest.fn(async () => ({ identityId: "employee-identity" })),
      sendRequest: jest.fn(
        (
          _store: string,
          _employee: string,
          _binding: unknown,
          start: (secret: string) => Promise<Response>,
        ) => start("synthetic-employee-embedding"),
      ),
      resolveWork: jest.fn(async () => ({ ownerId: "owner" })),
    },
  };
  const service = new Service(subject as never);
  const request = {
    actorId: "owner",
    actorProfileId: scope.actorProfileId,
    chat: { id: scope.chatId, variant: "store-employee" } as never,
    threadId: scope.threadId,
    sourceSystemId: "request-key",
    attachments: [],
  };
  return {
    subject,
    service,
    social,
    source,
    crm,
    storeFunnels,
    request,
    messages,
    indexAuthorizedSource,
    searchAuthorizedSources,
    writeOpaque,
    grantNewPersonalFile,
  };
}

describe("Store employee training", () => {
  it("saves file-only messages in order and rejects changed files on retry", async () => {
    const {
      service,
      request,
      writeOpaque,
      grantNewPersonalFile,
      source,
      social,
      crm,
      messages,
    } = setup();
    const input = {
      ...request,
      text: "",
      attachments: [
        new File(["first"], "notes.txt"),
        new File(["second"], "outline.md"),
      ],
    };
    const message = await service.send(input);
    await expect(service.send(input)).resolves.toEqual(message);
    await expect(
      service.send({
        ...input,
        attachments: [...input.attachments].reverse(),
      }),
    ).rejects.toThrow("request key belongs to another message");
    await expect(
      service.send({
        ...input,
        attachments: [new File(["other"], "notes.txt"), input.attachments[1]],
      }),
    ).rejects.toThrow("request key belongs to another message");
    expect(writeOpaque.mock.calls).toHaveLength(2);
    expect(writeOpaque.mock.calls).toEqual(
      expect.arrayContaining([
        [
          expect.objectContaining({
            name: "notes.txt",
            bytes: new TextEncoder().encode("first"),
          }),
        ],
        [
          expect.objectContaining({
            name: "outline.md",
            bytes: new TextEncoder().encode("second"),
          }),
        ],
      ]),
    );
    const uploaded = await Promise.all(
      writeOpaque.mock.results.map(({ value }) => value),
    );
    expect(messages).toEqual([message]);
    expect(message).toMatchObject({
      description: "",
      metadata: {
        customerWorkAttachments: [
          {
            ...uploaded.find(({ name }) => name === "notes.txt"),
            name: "notes.txt",
            size: 5,
          },
          {
            ...uploaded.find(({ name }) => name === "outline.md"),
            name: "outline.md",
            size: 6,
          },
        ],
      },
    });
    expect(grantNewPersonalFile.mock.calls).toEqual(
      uploaded.map(({ id }) => [input.actorId, id]),
    );
    expect(social.profilesToMessages.create.mock.calls).toEqual([
      [{ data: { messageId: message.id, profileId: scope.actorProfileId } }],
    ]);
    expect(social.chatsToMessages.create.mock.calls).toEqual([
      [{ data: { messageId: message.id, chatId: scope.chatId } }],
    ]);
    expect(social.threadsToMessages.append.mock.calls).toEqual([
      [
        {
          data: expect.objectContaining({
            messageId: message.id,
            threadId: scope.threadId,
          }),
        },
      ],
    ]);
    expect(source.upsertSourceBySlug).not.toHaveBeenCalled();
    expect(crm.task.openEmployeeTraining).not.toHaveBeenCalled();
  });

  it("saves an explicit command once and links its source to the employee and origin message", async () => {
    const {
      service,
      social,
      source,
      crm,
      request,
      messages,
      indexAuthorizedSource,
    } = setup();
    const input = {
      ...request,
      text: "Запомни, что доставка занимает три дня.",
    };
    const message = await service.send(input);
    await expect(service.send(input)).resolves.toEqual(message);
    await expect(
      service.send({ ...input, text: "Запомни другой срок." }),
    ).rejects.toThrow("request key belongs to another message");
    expect(source.upsertSourceBySlug).toHaveBeenCalledTimes(1);
    const saved = await source.findById();
    expect(saved).toMatchObject({
      content: "доставка занимает три дня.",
      variant: "default",
      indexedContentHash: saved.contentHash,
    });
    expect(
      await social.profilesToKnowledgeModuleSources.findWithScopes(),
    ).toEqual([
      {
        profileId: scope.profileId,
        knowledgeModuleSourceId: saved.id,
        variant: "default",
      },
    ]);
    expect(await social.messagesToKnowledgeModuleSources.find()).toEqual([
      {
        messageId: message.id,
        knowledgeModuleSourceId: saved.id,
        kind: "origin",
      },
    ]);
    expect(messages.map(({ description }) => description)).toEqual([
      input.text,
      "Заметка сохранена и доступна для поиска.",
    ]);
    expect(crm.task.openEmployeeTraining).not.toHaveBeenCalled();
    expect(indexAuthorizedSource.mock.calls).toEqual([
      [{ sourceId: saved.id }],
    ]);
  });

  it("rejects sends from a different profile before writing a message or knowledge", async () => {
    const { service, request, source, messages, social } = setup();
    const originalSource = { ...(await source.findById()) };
    await expect(
      service.send({
        ...request,
        actorProfileId: "customer",
        text: "Запомни чужой текст.",
      }),
    ).rejects.toThrow("Employee training profile is unavailable");
    expect(messages).toHaveLength(0);
    expect(await source.findById()).toEqual(originalSource);
    expect(
      await social.profilesToKnowledgeModuleSources.findWithScopes(),
    ).toEqual([]);
    expect(await social.messagesToKnowledgeModuleSources.find()).toEqual([]);
  });

  it("links the reviewed image from this thread once and preserves the approved note", async () => {
    const {
      service,
      subject,
      request,
      source,
      social,
      messages,
      indexAuthorizedSource,
    } = setup();
    const image = { id: randomUUID(), digest: "verified-image" };
    subject.customerWork.priorEmployeeImage.mockImplementation(
      async (requestedScope, reference) =>
        expect.objectContaining(scope).asymmetricMatch(requestedScope) &&
        reference === "присланное изображение"
          ? image
          : undefined,
    );
    const input = {
      ...request,
      text: `Запомни с изображением: Свет

## Композиция
Светлый фон.`,
    };
    const message = await service.send(input);
    await expect(service.send(input)).resolves.toEqual(message);
    const saved = await source.findById();
    expect(saved).toMatchObject({
      title: "Свет",
      content: "Свет\n\n## Композиция\nСветлый фон.",
      indexedContentHash: saved.contentHash,
    });
    expect(await social.messagesToKnowledgeModuleSources.find()).toEqual([
      {
        messageId: message.id,
        knowledgeModuleSourceId: saved.id,
        kind: "origin",
      },
    ]);
    expect(
      await social.profilesToKnowledgeModuleSources.findWithScopes(),
    ).toEqual([
      {
        profileId: scope.profileId,
        knowledgeModuleSourceId: saved.id,
        variant: "default",
      },
    ]);
    expect(messages.map(({ description }) => description)).toEqual([
      input.text,
      "Заметка сохранена и доступна для поиска.",
    ]);
    expect(source.attachPrivateImage.mock.calls).toEqual([[saved.id, image]]);
    expect(indexAuthorizedSource.mock.calls).toEqual([
      [{ sourceId: saved.id }],
    ]);
  });

  it("uses the employee's pinned credential for note embeddings and rejects an unconfigured employee before indexing", async () => {
    const {
      service,
      subject,
      request,
      source,
      social,
      indexAuthorizedSource,
      messages,
    } = setup();
    jest.mocked(KnowledgeService).mockImplementation(
      ({ embeddingClient } = {}) =>
        ({
          indexAuthorizedSource: async () => {
            const saved = await source.findById();
            await embeddingClient!.embed(saved.content);
            await indexAuthorizedSource();
          },
        }) as never,
    );
    subject.providerConnections.sendRequest.mockImplementation(
      (storeId, subjectId, binding, start) =>
        start(
          storeId === scope.storeId &&
            subjectId === scope.subjectId &&
            (binding as { identityId: string }).identityId ===
              "employee-identity"
            ? "synthetic-employee-embedding"
            : "synthetic-wrong-key",
        ),
    );
    const env = jest.replaceProperty(process, "env", {
      ...process.env,
      KNOWLEDGE_EMBEDDING_PROVIDER: "openai",
      OPEN_AI_API_KEY: "synthetic-wrong-key",
    });
    const network = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_url, init) => {
        expect(new Headers(init?.headers).get("authorization")).toBe(
          "Bearer synthetic-employee-embedding",
        );
        const body = JSON.parse(String(init?.body));
        return Response.json({
          model: body.model,
          data: [{ index: 0, embedding: Array(body.dimensions).fill(0) }],
        });
      });
    try {
      subject.providerConnections.resolve.mockRejectedValueOnce(
        new Error("Agent credential unavailable"),
      );
      await expect(
        service.send({ ...request, text: "Запомни: синяя обложка." }),
      ).rejects.toThrow("credential unavailable");
      expect(messages).toHaveLength(0);
      expect(await source.findById()).toMatchObject({
        content: "",
        indexedContentHash: null,
      });
      expect(
        await social.profilesToKnowledgeModuleSources.findWithScopes(),
      ).toEqual([]);
      expect(network).not.toHaveBeenCalled();
      await service.send({ ...request, text: "Запомни: синяя обложка." });
      expect(network).toHaveBeenCalledTimes(1);
      const saved = await source.findById();
      expect(saved).toMatchObject({
        content: "синяя обложка.",
        indexedContentHash: saved.contentHash,
      });
      expect(messages.at(-1)?.description).toBe(
        "Заметка сохранена и доступна для поиска.",
      );
    } finally {
      network.mockRestore();
      env.restore();
    }
  });

  it("keeps named sidebar creates idempotent through the same save and index path", async () => {
    const { subject, social, source, indexAuthorizedSource } = setup();
    const service = new ProfileSources(subject as never);
    const input = {
      slug: "operation",
      profileId: scope.profileId,
      storeId: scope.storeId,
      title: "Title",
      content: "Fact",
    };
    indexAuthorizedSource.mockRejectedValueOnce(new Error("Provider failed"));
    await expect(service.create("owner", input)).rejects.toThrow(
      "Provider failed",
    );
    expect(await source.findById()).toMatchObject({
      title: "",
      content: "",
      indexedContentHash: null,
    });
    expect(
      await social.profilesToKnowledgeModuleSources.findWithScopes(),
    ).toEqual([]);
    const saved = {
      id: "source",
      slug: input.slug,
      title: input.title,
      content: input.content,
      indexedContentHash: "current",
    };
    await expect(service.create("owner", input)).resolves.toMatchObject({
      source: saved,
    });
    await expect(service.create("owner", input)).resolves.toMatchObject({
      source: saved,
    });
    await expect(
      service.create("owner", { ...input, content: "Different" }),
    ).rejects.toThrow("another Knowledge Source");
    expect(await source.findById()).toMatchObject(saved);
    expect(
      await social.profilesToKnowledgeModuleSources.findWithScopes(),
    ).toEqual([
      {
        variant: "default",
        profileId: scope.profileId,
        knowledgeModuleSourceId: "source",
      },
    ]);
    expect(await social.messagesToKnowledgeModuleSources.find()).toEqual([]);
  });

  it("repairs a previously saved pending chat note and confirms its existing origin only once", async () => {
    const {
      service,
      request,
      source,
      social,
      messages,
      indexAuthorizedSource,
    } = setup();
    const input = { ...request, text: "Remember our delivery terms." };
    const original = await service.send(input);
    const previous = messages.at(-1)!;
    previous.sourceSystemId = previous.sourceSystemId.replace(
      /:indexed$/,
      ":pending",
    );
    previous.description = "The note was saved. It is not searchable yet.";
    const stored = await source.findById();
    stored.indexedContentHash = null;
    const pendingSource = { ...stored };
    expect(pendingSource).toMatchObject({
      id: "source",
      content: "our delivery terms.",
    });
    indexAuthorizedSource.mockRejectedValueOnce(new Error("Provider failed"));
    await expect(service.send(input)).rejects.toThrow("Provider failed");
    expect(messages).toHaveLength(2);
    expect(await source.findById()).toEqual(pendingSource);
    await expect(service.send(input)).resolves.toEqual(original);
    await expect(service.send(input)).resolves.toEqual(original);
    expect(messages.map(({ description }) => description)).toEqual([
      input.text,
      "The note was saved. It is not searchable yet.",
      "The note was saved and is searchable.",
    ]);
    expect(await source.findById()).toEqual({
      ...pendingSource,
      indexedContentHash: pendingSource.contentHash,
    });
    expect(
      await social.profilesToKnowledgeModuleSources.findWithScopes(),
    ).toEqual([
      {
        variant: "default",
        profileId: scope.profileId,
        knowledgeModuleSourceId: pendingSource.id,
      },
    ]);
    expect(await social.messagesToKnowledgeModuleSources.find()).toEqual([
      {
        messageId: original.id,
        knowledgeModuleSourceId: pendingSource.id,
        kind: "origin",
      },
    ]);
  });

  it("queries only authorized employee and manager sources and accepts current chunk versions", async () => {
    const { service, social, source, searchAuthorizedSources } = setup();
    const link = (
      knowledgeModuleSourceId: string,
      profileId: string,
      fields: object = {},
    ) => ({
      knowledgeModuleSourceId,
      profileId,
      storeId: scope.storeId,
      variant: "default",
      ...fields,
    });
    social.profilesToKnowledgeModuleSources.findWithScopes.mockResolvedValue([
      link("employee", scope.profileId),
      link("manager", scope.actorProfileId, { storeId: null }),
      link("manager-note", scope.actorProfileId, {
        variant: "customer-memory",
      }),
      link("profile-note", scope.actorProfileId, {
        storeId: null,
        variant: "customer-memory",
      }),
      link("employee-private", scope.profileId, {
        storeId: null,
        variant: "customer-memory",
      }),
      link("wrong-store", scope.actorProfileId, { storeId: "another" }),
      link("wrong-project", scope.actorProfileId, { projectId: "project" }),
      link("wrong-offer", scope.profileId, { offerId: "offer" }),
      link("wrong-profile", "other-profile"),
    ]);
    const sources = [
      {
        id: "employee",
        contentHash: "v1",
        variant: "default",
        content: "Unused raw content",
      },
      { id: "manager", contentHash: "v2", variant: "default" },
      { id: "manager-note", contentHash: "v3", variant: "customer-memory" },
      { id: "profile-note", contentHash: "v4", variant: "customer-memory" },
      { id: "employee-private", contentHash: "v1", variant: "customer-memory" },
      { id: "wrong-store", contentHash: "v1", variant: "default" },
      { id: "wrong-project", contentHash: "v1", variant: "default" },
      { id: "wrong-offer", contentHash: "v1", variant: "default" },
      { id: "wrong-profile", contentHash: "v1", variant: "default" },
    ];
    source.findSourcesByIds.mockImplementation(async (ids: string[]) =>
      sources.filter(({ id }) => ids.includes(id)),
    );
    const knowledge = await service.knowledgeScope(scope);
    expect(knowledge).toEqual({
      storeId: scope.storeId,
      subjectId: scope.subjectId,
      knowledgeSourceIds: [
        "employee",
        "manager",
        "manager-note",
        "profile-note",
      ],
      knowledgeCandidateVersions: [
        { id: "employee", version: "v1" },
        { id: "manager", version: "v2" },
        { id: "manager-note", version: "v3" },
        { id: "profile-note", version: "v4" },
      ],
      personalKnowledgeSourceIds: ["manager", "manager-note", "profile-note"],
    });
    expect(searchAuthorizedSources).not.toHaveBeenCalled();
    searchAuthorizedSources.mockResolvedValue([
      {
        sourceId: "employee",
        sourceVersion: "v1",
        sourceTitle: "Policy",
        text: "Relevant passage",
      },
      { sourceId: "manager", sourceVersion: "stale", text: "Stale passage" },
      { sourceId: "manager-note", text: "Version missing" },
      {
        sourceId: "profile-note",
        sourceVersion: "v4",
        sourceTitle: "Design",
        text: "Use cobalt blue.",
      },
      { sourceId: "wrong-profile", sourceVersion: "v1", text: "Outside scope" },
    ]);
    await expect(
      service.references(knowledge, "How long is delivery?"),
    ).resolves.toEqual([
      { id: "employee", version: "v1", text: "### Policy\n\nRelevant passage" },
      {
        id: "profile-note",
        version: "v4",
        text: "### Design\n\nUse cobalt blue.",
      },
    ]);
    expect(searchAuthorizedSources).toHaveBeenCalledTimes(1);
    expect(searchAuthorizedSources).toHaveBeenCalledWith({
      sourceIds: ["employee", "manager", "manager-note", "profile-note"],
      personalSourceIds: ["manager", "manager-note", "profile-note"],
      query: "How long is delivery?",
      topK: 4,
      finalTopK: 4,
    });
  });

  it("explains unavailable AI replies when the store has no training funnel", async () => {
    const {
      service,
      source,
      storeFunnels,
      request,
      messages,
      searchAuthorizedSources,
    } = setup();
    storeFunnels.trainingFunnel.mockResolvedValue(undefined);
    const text = "What do you know about delivery?";
    const message = await service.send({ ...request, text });
    expect(message).toEqual(messages[0]);
    expect(messages.map(({ description }) => description)).toEqual([
      text,
      "Set up a text provider and a store funnel to chat with the AI employee.",
    ]);
    expect(source.findSourcesByIds).not.toHaveBeenCalled();
    expect(searchAuthorizedSources).not.toHaveBeenCalled();
  });

  it("queues an ordinary question in the private conversation with the current marketplace budget", async () => {
    const {
      service,
      subject,
      social,
      source,
      crm,
      storeFunnels,
      request,
      messages,
    } = setup();
    const taskLinks: unknown[] = [];
    social.chatsToCrmModuleTasks.create.mockImplementation(async ({ data }) => {
      taskLinks.push(data);
    });
    storeFunnels.trainingFunnel.mockResolvedValue({
      id: "marketplace-funnel",
      revision: 7,
      kind: "individual-service",
    });
    const selection = {
      modelId: "gpt-5.4-mini-2026-03-17",
      reasoning: "high",
    } as const;
    const text = "Что ты знаешь о доставке?";
    const message = await service.send({
      ...request,
      text,
      selection,
    });
    expect(messages).toEqual([message]);
    expect(message).toMatchObject({
      description: text,
      metadata: { provider: selection },
    });
    expect(source.upsertSourceBySlug).not.toHaveBeenCalled();
    expect(subject.providerConnections.resolveWork).toHaveBeenCalledWith(
      scope.storeId,
      scope.subjectId,
      "text",
      { payer: "store-owner", preferredOwnerId: "owner" },
      selection,
    );
    expect(crm.task.openEmployeeTraining).toHaveBeenCalledWith({
      storeId: scope.storeId,
      funnelId: "marketplace-funnel",
      expectedFunnelRevision: 7,
      customerId: "owner",
      actorId: "owner",
      operationKey: `store-employee-training:${scope.threadId}:marketplace-funnel`,
    });
    expect(taskLinks).toEqual([
      { chatId: scope.chatId, crmModuleTaskId: "task" },
    ]);
    expect(crm.task.activity).not.toHaveBeenCalled();
    expect(crm.tasksToStages.setPending).not.toHaveBeenCalled();
  });

  it("reuses the private training task when its funnel budget changes", async () => {
    const { service, social, crm, storeFunnels, request, messages } = setup();
    const task = await crm.task.get();
    const savedTasks = [task];
    crm.task.openEmployeeTraining.mockImplementation(async () => {
      const replacement = { ...task, id: randomUUID() };
      savedTasks.push(replacement);
      return replacement;
    });
    const link = { id: "link", crmModuleTaskId: task.id };
    social.chatsToCrmModuleTasks.forThread.mockResolvedValue(link);
    social.chatsToCrmModuleTasks.update.mockImplementation(async ({ data }) => {
      Object.assign(link, data);
    });
    const activities: Array<{ id: string }> = [];
    crm.task.activity.mockImplementation(async () => {
      const event = { id: "event" };
      activities.push(event);
      return { event };
    });
    storeFunnels.trainingFunnel.mockResolvedValue({
      id: "marketplace-funnel",
      revision: 8,
      kind: "individual-service",
    });

    const text = "What do you know about delivery?";
    const message = await service.send({ ...request, text });

    expect(savedTasks).toEqual([task]);
    expect(link.crmModuleTaskId).toBe(task.id);
    expect(messages).toEqual([message]);
    expect(message).toMatchObject({ description: text });
    expect(activities).toEqual([]);
  });

  it("rejects a task linked from a sibling employee thread", async () => {
    const { service, social, crm, storeFunnels, request, messages } = setup();
    storeFunnels.trainingFunnel.mockResolvedValue({
      id: "marketplace-funnel",
      revision: 8,
    });
    social.chatsToCrmModuleTasks.forThread.mockResolvedValue({
      id: "link",
      crmModuleTaskId: "task",
    });
    const task = await crm.task.get();
    crm.task.get.mockResolvedValue({
      ...task,
      openingKey: `store-employee-training:${randomUUID()}:${task.funnelId}`,
    });
    const activities: Array<{ id: string }> = [];
    crm.task.activity.mockImplementation(async () => {
      const event = { id: "event" };
      activities.push(event);
      return { event };
    });
    await expect(
      service.send({ ...request, text: "Что сейчас обсуждаем?" }),
    ).rejects.toThrow("another conversation");
    expect(messages).toEqual([]);
    expect(activities).toEqual([]);
  });
});

it.each([
  ["Что изображено на обложке?", false, true],
  ["Как тебе?", true, true],
  ["Что изображено?", true, true],
  ["Что там?", false, false],
  ["Describe the cover I uploaded", false, true],
  ["Сколько стоит разработка обложки?", false, false],
  ["Сколько дней занимает доставка?", true, false],
])(
  "selects earlier pictures for visual questions: %s",
  (question, followsUpload, expected) => {
    expect(
      refersToTrainingImage(String(question), followsUpload === true),
    ).toBe(expected);
  },
);
