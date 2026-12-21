import type { ITaskWorkflow as Task } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { storefrontConsultationPrefix } from "@sps/rbac/models/subject/sdk/model";
import {
  customerWorkInputText,
  isMemoryOnlyMessage,
  isPersonalMemoryCommand,
  Service,
} from "./knowledge";
import { SkillSelectionUnavailable } from "./skill-selection";

const mockSearch = jest.fn();
const mockIndex = jest.fn();
jest.mock("@sps/knowledge/backend/app/api/src/lib/service", () => ({
  KnowledgeService: jest.fn(() => ({
    searchAuthorizedSources: mockSearch,
    indexAuthorizedSource: mockIndex,
  })),
}));

interface ISourceLink {
  profileId: string;
  knowledgeModuleSourceId: string;
  variant: string;
  storeId: string | null;
  projectId: string | null;
  offerId?: string;
}

function fixture() {
  const publicSource = {
    id: "specification",
    variant: "default",
    title: "Phone",
    content: "The current battery is 4,000 mAh.",
    contentHash: "version-a",
    updatedAt: new Date(),
    slug: "product-reference",
  };
  const privateSource = (id: string, content: string) => ({
    id,
    variant: "customer-memory",
    title: "Personal note",
    content,
    contentHash: id,
    updatedAt: new Date(),
    slug: id,
  });
  const docs = [
    publicSource,
    privateSource("same-brand", "Use formal address for North."),
    privateSource("other-brand", "Use informal address for South."),
    privateSource("other-store", "Another shop’s private information."),
    privateSource("other-customer", "Another buyer’s private information."),
  ];
  const sourceLinks: ISourceLink[] = [
    {
      profileId: "assigned-profile",
      knowledgeModuleSourceId: publicSource.id,
      variant: "product-specification",
      storeId: "store-1",
      projectId: null,
      offerId: "offer-1",
    },
    {
      profileId: "expert",
      knowledgeModuleSourceId: "other-customer",
      variant: "default",
      storeId: null,
      projectId: null,
    },
    {
      profileId: "buyer-profile",
      knowledgeModuleSourceId: "same-brand",
      variant: "customer-memory",
      storeId: "store-1",
      projectId: null,
    },
    {
      profileId: "buyer-profile",
      knowledgeModuleSourceId: "other-brand",
      variant: "customer-memory",
      storeId: "store-1",
      projectId: "south",
    },
    {
      profileId: "buyer-profile",
      knowledgeModuleSourceId: "other-store",
      variant: "customer-memory",
      storeId: "store-2",
      projectId: "north",
    },
    {
      profileId: "other-profile",
      knowledgeModuleSourceId: "other-customer",
      variant: "customer-memory",
      storeId: "store-1",
      projectId: "north",
    },
  ];
  const resolveStoreExpert = jest
    .fn<Promise<{ conflict: boolean; profileId?: string }>, [unknown]>()
    .mockResolvedValue({ conflict: false, profileId: "expert" });
  const find =
    <Row extends object>(rows: Row[]) =>
    async ({
      params,
    }: {
      params: { filters: { and: { column: string; value: string }[] } };
    }) =>
      rows.filter((row) =>
        params.filters.and.every(
          ({ column, value }) => row[column as keyof Row] === value,
        ),
      );
  const source = {
    findSourcesByIds: jest.fn(async (ids: string[]) =>
      docs.filter(({ id }) => ids.includes(id)),
    ),
    updateSource: jest.fn(),
    upsertSourceBySlug: jest.fn(),
    lock: jest.fn(),
  };
  const search = async ({ sourceIds }: { sourceIds: string[] }) =>
    sourceIds.flatMap((id) => {
      const doc = docs.find(({ id: docId }) => docId === id);
      return doc
        ? [{ sourceId: id, sourceVersion: doc.contentHash, text: doc.content }]
        : [];
    });
  mockSearch.mockReset().mockImplementation(search);
  mockIndex.mockReset().mockResolvedValue(undefined);
  const linkSource = jest.fn(async ({ data }: { data: ISourceLink }) => {
    sourceLinks.push(data);
  });
  const authenticate = jest.fn().mockResolvedValue({ authenticated: true });
  const skills = [
    {
      id: "selected",
      slug: "studio-styling",
      profileId: "assigned-profile",
      title: "Studio styling",
      description: "Use an embossed linen texture.",
    },
    {
      id: "unused",
      slug: "other-styling",
      profileId: "assigned-profile",
      title: "Other styling",
      description: "Use a concrete texture.",
    },
    {
      id: "foreign",
      profileId: "expert",
      title: "Expert styling",
      description: "Use a ceramic texture.",
    },
  ];
  const linkedSkills = jest.fn(async (profileId: string, ids?: string[]) =>
    skills.filter(
      (skill) =>
        skill.profileId === profileId && (!ids || ids.includes(skill.id)),
    ),
  );
  const skillSources: { skillId: string; knowledgeModuleSourceId: string }[] =
    [];
  const skillSourceFind = jest.fn(
    async ({
      params,
    }: {
      params: { filters: { and: [{ value: string }, { value: string[] }] } };
    }) =>
      skillSources.filter(({ knowledgeModuleSourceId }) =>
        params.filters.and[1].value.includes(knowledgeModuleSourceId),
      ),
  );
  const trainingOrigins = jest.fn();
  const expertDescription =
    "Offer-specific guidance. ".repeat(600) + "END OF EXPERT ROLE";
  const subject = {
    authenticationMe: authenticate,
    modules: {
      social: {
        profilesToEcommerceModuleProducts: { resolveStoreExpert },
        profile: {
          findById: async () => ({
            id: "expert",
            variant: "artificial-intelligence",
            description: { en: expertDescription },
          }),
        },
        profilesToKnowledgeModuleSources: {
          findWithScopes: find(sourceLinks),
          create: linkSource,
        },
        profilesToSkills: { linkedSkills },
        messagesToKnowledgeModuleSources: { find: trainingOrigins },
        skillsToKnowledgeModuleSources: { find: skillSourceFind },
      },
      knowledge: { source },
      ecommerce: {
        product: {
          findById: async () => ({
            id: "phone",
            title: { en: "Phone Model 4" },
          }),
        },
        storesToProducts: {
          findById: async () => ({
            id: "offer-1",
            productId: "phone",
            storeId: "store-1",
          }),
        },
        categoriesToProducts: { find: async () => [] },
      },
    },
  };
  const task = {
    customerId: "buyer",
    storeId: "store-1",
    offerId: "offer-1",
    productId: "phone",
  } as Task;
  const scope = {
    customerId: "buyer",
    profileId: "buyer-profile",
    storeId: "store-1",
  };
  const service = new Service(
    subject as unknown as ConstructorParameters<typeof Service>[0],
  );
  return {
    service,
    task,
    scope,
    source,
    publicSource,
    docs,
    sourceLinks,
    linkedSkills,
    skillSources,
    resolveStoreExpert,
    expertDescription,
    trainingOrigins,
    authenticate,
    linkSource,
  };
}

afterEach(() => jest.restoreAllMocks());

it("reads employee training knowledge for its store and reflects edits or deletion", async () => {
  const { service, task, sourceLinks, docs } = fixture();
  const taught = {
    id: "employee-source",
    slug: "employee-source",
    variant: "default",
    title: "Delivery",
    content: "Delivery takes three days.",
    contentHash: "first-version",
    updatedAt: new Date(),
  };
  docs.push(taught);
  sourceLinks.push({
    knowledgeModuleSourceId: taught.id,
    profileId: "employee-profile",
    variant: "default",
    storeId: task.storeId,
    projectId: null,
  });
  const scope = { agentProfileId: "employee-profile" };
  const question = "How long does delivery take?";
  const initial = await service.context(task, scope, question);
  expect(initial.content).not.toContain("Delivery takes three days.");
  expect(initial).toMatchObject({
    knowledgeSourceIds: [taught.id],
    knowledgeCandidateVersions: [{ id: taught.id, version: "first-version" }],
  });
  const elsewhere = await service.context(
    { ...task, storeId: "another" },
    scope,
    question,
  );
  expect(elsewhere.content).not.toContain("Delivery takes three days.");
  expect(elsewhere).toMatchObject({
    knowledgeSourceIds: [],
    knowledgeCandidateVersions: [],
  });
  taught.content = "Delivery takes four days.";
  taught.contentHash = "second-version";
  const edited = await service.context(task, scope, question);
  expect(edited.content).not.toContain("Delivery takes three days.");
  expect(edited.content).not.toContain("Delivery takes four days.");
  expect(edited).toMatchObject({
    knowledgeSourceIds: [taught.id],
    knowledgeCandidateVersions: [{ id: taught.id, version: "second-version" }],
  });
  docs.splice(docs.indexOf(taught), 1);
  const removed = await service.context(task, scope, question);
  expect(removed).toMatchObject({
    knowledgeSourceIds: [],
    knowledgeCandidateVersions: [],
  });
});

it("uses only the skills selected for the current assignment and keeps attached source text out of image guidance", async () => {
  const { service, task, sourceLinks, docs, skillSources } = fixture();
  const assignment = {
    ...task,
    assigneeKind: "ai" as const,
    assigneeId: "assigned-agent",
    stageId: "cover",
  };
  const profile = { agentProfileId: "assigned-profile" };
  const stage = {
    id: assignment.stageId,
    name: "Cover",
    skillIds: ["unused"],
  };
  for (const [id, skillId, profileId] of [
    ["selected-source", "selected", "assigned-profile"],
    ["unused-source", "unused", "assigned-profile"],
    ["foreign-source", "selected", "expert"],
    ["sender-document", "foreign", "sender-profile"],
  ]) {
    docs.push({
      id,
      slug: id,
      variant: "default",
      title: id,
      content: `${id} belongs to its own scope`,
      contentHash: id,
      updatedAt: new Date(),
    });
    sourceLinks.push({
      profileId,
      knowledgeModuleSourceId: id,
      variant: "default",
      storeId: task.storeId,
      projectId: null,
    });
    skillSources.push({ skillId, knowledgeModuleSourceId: id });
  }
  const profiles = { ...profile, senderProfileId: "sender-profile" };
  const selection = {
    ...profiles,
    assigneeId: assignment.assigneeId,
    stage,
    selectedSkillIds: ["selected"],
  };
  const scoped = await service.context(assignment, selection, "cover styling");
  expect(scoped.skillGuidance).toBe(
    "Studio styling\nUse an embossed linen texture.",
  );
  for (const prefix of ["@", "/"]) {
    const requested = await service.context(
      assignment,
      selection,
      `${prefix}studio-styling ${prefix}other-styling please`,
    );
    expect(requested.skillGuidance).toContain(
      "Requested skill: Studio styling",
    );
    expect(requested.skillGuidance).not.toContain("Other styling");
  }
  expect([...scoped.knowledgeSourceIds].sort()).toEqual([
    "selected-source",
    "sender-document",
    "specification",
  ]);
  expect(scoped.knowledgeCandidateVersions).toEqual(
    expect.arrayContaining([
      { id: "selected-source", version: "selected-source" },
      { id: "sender-document", version: "sender-document" },
    ]),
  );

  const image = await service.context(
    assignment,
    { ...selection, stage: { ...stage, output: "image" } },
    "cover styling",
  );
  expect(image.skillGuidance).toBe(scoped.skillGuidance);
  expect([...image.knowledgeSourceIds].sort()).toEqual([
    "selected-source",
    "sender-document",
    "specification",
  ]);

  const unconfigured = await service.context(
    assignment,
    { ...profiles, stage },
    "cover styling",
  );
  expect(unconfigured.skillGuidance).toBeUndefined();
  expect([...unconfigured.knowledgeSourceIds].sort()).toEqual([
    "sender-document",
    "specification",
  ]);

  const skillSelectionScope = {
    stageId: stage.id,
    publicationId: "publication",
    assigneeId: assignment.assigneeId,
    assignmentRevision: 1,
  };
  const forbidden = service.context(
    assignment,
    { ...selection, selectedSkillIds: ["foreign"], skillSelectionScope },
    "cover styling",
  );
  await expect(forbidden).rejects.toBeInstanceOf(SkillSelectionUnavailable);
  await expect(forbidden).rejects.toMatchObject({ scope: skillSelectionScope });
  await expect(
    service.context(
      { ...assignment, assigneeId: "replacement-agent" },
      selection,
      "cover styling",
    ),
  ).rejects.toBeInstanceOf(SkillSelectionUnavailable);
});

it("uses the actual assignee’s authorized source and the buyer’s selected store and brand memory", async () => {
  const { service, task, scope, publicSource, docs, sourceLinks } =
    fixture();
  docs.push({
    ...publicSource,
    id: "expert-specification",
    slug: "expert-reference",
    content: "The expert recommends a different phone.",
    contentHash: "expert-version",
  });
  sourceLinks.push({
    profileId: "expert",
    knowledgeModuleSourceId: "expert-specification",
    variant: "default",
    storeId: task.storeId,
    projectId: null,
  });
  const original = await service.context(
    task,
    { agentProfileId: "assigned-profile", memory: scope },
    "How large is the battery?",
  );
  expect(original.knowledgeSourceIds).toEqual(["specification", "same-brand"]);
  expect(original.personalKnowledgeSourceIds).toEqual(["same-brand"]);
  expect(original.knowledgeCandidateVersions).toEqual([
    { id: "specification", version: "version-a" },
    { id: "same-brand", version: "same-brand" },
  ]);

  publicSource.content = "The current battery is 4,500 mAh.";
  publicSource.contentHash = "version-b";
  const updated = await service.context(
    task,
    { agentProfileId: "assigned-profile", memory: scope },
    "How large is the battery?",
  );
  expect(updated.knowledgeCandidateVersions).toEqual([
    { id: "specification", version: "version-b" },
    { id: "same-brand", version: "same-brand" },
  ]);

  const reassigned = await service.context(
    task,
    { agentProfileId: "expert", memory: scope },
    "How large is the battery?",
  );
  expect(reassigned.knowledgeCandidateVersions).toEqual([
    { id: "expert-specification", version: "expert-version" },
    { id: "same-brand", version: "same-brand" },
  ]);
});

it("limits storefront search to the assigned employee's store knowledge and selected skills", async () => {
  const { service, task, scope, sourceLinks, docs, skillSources } =
    fixture();
  const addReference = (
    id: string,
    profileId: string,
    variant = "default",
    storeId = task.storeId,
    offerId?: string,
  ) => {
    docs.push({
      id,
      variant,
      slug: id,
      title: id,
      content: `Reference text for ${id}`,
      contentHash: "current",
      updatedAt: new Date(),
    });
    sourceLinks.push({
      profileId,
      knowledgeModuleSourceId: id,
      variant: "default",
      storeId,
      offerId,
      projectId: null,
    });
  };
  addReference("blog", "assigned-profile");
  addReference("selected-skill-reference", "assigned-profile");
  addReference("unused-skill-reference", "assigned-profile");
  skillSources.push(
    { skillId: "selected", knowledgeModuleSourceId: "selected-skill-reference" },
    { skillId: "unused", knowledgeModuleSourceId: "unused-skill-reference" },
  );
  addReference(
    "internal-offer-brief",
    "assigned-profile",
    "default",
    task.storeId,
    task.offerId!,
  );
  addReference("another-store", "assigned-profile", "default", "store-2");
  addReference("hidden-reference", "assigned-profile", "hidden");
  addReference("buyer-private", "buyer-profile");
  addReference("manager-private", "manager-profile");
  const assignment = {
    ...task,
    openingKey: storefrontConsultationPrefix + task.customerId,
    assigneeKind: "ai" as const,
    assigneeId: "consultant",
    stageId: "consultation",
  };
  const referenceScope = {
    agentProfileId: "assigned-profile",
    assigneeId: assignment.assigneeId,
    selectedSkillIds: ["selected"],
    stage: {
      id: assignment.stageId,
      name: "Store consultation",
    },
  };
  const candidates = await service.context(
    assignment,
    referenceScope,
    "Which articles cover this topic?",
  );
  expect(candidates).toMatchObject({
    skillGuidance: "Studio styling\nUse an embossed linen texture.",
    personalKnowledgeSourceIds: [],
    content: "",
    sourceVersions: [],
  });
  expect(new Set(candidates.knowledgeCandidateVersions)).toEqual(
    new Set([
      { id: "blog", version: "current" },
      { id: "selected-skill-reference", version: "current" },
    ]),
  );
  const own = await service.context(
    assignment,
    { ...referenceScope, senderProfileId: scope.profileId, memory: scope },
    "Which articles could help me?",
  );
  expect(new Set(own.personalKnowledgeSourceIds)).toEqual(
    new Set(["buyer-private", "same-brand"]),
  );
  expect(new Set(own.knowledgeSourceIds)).toEqual(
    new Set(["blog", "selected-skill-reference", "buyer-private", "same-brand"]),
  );
  expect(own).toMatchObject({ content: "", sourceVersions: [] });
});

it("retrieves profile-wide private notes only for the authenticated sending profile", async () => {
  const { service, task, scope, sourceLinks, docs } = fixture();
  for (const profileId of [
    "buyer-profile",
    "telegram-profile",
    "other-profile",
  ]) {
    const id = `note-${profileId}`;
    docs.push({ ...docs[1], id, content: id, contentHash: `version-${id}` });
    sourceLinks.push({
      profileId,
      knowledgeModuleSourceId: id,
      variant: "customer-memory",
      storeId: null,
      projectId: null,
    });
  }
  const result = await service.context(
    task,
    { memory: scope, senderProfileId: "telegram-profile" },
    "My usual style",
  );
  expect(new Set(result.personalKnowledgeSourceIds)).toEqual(
    new Set(["same-brand", "note-buyer-profile", "note-telegram-profile"]),
  );
  expect(new Set(result.knowledgeCandidateVersions)).toEqual(
    new Set([
      { id: "same-brand", version: "same-brand" },
      { id: "note-buyer-profile", version: "version-note-buyer-profile" },
      { id: "note-telegram-profile", version: "version-note-telegram-profile" },
    ]),
  );
  const senderOnly = await service.context(
    task,
    { senderProfileId: "telegram-profile" },
    "My usual style",
  );
  expect(senderOnly.knowledgeCandidateVersions).toEqual([
    { id: "note-telegram-profile", version: "version-note-telegram-profile" },
  ]);
  const anonymous = await service.context(task, {}, "My usual style");
  expect(anonymous.personalKnowledgeSourceIds).toEqual([]);
  expect(anonymous.knowledgeCandidateVersions).toEqual([]);
});

it("uses the sending and assigned profiles' current sources in the authorized task scope", async () => {
  const { service, task, scope, sourceLinks, docs, publicSource } =
    fixture();
  const addSource = (
    id: string,
    profileId: string,
    restrictions: Partial<
      Pick<ISourceLink, "storeId" | "projectId" | "offerId">
    > = {},
  ) => {
    docs.push({
      ...publicSource,
      id,
      title: id,
      content: `${id} battery reference`,
      contentHash: id,
    });
    sourceLinks.push({
      profileId,
      knowledgeModuleSourceId: id,
      variant: "default",
      storeId: null,
      projectId: null,
      ...restrictions,
    });
  };
  addSource("sender-reference", "telegram-profile");
  addSource("agent-reference", "assigned-profile", { storeId: task.storeId });
  addSource("project-reference", "telegram-profile", { projectId: "north" });
  addSource("product-expert-personal-reference", "expert");
  addSource("different-subject-reference", "other-profile");
  addSource("default-profile-reference", "buyer-profile");
  addSource("different-store-reference", "assigned-profile", {
    storeId: "store-2",
  });
  addSource("different-offer-reference", "assigned-profile", {
    offerId: "offer-2",
  });
  addSource("different-project-reference", "telegram-profile", {
    projectId: "south",
  });
  sourceLinks.push({
    profileId: "assigned-profile",
    knowledgeModuleSourceId: "other-customer",
    variant: "default",
    storeId: null,
    projectId: null,
  });

  const profiles = {
    senderProfileId: "telegram-profile",
    agentProfileId: "assigned-profile",
    memory: scope,
  };
  const result = await service.context(task, profiles, "battery");
  expect(new Set(result.knowledgeSourceIds)).toEqual(
    new Set([
      "specification",
      "sender-reference",
      "agent-reference",
      "same-brand",
    ]),
  );
  expect(result.personalKnowledgeSourceIds).toEqual([
    "sender-reference",
    "same-brand",
  ]);
  expect(result.content).not.toMatch(
    /project-reference|different-|default-profile-reference|product-expert-personal-reference|Another buyer/,
  );
  expect(new Set(result.knowledgeCandidateVersions)).toEqual(
    new Set([
      { id: "specification", version: "version-a" },
      { id: "sender-reference", version: "sender-reference" },
      { id: "agent-reference", version: "agent-reference" },
      { id: "same-brand", version: "same-brand" },
    ]),
  );
  expect(result.sourceVersions).toEqual([]);

  const reassigned = await service.context(
    task,
    { ...profiles, agentProfileId: "other-profile" },
    "battery",
  );
  expect(new Set(reassigned.knowledgeSourceIds)).toEqual(
    new Set(["sender-reference", "different-subject-reference", "same-brand"]),
  );
  expect(new Set(reassigned.knowledgeCandidateVersions)).toEqual(
    new Set([
      { id: "sender-reference", version: "sender-reference" },
      { id: "different-subject-reference", version: "different-subject-reference" },
      { id: "same-brand", version: "same-brand" },
    ]),
  );
  expect(reassigned.personalKnowledgeSourceIds).toEqual([
    "sender-reference",
    "same-brand",
  ]);
  expect(reassigned.content).not.toMatch(/agent-reference|Another buyer/);
});

it("leaves reference context empty when neither participant has available sources", async () => {
  const { service, task, scope, resolveStoreExpert } = fixture();
  resolveStoreExpert.mockResolvedValue({ conflict: false });
  const previous = await service.context(
    task,
    {
      senderProfileId: scope.profileId,
      agentProfileId: "assigned-profile",
      memory: scope,
    },
    "Hello",
  );
  expect(previous).toMatchObject({
    content: "Selected product: Phone Model 4",
    knowledgeCandidateVersions: expect.arrayContaining([
      { id: "specification", version: "version-a" },
      { id: "same-brand", version: "same-brand" },
    ]),
    personalKnowledgeSourceIds: ["same-brand"],
  });
  const result = await service.context(
    { ...task, productId: null, offerId: null },
    { senderProfileId: "no-sources", agentProfileId: "another-empty-profile" },
    "Hello",
  );
  expect(result).toMatchObject({
    content: "",
    sourceVersions: [],
    knowledgeCandidateVersions: [],
    knowledgeSourceIds: [],
    personalKnowledgeSourceIds: [],
  });
});

it("separates natural remember commands from ordinary questions", () => {
  const text = "В заказах для North обращайтесь ко мне на «вы».";
  const command = `Запомни, что ${text} Какой нужен размер?`;
  expect(isPersonalMemoryCommand(command)).toBe(true);
  expect(isMemoryOnlyMessage(command)).toBe(false);
  expect(customerWorkInputText(command)).toBe("Какой нужен размер?");
  expect(customerWorkInputText(`Что нужно приложить?\nЗапомни: ${text}`)).toBe(
    "Что нужно приложить?",
  );
  expect(customerWorkInputText(`Запомни: ${text}`)).toBe("");
  expect(isMemoryOnlyMessage(`Запомни: ${text}`)).toBe(true);
  expect(isPersonalMemoryCommand("Можно запомнить этот цвет?")).toBe(false);
  expect(isPersonalMemoryCommand("Remember the warranty we discussed?")).toBe(
    false,
  );
});

it("learns a natural remember command only in the customer's scoped personal profile", async () => {
  const { service, scope, source, docs, sourceLinks, authenticate } = fixture();
  const text = "В заказах для North обращайтесь ко мне на «вы».";
  const command = {
    text: `Запомни, что ${text} Какой нужен размер?`,
    taskId: "task",
    operationKey: "customer-event",
  };
  const originalDocs = docs.map((doc) => ({ ...doc }));
  const originalLinks = sourceLinks.map((link) => ({ ...link }));
  const indexed = new Map<string, string | undefined>();
  source.upsertSourceBySlug.mockImplementation(async (data, preserveExisting) => {
    const existing = docs.find(({ slug }) => slug === data.slug);
    if (existing && preserveExisting) return existing;
    const saved = {
      ...data,
      id: existing?.id ?? `created-note-${docs.length}`,
      contentHash: data.content,
      updatedAt: new Date(),
    };
    if (existing) Object.assign(existing, saved);
    else docs.push(saved);
    return saved;
  });
  source.lock.mockImplementation((ids: string[]) => source.findSourcesByIds(ids));
  mockIndex.mockImplementation(async ({ sourceId }: { sourceId: string }) => {
    indexed.set(sourceId, docs.find(({ id }) => id === sourceId)?.content);
  });
  const sourceId = await service.rememberFromMessage(scope, command);
  const expectSavedNote = async () => {
    expect(await service.memory(scope)).toEqual({
      notes: [{ id: sourceId, text }],
    });
    expect(docs).toEqual([
      ...originalDocs,
      expect.objectContaining({
        id: sourceId,
        slug: "customer-memory-buyer-profile-customer-event",
        title: "Personal note",
        variant: "customer-memory",
        content: text,
      }),
    ]);
    expect(sourceLinks).toEqual([
      ...originalLinks,
      {
        variant: "customer-memory",
        profileId: "buyer-profile",
        knowledgeModuleSourceId: sourceId,
      },
    ]);
    expect(indexed).toEqual(new Map([[sourceId, text]]));
  };
  await expectSavedNote();
  await expect(service.rememberFromMessage(scope, command)).resolves.toBe(
    sourceId,
  );
  await expectSavedNote();

  await expect(
    service.rememberFromMessage(scope, {
      ...command,
      text: "Запомни: Changed note",
    }),
  ).rejects.toThrow("another personal note");
  await expectSavedNote();

  authenticate.mockResolvedValue({ authenticated: false });
  await expect(
    service.rememberFromMessage(scope, {
      ...command,
      operationKey: "guest-event",
    }),
  ).rejects.toThrow("Sign in to save personal notes");
  authenticate.mockResolvedValue({ authenticated: true });
  await expectSavedNote();
});

it("rejects changes to legacy project notes and another customer's notes", async () => {
  const { service, scope, source, docs, sourceLinks } = fixture();
  for (const link of sourceLinks) {
    if (link.variant !== "customer-memory") continue;
    const doc = docs.find(({ id }) => id === link.knowledgeModuleSourceId)!;
    doc.slug = `customer-memory-${link.profileId}-${doc.id}`;
    if (doc.id === "other-store" || doc.id === "other-customer") {
      link.projectId = null;
    }
  }
  const originalDocs = docs.map((doc) => ({ ...doc }));
  const originalLinks = sourceLinks.map((link) => ({ ...link }));
  const originalIndex = new Map(docs.map(({ id, content }) => [id, content]));
  const indexed = new Map(originalIndex);
  source.updateSource.mockImplementation(async ({ sourceId, content }) => {
    const doc = docs.find(({ id }) => id === sourceId);
    if (doc) doc.content = content;
    return doc;
  });
  mockIndex.mockImplementation(async ({ sourceId }: { sourceId: string }) => {
    const doc = docs.find(({ id }) => id === sourceId);
    if (doc) indexed.set(sourceId, doc.content);
  });
  for (const sourceId of [
    "other-brand",
    "other-store",
    "other-customer",
    "specification",
  ]) {
    await expect(
      service.record(scope, {
        operation: "remember",
        storeId: scope.storeId,
        taskId: "task",
        operationKey: "edit",
        text: "Unauthorized update",
        sourceId,
      }),
    ).rejects.toThrow("personal note is unavailable");
    expect(docs).toEqual(originalDocs);
    expect(sourceLinks).toEqual(originalLinks);
    expect(indexed).toEqual(originalIndex);
  }
});

it("does not load an additional product expert's role or sources for another assignee", async () => {
  const { service, task, publicSource, sourceLinks } = fixture();
  sourceLinks.push({
    profileId: "expert",
    knowledgeModuleSourceId: publicSource.id,
    variant: "product-specification",
    storeId: task.storeId,
    projectId: null,
    offerId: "offer-1",
  });
  const expert = await service.context(
    task,
    { agentProfileId: "expert" },
    "Question",
  );
  expect(expert.knowledgeCandidateVersions).toEqual([
    { id: publicSource.id, version: publicSource.contentHash },
  ]);

  const result = await service.context(
    task,
    { agentProfileId: "another-employee" },
    "Question",
  );
  expect(result.content).not.toMatch(
    /Offer-specific guidance\.|END OF EXPERT ROLE/,
  );
  expect(result.knowledgeSourceIds).toEqual([]);
  expect(result.knowledgeCandidateVersions).toEqual([]);
});

it("uses the buyer's language for memory intent and keeps the remaining question in work history", async () => {
  const { service, scope, authenticate } = fixture();
  authenticate.mockResolvedValue({ authenticated: true });
  const message =
    "Recuerda que mi tienda está en Madrid. ¿Qué servicios ofrecen?";
  const memory = {
    note: "mi tienda está en Madrid.",
    question: "¿Qué servicios ofrecen?",
  };
  expect(await service.memoryIntent(scope.customerId, message)).toEqual(memory);
  expect(
    customerWorkInputText(message, {
      customerWorkMemoryQuestion: memory.question,
    }),
  ).toBe(memory.question);
  expect(isMemoryOnlyMessage(message, { customerWorkMemoryQuestion: "" })).toBe(
    true,
  );
  expect(
    await service.memoryIntent(scope.customerId, "Meine Firma ist in Berlin"),
  ).toBeUndefined();
  authenticate.mockResolvedValue({ authenticated: false });
  expect(await service.memoryIntent(scope.customerId, message)).toBeUndefined();
  expect(authenticate).toHaveBeenCalledTimes(2);
});
