/**
 * BDD Suite: Order support access.
 * Given: a paid order with a buyer and a current store owner.
 * When: a participant opens the chat or retries a message.
 * Then: the same thread and transcript remain available only to eligible participants.
 */
import type { Service as Subject } from "../../../index";
import { Service } from "./index";

interface IFilter {
  column: string;
  method: string;
  value: string | string[];
}

function collection<Row extends Record<string, unknown>>(rows: Row[]) {
  return {
    find: jest.fn(
      async ({ params }: { params: { filters: { and: IFilter[] } } }) =>
        rows.filter((row) =>
          params.filters.and.every(({ column, method, value }) =>
            method === "inArray" && Array.isArray(value)
              ? value.includes(String(row[column]))
              : row[column] === value,
          ),
        ),
    ),
    create: jest.fn(async ({ data }: { data: Row }) => {
      rows.push(data);
      return data;
    }),
  };
}

function fixture() {
  const order = {
    id: "order",
    type: "history",
    variant: "default",
    subscriptionPeriodInvoiceId: "invoice" as string | null,
  };
  const orderBuyers = [
    {
      subjectId: "buyer",
      ecommerceModuleOrderId: order.id,
      variant: "default",
    },
  ];
  const storeOwners = [
    { subjectId: "seller", ecommerceModuleStoreId: "store", variant: "owner" },
  ];
  const profiles = ["buyer", "seller", "next-seller", "admin"].map((id) => ({
    id: `${id}-profile`,
    variant: "default",
  }));
  const profileOwners = profiles.map(({ id }) => ({
    socialModuleProfileId: id,
    subjectId: id.replace(/-profile$/, ""),
    variant: "default",
  }));
  const chats: { id: string; variant: string }[] = [];
  const threadLinks: { chatId: string; threadId: string; variant: string }[] =
    [];
  const members: { chatId: string; profileId: string; variant: string }[] = [];
  const stored: {
    chatId: string;
    ecommerceModuleOrderId: string;
    variant: string;
  }[] = [];
  const messages: {
    id: string;
    variant: string;
    description: string;
    sourceSystemId?: string;
  }[] = [];
  const permissions = new Map<string, Set<string>>();
  const social = {
    chatsToEcommerceModuleOrders: collection(stored),
    threadsToCrmModuleTasks: { forThread: jest.fn().mockResolvedValue(null) },
    profilesToChats: collection(members),
    profile: collection(profiles),
    thread: {
      findById: jest
        .fn()
        .mockResolvedValue({ id: "thread", variant: "default" }),
    },
    chatsToThreads: collection(threadLinks),
    chatsToMessages: collection<{ chatId: string; messageId: string }>([]),
    threadsToMessages: collection<{ threadId: string; messageId: string }>([]),
    profilesToMessages: collection<{
      profileId: string;
      messageId: string;
      variant: string;
    }>([]),
    message: {
      find: collection(messages).find,
      createPlacedOrderSupportMessage: jest.fn(
        async (data: { description: string; sourceSystemId?: string }) => {
          const message = { id: "message", variant: "order-support", ...data };
          messages.push(message);
          return message;
        },
      ),
    },
    chat: {
      create: jest.fn(async ({ data }: { data: { variant: string } }) => {
        const chat = { id: "chat", ...data };
        chats.push(chat);
        return chat;
      }),
      findById: jest.fn(async ({ id }: { id: string }) =>
        chats.find((chat) => chat.id === id),
      ),
    },
  };
  const subject = {
    customerWork: {
      chatAccess: jest.fn(async () => new Map([["chat", "ordinary"]])),
    },
    protectedContent: {
      personalRoleId: async (id: string) => id,
      issueRecordPermissions: async (paths: string[], roles: string[]) => {
        for (const path of paths) permissions.set(path, new Set(roles));
      },
      hasGrant: async (id: string, path: string) =>
        Boolean(permissions.get(path)?.has(id)),
      grants: async () => ({ links: [] }),
    },
    findById: jest.fn(async ({ id }: { id: string }) => ({
      id,
      variant: id === "agent" ? "agent" : "default",
    })),
    ecommerceModuleOrderAssertAccess: jest.fn(
      async ({ subjectId }: { subjectId: string }) => {
        if (subjectId !== "buyer") {
          throw new Error(
            "Permission error. Order does not belong to the current subject",
          );
        }
      },
    ),
    ecommerceModuleOrderSettledIds: jest
      .fn()
      .mockResolvedValue(new Set<string>()),
    repository: {
      withOrderDelivery: jest.fn(async (_input, run) => run()),
      withChatSettingsLock: jest.fn(async (_input, run) => run()),
    },
    module: {
      subjectsToEcommerceModuleOrders: collection(orderBuyers),
      subjectsToEcommerceModuleStores: collection(storeOwners),
      subjectsToSocialModuleProfiles: collection(profileOwners),
    },
    modules: {
      ecommerce: {
        order: {
          findById: jest.fn().mockResolvedValue(order),
          lockForLifecycle: jest.fn(),
        },
        storesToOrders: collection([
          { orderId: order.id, storeId: "store", variant: "default" },
        ]),
        ordersToProducts: {
          findSelection: collection([
            { orderId: order.id, productId: "product", parentLineId: null },
          ]).find,
        },
        product: collection([
          { id: "product", kind: "digital", type: "subscription" },
        ]),
      },
      social,
    },
    socialModuleChatLifecycleEnsureDefaultThreadForChat: jest.fn(
      async ({ socialModuleChatId }: { socialModuleChatId: string }) => {
        threadLinks.push({
          chatId: socialModuleChatId,
          threadId: "thread",
          variant: "default",
        });
        return { id: "thread" };
      },
    ),
  };
  const service = new Service(subject as unknown as Subject);
  Object.assign(subject, { placedOrderSupport: service });
  const scope = { subjectId: "buyer", orderId: order.id };
  return {
    service,
    scope,
    order,
    social,
    subject,
    storeOwners,
    profiles,
    profileOwners,
    members,
    threadLinks,
    permissions,
  };
}

it("creates the paid order chat only on open and returns it on retry and reload", async () => {
  const { service, scope, subject, social, members } = fixture();
  await expect(service.canOpen(scope)).resolves.toBe(true);
  await expect(service.existing(scope)).resolves.toBeUndefined();
  expect(social.chat.create).not.toHaveBeenCalled();

  const discussion = await service.open(scope);
  expect(discussion).toEqual({ chatId: "chat", threadId: "thread" });
  await expect(service.open(scope)).resolves.toEqual(discussion);
  await expect(service.existing(scope)).resolves.toEqual(discussion);
  expect(social.chat.create).toHaveBeenCalledTimes(1);
  expect(subject.repository.withOrderDelivery).toHaveBeenCalledTimes(2);
  expect(members.map(({ profileId }) => profileId)).toEqual([
    "buyer-profile",
    "seller-profile",
  ]);
});

it("does not create a chat for an unpaid order or an unrelated subject", async () => {
  const { service, scope, order, social } = fixture();
  await expect(service.open({ ...scope, subjectId: "seller" })).rejects.toThrow(
    "does not belong",
  );
  order.subscriptionPeriodInvoiceId = null;
  await expect(service.open(scope)).rejects.toThrow(
    "Order support is unavailable",
  );
  expect(social.chat.create).not.toHaveBeenCalled();
});

it("requires a current buyer or seller, their own chat profile, and the order's thread", async () => {
  const { service, scope, members, threadLinks } = fixture();
  const chat = await service.open(scope);
  members.push({
    chatId: chat.chatId,
    profileId: "admin-profile",
    variant: "default",
  });
  await expect(
    service.canRead({
      ...chat,
      subjectId: "admin",
      profileId: "admin-profile",
    }),
  ).resolves.toBe(false);
  await expect(
    service.canRead({
      ...chat,
      subjectId: "buyer",
      profileId: "seller-profile",
    }),
  ).resolves.toBe(false);
  await expect(service.canRead({ ...chat, subjectId: "seller" })).resolves.toBe(
    true,
  );
  await expect(
    service.canRead({ ...chat, subjectId: "buyer", threadId: "other" }),
  ).resolves.toBe(false);
  threadLinks.push({
    chatId: "other",
    threadId: chat.threadId,
    variant: "default",
  });
  await expect(service.canRead({ ...chat, subjectId: "buyer" })).resolves.toBe(
    false,
  );
});

it("revokes the former seller and preserves the buyer's transcript after a store ownership change", async () => {
  const { service, scope, storeOwners } = fixture();
  const chat = await service.open(scope);
  await expect(
    service.assertCanSend({ ...chat, subjectId: "seller" }),
  ).resolves.toBeUndefined();
  storeOwners[0].subjectId = "next-seller";
  await expect(service.canRead({ ...chat, subjectId: "seller" })).resolves.toBe(
    false,
  );
  await expect(
    service.canRead({ ...chat, subjectId: "next-seller" }),
  ).resolves.toBe(false);
  await expect(service.existing(scope)).resolves.toEqual(chat);
  await expect(
    service.assertCanSend({ ...chat, subjectId: "buyer" }),
  ).rejects.toThrow("Order support is unavailable");
});

it("requires the exact scoped GET grant even for the current buyer and seller", async () => {
  const { service, scope, permissions } = fixture();
  const chat = await service.open(scope);
  await expect(service.canRead({ ...chat, subjectId: "buyer" })).resolves.toBe(
    true,
  );
  const path = `/api/rbac/subjects/buyer/social-module/chats/${chat.chatId}/threads`;
  permissions.delete(path);
  await expect(service.canRead({ ...chat, subjectId: "buyer" })).resolves.toBe(
    false,
  );
  await expect(service.canRead({ ...chat, subjectId: "seller" })).resolves.toBe(
    true,
  );
  await expect(service.open(scope)).rejects.toThrow("unavailable");
});

it("fails closed when the owner profile becomes automated or shares ownership", async () => {
  const { service, scope, profiles, profileOwners, social } = fixture();
  profiles[1].variant = "artificial-intelligence";
  await expect(service.open(scope)).rejects.toThrow(
    "Order support is unavailable",
  );
  profiles[1].variant = "default";
  profileOwners.push({
    subjectId: "admin",
    socialModuleProfileId: "seller-profile",
    variant: "default",
  });
  await expect(service.open(scope)).rejects.toThrow(
    "Order support is unavailable",
  );
  expect(social.chat.create).not.toHaveBeenCalled();
});

it("keeps retries on the protected message path and rejects a different message with the same key", async () => {
  const { service, scope, social } = fixture();
  const discussion = await service.open(scope);
  social.profilesToMessages.create.mockImplementation(async ({ data }) => ({
    ...data,
    variant: "default",
  }));
  const authorLinks = [
    { profileId: "buyer-profile", messageId: "message", variant: "default" },
  ];
  social.profilesToMessages.find.mockImplementation(
    collection(authorLinks).find,
  );
  const input = {
    ...discussion,
    subjectId: "buyer",
    profileId: "buyer-profile",
    text: "  Нужна помощь с заказом.  ",
    sourceSystemId: "request",
    files: [],
    hasUnsupportedOptions: false,
  };
  const first = await service.send(input);
  await expect(service.send(input)).resolves.toMatchObject({
    message: first.message,
  });
  await expect(
    service.send({ ...input, text: "Другой вопрос" }),
  ).rejects.toThrow("belongs to another message");
  expect(social.message.createPlacedOrderSupportMessage).toHaveBeenCalledTimes(
    1,
  );
  expect(first.message).toMatchObject({
    variant: "order-support",
    description: "Нужна помощь с заказом.",
  });
});

it("keeps the buyer and the remaining co-owner in support after one owner leaves", async () => {
  const { service, scope, storeOwners } = fixture();
  storeOwners.push({ ...storeOwners[0], subjectId: "next-seller" });
  const chat = await service.open(scope);
  for (const subjectId of ["seller", "next-seller", "buyer"]) {
    await expect(service.canRead({ ...chat, subjectId })).resolves.toBe(true);
    await expect(
      service.assertCanSend({ ...chat, subjectId }),
    ).resolves.toBeUndefined();
  }
  storeOwners.shift();
  await expect(service.canRead({ ...chat, subjectId: "seller" })).resolves.toBe(
    false,
  );
  await expect(
    service.assertCanSend({ ...chat, subjectId: "buyer" }),
  ).resolves.toBeUndefined();
});
