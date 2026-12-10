import { action } from "./registration";
import { api } from "@sps/rbac/models/subject/sdk/server";
import {
  clearRejectedAccessToken,
  persistAuthenticationTokens,
} from "../persist-authentication-tokens";

jest.mock("@tanstack/react-query", () => ({
  useMutation: ({ mutationFn }: { mutationFn: unknown }) => ({
    mutateAsync: mutationFn,
  }),
  useQueryClient: () => ({ resetQueries: jest.fn() }),
}));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));
jest.mock("@sps/shared-frontend-client-store", () => ({}));
jest.mock("@paralleldrive/cuid2", () => ({}));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
  clientHost: "http://localhost:4000",
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: { authenticationEmailAndPasswordRegistration: jest.fn() },
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  saturateHeaders: () => ({
    Authorization: "Bearer visitor-session",
    "X-SPS-Consistency": "1",
  }),
}));
jest.mock("../persist-authentication-tokens", () => ({
  clearRejectedAccessToken: jest.fn(),
  persistAuthenticationTokens: jest.fn(),
}));

const register = jest.mocked(api.authenticationEmailAndPasswordRegistration);
const data = { login: "test@example.com", password: "test-password" };
const tokens = { jwt: "access-token", refresh: "refresh-token" };
const invalidSession = Object.assign(
  new Error("Authentication error. Invalid token"),
  { status: 401 },
);

beforeEach(() => {
  register.mockReset();
  jest.clearAllMocks();
});

it("keeps the visitor session when the API accepts it", async () => {
  register.mockResolvedValueOnce(tokens);
  await expect(action({}).mutateAsync({ data })).resolves.toEqual(tokens);
  expect(register).toHaveBeenCalledTimes(1);
  expect(
    new Headers(register.mock.calls[0][0].options?.headers).get(
      "Authorization",
    ),
  ).toBe("Bearer visitor-session");
});

it("retries once without a rejected visitor token and persists the new session", async () => {
  register
    .mockImplementationOnce(async ({ onUnauthorized }) => {
      onUnauthorized?.();
      throw invalidSession;
    })
    .mockResolvedValueOnce(tokens);

  await expect(action({}).mutateAsync({ data })).resolves.toEqual(tokens);
  expect(clearRejectedAccessToken).toHaveBeenCalledWith(
    "Bearer visitor-session",
  );
  expect(register).toHaveBeenCalledTimes(2);
  const retry = register.mock.calls[1][0];
  expect(retry.data).toEqual(data);
  expect(new Headers(retry.options?.headers).has("Authorization")).toBe(false);
  expect(new Headers(retry.options?.headers).get("X-SPS-Consistency")).toBe(
    "1",
  );
  expect(persistAuthenticationTokens).toHaveBeenCalledWith(tokens);
});

it.each([
  Object.assign(new Error("Conflict error. Account already exists"), {
    status: 409,
  }),
  Object.assign(new Error("Authentication error. Invalid credentials"), {
    status: 401,
  }),
  new TypeError("Failed to fetch"),
])("does not repeat registration after %s", async (error) => {
  register.mockImplementationOnce(async ({ onUnauthorized }) => {
    onUnauthorized?.();
    throw error;
  });
  await expect(action({}).mutateAsync({ data })).rejects.toBe(error);
  expect(register).toHaveBeenCalledTimes(1);
  expect(clearRejectedAccessToken).not.toHaveBeenCalled();
  expect(persistAuthenticationTokens).not.toHaveBeenCalled();
});
