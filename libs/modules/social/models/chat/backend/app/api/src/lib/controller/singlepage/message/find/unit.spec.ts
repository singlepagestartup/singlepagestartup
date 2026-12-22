/**
 * BDD Suite: Social chat message list credentials.
 *
 * Given: a private order-support chat and an ordinary chat with both message variants.
 * When: a caller requests messages with or without the operator Authorization credential.
 * Then: only the operator can read the support chat or see order-support messages.
 */
import { Hono } from "hono";
import { Handler } from "./index";
import { withRecordReadScope } from "@sps/shared-backend-api";

jest.mock("@sps/shared-backend-api", () => ({
  ...jest.requireActual("@sps/shared-backend-api"),
  withRecordReadScope: jest.fn(async (_route, _context, operation) =>
    operation(),
  ),
}));

const CONFIGURED_SECRET = "chat-operator-secret";
let mockConfiguredSecret: string | undefined = CONFIGURED_SECRET;
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get RBAC_SECRET_KEY() {
    return mockConfiguredSecret;
  },
}));

const messages = [
  { id: "regular-message", variant: "default" },
  { id: "support-message", variant: "order-support" },
];

function createChatRoute(chatVariant: string, readable = true) {
  const service = {
    repository: { appAssembly: {} },
    find: jest
      .fn()
      .mockResolvedValue(readable ? [{ variant: chatVariant }] : []),
    module: {
      chatsToMessages: {
        find: jest
          .fn()
          .mockResolvedValue(
            messages.map((message) => ({ messageId: message.id })),
          ),
      },
      message: {
        find: jest.fn(async ({ params }) => {
          const excludeSupport = params.filters.and.some(
            (filter: { column: string; method: string; value: string }) =>
              filter.column === "variant" &&
              filter.method === "ne" &&
              filter.value === "order-support",
          );
          return excludeSupport
            ? messages.filter((message) => message.variant !== "order-support")
            : messages;
        }),
      },
    },
  };
  const app = new Hono();
  const handler = new Handler(service as never);
  app.get("/chats/:id/messages", (c, next) =>
    handler.execute(c as never, next),
  );
  return { app, service };
}

beforeEach(() => {
  mockConfiguredSecret = CONFIGURED_SECRET;
  jest.mocked(withRecordReadScope).mockClear();
});

it.each([CONFIGURED_SECRET, `Bearer ${CONFIGURED_SECRET}`])(
  "lets Authorization %s list messages in a support chat",
  async (authorization) => {
    const { app } = createChatRoute("order-support");
    const response = await app.request("/chats/chat-id/messages", {
      headers: { Authorization: authorization },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: messages });
  },
);

it.each([
  { name: "no credential", configured: CONFIGURED_SECRET, headers: {} },
  {
    name: "ordinary JWT",
    configured: CONFIGURED_SECRET,
    headers: { Authorization: "Bearer subject-jwt" },
  },
  {
    name: "operator header only",
    configured: CONFIGURED_SECRET,
    headers: { "X-RBAC-SECRET-KEY": CONFIGURED_SECRET },
  },
  {
    name: "unset configuration",
    configured: undefined,
    headers: { Authorization: CONFIGURED_SECRET },
  },
  {
    name: "empty configuration",
    configured: "",
    headers: { Authorization: CONFIGURED_SECRET },
  },
])("keeps support data private for $name", async ({ configured, headers }) => {
  mockConfiguredSecret = configured;
  const supplied = new Headers(headers as Record<string, string>);
  const privateChat = createChatRoute("order-support");
  const refused = await privateChat.app.request("/chats/chat-id/messages", {
    headers: supplied,
  });
  expect(refused.status).toBe(404);
  expect(privateChat.service.module.message.find).not.toHaveBeenCalled();

  const regularChat = createChatRoute("default");
  const response = await regularChat.app.request("/chats/chat-id/messages", {
    headers: supplied,
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: [messages[0]] });
  expect(withRecordReadScope).toHaveBeenCalledWith(
    expect.any(String),
    expect.anything(),
    expect.any(Function),
    true,
    expect.anything(),
  );
});

it("does not enumerate message placements when the exact chat read is denied", async () => {
  const { app, service } = createChatRoute("default", false);
  const response = await app.request("/chats/chat-id/messages");
  expect(response.status).toBe(404);
  expect(service.module.chatsToMessages.find).not.toHaveBeenCalled();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
});
