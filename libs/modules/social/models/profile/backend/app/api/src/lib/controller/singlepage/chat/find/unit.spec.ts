/**
 * BDD Suite: Social profile chat list credentials.
 *
 * Given: a profile linked to ordinary and order-support chats.
 * When: the list is requested with the currently supported Authorization credential.
 * Then: only a matching operator credential includes the order-support chats.
 */
import { Hono } from "hono";
import { Handler } from "./index";

const CONFIGURED_SECRET = "profile-operator-secret";
let mockConfiguredSecret: string | undefined = CONFIGURED_SECRET;
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  get RBAC_SECRET_KEY() {
    return mockConfiguredSecret;
  },
}));

const chats = [
  { id: "regular-chat", variant: "default" },
  { id: "support-chat", variant: "order-support" },
];

function createProfileRoute() {
  const service = {
    module: {
      profilesToChats: {
        find: jest
          .fn()
          .mockResolvedValue(chats.map((chat) => ({ chatId: chat.id }))),
      },
      chat: {
        find: jest.fn(async ({ params }) => {
          const excludeSupport = params.filters.and.some(
            (filter: { column: string; method: string; value: string }) =>
              filter.column === "variant" &&
              filter.method === "ne" &&
              filter.value === "order-support",
          );
          return excludeSupport
            ? chats.filter((chat) => chat.variant !== "order-support")
            : chats;
        }),
      },
    },
  };
  const app = new Hono();
  const handler = new Handler(service as never);
  app.get("/profiles/:id/chats", (c, next) =>
    handler.execute(c as never, next),
  );
  return app;
}

beforeEach(() => {
  mockConfiguredSecret = CONFIGURED_SECRET;
});

it.each([CONFIGURED_SECRET, `Bearer ${CONFIGURED_SECRET}`])(
  "includes support chats when Authorization carries %s",
  async (authorization) => {
    const response = await createProfileRoute().request(
      "/profiles/profile-id/chats",
      {
        headers: { Authorization: authorization },
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: chats });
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
])("excludes support chats for $name", async ({ configured, headers }) => {
  mockConfiguredSecret = configured;
  const response = await createProfileRoute().request(
    "/profiles/profile-id/chats",
    { headers: new Headers(headers as Record<string, string>) },
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: [chats[0]] });
});
