import { randomUUID } from "node:crypto";

import { Service } from "./index";

interface IRecord {
  id: string;
  [key: string]: unknown;
}

function records(records: IRecord[] = []) {
  return {
    records,
    find: jest.fn(
      async (input: {
        params: {
          filters: {
            and: { column: string; method: string; value: unknown }[];
          };
        };
      }) =>
        records.filter((record) =>
          input.params.filters.and.every(({ column, method, value }) =>
            method === "inArray" && Array.isArray(value)
              ? value.includes(record[column])
              : record[column] === value,
          ),
        ),
    ),
    findById: jest.fn(
      async ({ id }: { id: string }) =>
        records.find((record) => record.id === id) ?? null,
    ),
    create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
      const record = { id: randomUUID(), ...data };
      records.push(record);
      return record;
    }),
  };
}

function fixture() {
  const owner = randomUUID();
  const admin = randomUUID();
  const manager = randomUUID();
  const storeId = randomUUID();
  const otherStoreId = randomUUID();
  const input = { storeId, name: "Ирина", operationKey: randomUUID() };
  const profile = records();
  const subjects = records();
  const profilesToChats = records();
  const chatsToThreads = records();
  const subjectProfiles = records();
  const thread = records();
  const chat = records();
  const grants = records([
    {
      id: randomUUID(),
      subjectId: owner,
      ecommerceModuleStoreId: storeId,
      variant: "owner",
    },
    {
      id: randomUUID(),
      subjectId: manager,
      ecommerceModuleStoreId: storeId,
      variant: "crm-manager",
    },
  ]);
  const store = records([{ id: storeId }, { id: otherStoreId }]);
  const withStoreEmployeeLock = jest.fn(
    async (_actor: string, work: () => Promise<unknown>) => work(),
  );
  const owners = new Map<string, string>();
  const scopedPermissions = new Set<string>();
  const issueRecordPermissions = jest.fn(async (paths: readonly string[]) => {
    for (const path of paths) scopedPermissions.add(path);
  });
  const chatOwnership = {
    create: async (actorId: string, data: Record<string, unknown>) => {
      const ownedChat = await chat.create({ data });
      owners.set(ownedChat.id, actorId);
      return ownedChat;
    },
    isOwner: jest.fn(
      async (actorId: string, chatId: string) => owners.get(chatId) === actorId,
    ),
    assertOwner: jest.fn(async (actorId: string, chatId: string) => {
      if (owners.get(chatId) !== actorId) {
        throw new Error("Forbidden error. Chat ownership required");
      }
    }),
  };
  const subjectService = {
    workPayment: { registerEmployee: jest.fn() },
    chatOwnership,
    ...subjects,
    isAdmin: jest.fn(async (actor: string) => actor === admin),
    protectedContent: {
      personalRoleId: async (id: string) => `role-${id}`,
      issueRecordPermissions,
      hasGrant: async (_id: string, path: string, method: string) =>
        method === "GET" && scopedPermissions.has(path),
    },
    repository: { withStoreEmployeeLock },
    modules: {
      social: { chat, thread, profile, profilesToChats, chatsToThreads },
      ecommerce: { store },
    },
    module: {
      subjectsToSocialModuleProfiles: subjectProfiles,
      subjectsToEcommerceModuleStores: grants,
    },
  } as unknown as ConstructorParameters<typeof Service>[0];

  return {
    owners,
    scopedPermissions,
    issueRecordPermissions,
    chatOwnership,
    service: new Service(subjectService),
    owner,
    admin,
    manager,
    storeId,
    otherStoreId,
    input,
    subjects,
    subjectProfiles,
    chat,
    thread,
    profile,
    profilesToChats,
    chatsToThreads,
    grants,
    withStoreEmployeeLock,
  };
}

it("provisions one real employee and returns the same private thread on retries", async () => {
  const f = fixture();
  const employee = await f.service.create(f.owner, f.input);
  await expect(f.service.create(f.owner, f.input)).resolves.toEqual(employee);
  await expect(
    f.service.open(f.owner, { storeId: f.storeId, subjectId: employee.id }),
  ).resolves.toEqual(employee);

  expect(f.subjects.records).toEqual([
    expect.objectContaining({ id: employee.id, variant: "agent" }),
  ]);
  expect(f.profile.records).toHaveLength(2);
  expect(f.profile.records).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: employee.profileId,
        variant: "artificial-intelligence",
        title: { ru: "Ирина", en: "Ирина" },
      }),
      expect.objectContaining({ variant: "default" }),
    ]),
  );
  const actorProfile = f.profile.records.find(
    ({ variant }) => variant === "default",
  );
  const actorProfileId = actorProfile?.id;
  expect(f.subjectProfiles.records).toHaveLength(2);
  expect(f.subjectProfiles.records).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        subjectId: employee.id,
        socialModuleProfileId: employee.profileId,
        variant: "default",
      }),
      expect.objectContaining({
        subjectId: f.owner,
        socialModuleProfileId: actorProfileId,
        variant: "default",
      }),
    ]),
  );
  expect(
    f.grants.records.filter(({ subjectId }) => subjectId === employee.id),
  ).toEqual([
    expect.objectContaining({
      subjectId: employee.id,
      ecommerceModuleStoreId: f.storeId,
      variant: "crm-agent",
    }),
  ]);
  const [chat] = f.chat.records;
  expect(f.chat.records).toEqual([
    expect.objectContaining({
      id: employee.chatId,
      title: "Ирина",
      variant: "store-employee",
    }),
  ]);
  expect(f.owners.get(employee.chatId)).toBe(f.owner);
  expect(
    f.scopedPermissions.has(
      `/api/rbac/subjects/${f.owner}/social-module/chats/${employee.chatId}/threads`,
    ),
  ).toBe(true);
  expect(f.thread.records).toEqual([
    expect.objectContaining({
      id: employee.threadId,
      title: f.input.name,
      variant: "default",
    }),
  ]);
  expect(f.profilesToChats.records).toHaveLength(2);
  expect(f.profilesToChats.records).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        chatId: employee.chatId,
        profileId: actorProfileId,
      }),
      expect.objectContaining({
        chatId: employee.chatId,
        profileId: employee.profileId,
      }),
    ]),
  );
  expect(f.chatsToThreads.records).toEqual([
    expect.objectContaining({
      chatId: employee.chatId,
      threadId: employee.threadId,
      variant: "default",
    }),
  ]);
  await expect(
    f.service.scopeForChat(f.owner, chat as never, employee.threadId),
  ).resolves.toEqual({
    storeId: f.storeId,
    subjectId: employee.id,
    profileId: employee.profileId,
    actorProfileId,
    chatId: employee.chatId,
    threadId: employee.threadId,
  });
  await expect(
    f.service.currentChat(f.owner, f.storeId, employee.id),
  ).resolves.toEqual({
    actorProfile,
    profileId: employee.profileId,
    chatId: employee.chatId,
    threadId: employee.threadId,
    threads: [{ id: employee.threadId, title: f.input.name }],
  });
  await expect(
    f.service.currentChat(f.admin, f.storeId, employee.id),
  ).resolves.toBeUndefined();
});

it("requires the exact scoped GET in addition to the live manager and refuses to restore a revoked grant on open", async () => {
  const f = fixture();
  const employee = await f.service.create(f.owner, f.input);
  const [chat] = f.chat.records;
  const scope = { storeId: f.storeId, subjectId: employee.id };
  const path = `/api/rbac/subjects/${f.owner}/social-module/chats/${employee.chatId}/threads`;
  await expect(
    f.service.scopeForChat(f.owner, chat as never),
  ).resolves.toMatchObject({ chatId: employee.chatId });
  f.scopedPermissions.delete(path);
  await expect(f.service.open(f.owner, scope)).rejects.toThrow(
    "Not Found error",
  );
  await expect(f.service.scopeForChat(f.owner, chat as never)).rejects.toThrow(
    "Not Found error",
  );
  expect(f.issueRecordPermissions).toHaveBeenCalledTimes(1);
  f.scopedPermissions.add(path);
  f.grants.records.splice(0, 1);
  await expect(f.service.scopeForChat(f.owner, chat as never)).rejects.toThrow(
    "Not Found error",
  );
});

it("lets a second owner manage the same employee and ends that access when ownership is removed", async () => {
  const f = fixture();
  const employee = await f.service.create(f.owner, f.input);
  const second = randomUUID();
  const link = await f.grants.create({
    data: {
      subjectId: second,
      ecommerceModuleStoreId: f.storeId,
      variant: "owner",
    },
  });
  const scope = { storeId: f.storeId, subjectId: employee.id };
  const view = await f.service.open(second, scope);
  expect(view).toMatchObject({
    id: employee.id,
    profileId: employee.profileId,
  });
  expect(view.chatId).not.toBe(employee.chatId);
  f.grants.records.splice(f.grants.records.indexOf(link), 1);
  await expect(f.service.open(second, scope)).rejects.toThrow(
    "Permission error",
  );
  await expect(f.service.open(f.owner, scope)).resolves.toEqual(employee);
});

it("keeps chats private to their authorized manager and excludes unlinked threads", async () => {
  const f = fixture();
  await expect(f.service.create(f.manager, f.input)).rejects.toThrow(
    "Permission error",
  );
  await expect(
    f.service.create(f.owner, { ...f.input, storeId: f.otherStoreId }),
  ).rejects.toThrow("Permission error");
  expect(f.subjects.records).toEqual([]);

  const employee = await f.service.create(f.owner, f.input);
  const [ownerChat] = f.chat.records;
  const employeeScope = { storeId: f.storeId, subjectId: employee.id };
  await expect(f.service.open(f.manager, employeeScope)).rejects.toThrow(
    "Permission error",
  );
  await expect(f.service.open(f.admin, employeeScope)).rejects.toThrow(
    "requires an owner",
  );
  await f.grants.create({
    data: {
      subjectId: f.admin,
      ecommerceModuleStoreId: f.storeId,
      variant: "owner",
    },
  });
  const adminChat = await f.service.open(f.admin, employeeScope);
  expect(adminChat).toMatchObject({
    id: employee.id,
    profileId: employee.profileId,
  });
  expect(adminChat.chatId).not.toBe(employee.chatId);
  expect(adminChat.threadId).not.toBe(employee.threadId);
  expect(f.chat.records).toHaveLength(2);
  await expect(f.service.open(f.owner, employeeScope)).resolves.toEqual(
    employee,
  );
  await expect(
    f.service.scopeForChat(f.admin, ownerChat as never),
  ).rejects.toThrow("Not Found error");
  await expect(
    f.service.scopeForChat(f.manager, ownerChat as never),
  ).rejects.toThrow("Not Found error");
  await expect(
    f.service.scopeForChat(f.owner, ownerChat as never, randomUUID()),
  ).rejects.toThrow("Not Found error");
  await expect(
    f.service.scopeForChat(f.owner, ownerChat as never, adminChat.threadId),
  ).rejects.toThrow("Not Found error");
  await expect(
    f.service.scopeForChat(f.owner, {
      ...ownerChat,
      slug: "renamed",
      sourceSystemId: null,
    } as never),
  ).resolves.toMatchObject({ subjectId: employee.id, storeId: f.storeId });
  await expect(
    f.service.open(f.admin, { ...employeeScope, storeId: f.otherStoreId }),
  ).rejects.toThrow("Permission error");
  f.grants.records.splice(0, 1);
  await expect(
    f.service.scopeForChat(f.owner, ownerChat as never),
  ).rejects.toThrow("Not Found error");
});

it("keeps the original thread as default and reopens each named thread within its manager's private chat", async () => {
  const f = fixture();
  const original = await f.service.create(f.owner, f.input);
  const input = {
    storeId: f.storeId,
    subjectId: original.id,
    title: "Каталог",
    operationKey: randomUUID(),
  };
  const named = await f.service.createThread(f.owner, input);
  expect(named).toEqual({ ...original, threadId: expect.any(String) });
  expect(named.threadId).not.toBe(original.threadId);
  await expect(f.service.createThread(f.owner, input)).resolves.toEqual(named);
  await expect(
    f.service.createThread(f.owner, { ...input, title: "Доставка" }),
  ).rejects.toThrow("Conflict error");
  await expect(f.service.createThread(f.manager, input)).rejects.toThrow(
    "Permission error",
  );
  await expect(f.service.createThread(f.admin, input)).rejects.toThrow(
    "requires an owner",
  );
  await f.grants.create({
    data: {
      subjectId: f.admin,
      ecommerceModuleStoreId: f.storeId,
      variant: "owner",
    },
  });
  const other = await f.service.createThread(f.admin, input);
  expect(other.chatId).not.toBe(named.chatId);
  expect(other.threadId).not.toBe(named.threadId);
  await expect(f.service.open(f.owner, input)).resolves.toEqual(original);
  const [chat] = f.chat.records;
  const originalScope = await f.service.scopeForChat(f.owner, chat as never);
  expect(originalScope.threadId).toBe(original.threadId);
  await expect(
    f.service.scopeForChat(f.owner, chat as never, named.threadId),
  ).resolves.toEqual({
    ...originalScope,
    threadId: named.threadId,
  });
  await expect(
    f.service.scopeForChat(f.owner, chat as never, other.threadId),
  ).rejects.toThrow("Not Found");
  await expect(
    f.service.currentChat(f.owner, f.storeId, original.id),
  ).resolves.toMatchObject({
    threads: [
      { id: original.threadId, title: f.input.name },
      { id: named.threadId, title: input.title },
    ],
  });
  await f.chatsToThreads.create({
    data: { chatId: other.chatId, threadId: named.threadId, variant: "custom" },
  });
  await expect(
    f.service.scopeForChat(f.owner, chat as never, named.threadId),
  ).rejects.toThrow("Not Found");
});

it("opens a new thread for existing store agents with an exclusive profile and excludes personal assistants", async () => {
  const f = fixture();
  const subject = await f.subjects.create({ data: { variant: "agent" } });
  const profile = await f.profile.create({
    data: {
      variant: "artificial-intelligence",
      title: { en: "Existing employee" },
    },
  });
  await f.subjectProfiles.create({
    data: {
      subjectId: subject.id,
      socialModuleProfileId: profile.id,
      variant: "default",
    },
  });
  await f.grants.create({
    data: {
      subjectId: subject.id,
      ecommerceModuleStoreId: f.storeId,
      variant: "crm-agent",
    },
  });
  await expect(
    f.service.currentChat(f.owner, f.storeId, subject.id),
  ).resolves.toBeUndefined();
  expect(f.chat.records).toEqual([]);
  const opened = await f.service.open(f.owner, {
    storeId: f.storeId,
    subjectId: subject.id,
  });
  expect(opened).toMatchObject({ id: subject.id, profileId: profile.id });
  expect(f.chat.records).toEqual([
    expect.objectContaining({
      id: opened.chatId,
      variant: "store-employee",
    }),
  ]);
  expect(f.thread.records).toEqual([
    expect.objectContaining({ id: opened.threadId, variant: "default" }),
  ]);
  expect(f.chatsToThreads.records).toEqual([
    expect.objectContaining({
      chatId: opened.chatId,
      threadId: opened.threadId,
      variant: "default",
    }),
  ]);
  expect(f.profilesToChats.records).toContainEqual(
    expect.objectContaining({ chatId: opened.chatId, profileId: profile.id }),
  );
  await expect(f.service.list(f.storeId, [subject.id])).resolves.toEqual([
    { id: subject.id, name: "Existing employee", profileId: profile.id },
  ]);
  await f.grants.create({
    data: {
      subjectId: subject.id,
      ecommerceModuleStoreId: f.otherStoreId,
      variant: "assistant",
      customerSubjectId: randomUUID(),
    },
  });
  await expect(f.service.list(f.storeId, [subject.id])).resolves.toEqual([]);
  await expect(
    f.service.open(f.owner, { storeId: f.storeId, subjectId: subject.id }),
  ).rejects.toThrow("Not Found error");
});
