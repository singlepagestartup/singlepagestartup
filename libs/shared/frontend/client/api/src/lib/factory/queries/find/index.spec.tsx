/** @jest-environment jsdom */
import { actions } from "@sps/shared-frontend-api";
import { toast } from "sonner";
import { query } from "./index";

jest.mock("@sps/shared-frontend-api", () => ({ actions: { find: jest.fn() } }));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));
jest.mock("../../../request-limmiter", () => ({
  requestLimiter: { run: (run: () => unknown) => run() },
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  authorization: { parseJwt: jest.fn() },
  saturateHeaders: (headers: unknown) => headers,
}));

beforeEach(() => jest.clearAllMocks());

it("passes metadata mode to the SDK without adding a server filter", async () => {
  const params = { limit: 2 };
  await query({
    host: "http://api.test",
    route: "/api/blog/articles",
    metadataOnly: true,
    params,
  })();
  expect(actions.find).toHaveBeenCalledWith(
    expect.objectContaining({ params, metadataOnly: true }),
  );
});

it("keeps retries of one unreachable endpoint in one notification and preserves the failure for recovery", async () => {
  jest.mocked(actions.find).mockRejectedValue(new TypeError("Failed to fetch"));
  const read = query({ host: "http://api.test", route: "/api/social/chats" });
  await expect(read()).rejects.toThrow("Failed to fetch");
  await expect(read()).rejects.toThrow("Failed to fetch");
  expect(toast.error).toHaveBeenCalledWith("Connection error", {
    id: "api-read:http://api.test/api/social/chats",
    description: "Couldn’t reach the server. Try again.",
  });
  expect(jest.mocked(toast.error).mock.calls[0][1]?.id).toBe(
    jest.mocked(toast.error).mock.calls[1][1]?.id,
  );
});

it("keeps a server permission denial distinct from a transport failure", async () => {
  const denied = Object.assign(new Error("Permission denied"), { status: 403 });
  jest.mocked(actions.find).mockRejectedValue(denied);
  await expect(
    query({ host: "http://api.test", route: "/api/social/chats" })(),
  ).rejects.toBe(denied);
  expect(toast.error).toHaveBeenCalledWith("Permission denied", {
    id: "api-read:http://api.test/api/social/chats",
  });
});

it("keeps an expected 404 silent when the API returns a structured error", async () => {
  const missing = Object.assign(new Error("Not Found error. Channel missing"), {
    status: 404,
  });
  jest.mocked(actions.find).mockRejectedValue(missing);
  await expect(
    query({ host: "http://api.test", route: "/api/broadcast/channels" })(),
  ).rejects.toBe(missing);
  expect(toast.error).not.toHaveBeenCalled();
});

it("can suppress a permission toast when the reader handles the denial", async () => {
  const denied = Object.assign(new Error("Permission denied"), { status: 403 });
  jest.mocked(actions.find).mockRejectedValue(denied);

  await expect(
    query({
      host: "http://api.test",
      route: "/api/rbac/subjects-to-identities/admin-records",
      silentErrorStatuses: [403],
    })(),
  ).rejects.toBe(denied);
  expect(toast.error).not.toHaveBeenCalled();
});
