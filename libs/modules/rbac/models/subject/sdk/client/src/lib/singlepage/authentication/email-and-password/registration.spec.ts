/**
 * BDD Suite: Registration in the client SDK.
 * Given: the current browser session.
 * When: a client requests a code or completes registration.
 * Then: only confirmed registration can replace the original session.
 */
import { action, requestCode } from "./registration";
import { api } from "@sps/rbac/models/subject/sdk/server";
import {
  clearRejectedAccessToken,
  persistAuthenticationTokens,
  readAuthenticationTokens,
} from "../persist-authentication-tokens";

const mockResetQueries = jest.fn();
const mockAddAction = jest.fn();

jest.mock("@tanstack/react-query", () => ({
  useMutation: ({ mutationFn }: { mutationFn: unknown }) => ({
    mutateAsync: mutationFn,
  }),
  useQueryClient: () => ({ resetQueries: mockResetQueries }),
}));
jest.mock("sonner", () => ({ toast: { error: jest.fn() } }));
jest.mock("@sps/shared-frontend-client-store", () => ({
  globalActionsStore: { getState: () => ({ addAction: mockAddAction }) },
}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "event-id" }));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  route: "/api/rbac/subjects",
  clientHost: "http://localhost:4000",
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    authenticationEmailAndPasswordRegistration: jest.fn(),
    authenticationEmailAndPasswordRegistrationCode: jest.fn(),
  },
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
  readAuthenticationTokens: jest.fn(),
}));

const register = jest.mocked(api.authenticationEmailAndPasswordRegistration);
const issue = jest.mocked(api.authenticationEmailAndPasswordRegistrationCode);
const readTokens = jest.mocked(readAuthenticationTokens);
const existing = { jwt: "visitor-session", revision: "visitor-revision" };
const login = "test@example.com";
const challenge = {
  challengeId: "test-challenge",
  expiresInSeconds: 600,
  retryAfterSeconds: 60,
};
const data = {
  login,
  password: "test-password",
  challengeId: challenge.challengeId,
  code: "031502",
};
const tokens = { jwt: "access-token", refresh: "refresh-token" };
const invalidSession = Object.assign(
  new Error("Authentication error. Invalid token"),
  { status: 401 },
);

beforeEach(() => {
  jest.clearAllMocks();
  register.mockReset();
  issue.mockReset();
  readTokens.mockReset().mockReturnValue(existing);
});

it("requests a code with the visitor session without starting a signed-in session", async () => {
  issue.mockResolvedValueOnce(challenge);
  await expect(
    requestCode({}).mutateAsync({ data: { login } }),
  ).resolves.toEqual(challenge);
  expect(issue).toHaveBeenCalledTimes(1);
  expect(
    new Headers(issue.mock.calls[0][0].options?.headers).get("Authorization"),
  ).toBe("Bearer visitor-session");
  expect(persistAuthenticationTokens).not.toHaveBeenCalled();
  expect(mockResetQueries).not.toHaveBeenCalled();
  expect(mockAddAction).not.toHaveBeenCalled();
});

it("retries the first code request once without a rejected visitor token", async () => {
  const onUnauthorized = jest.fn();
  issue.mockRejectedValueOnce(invalidSession).mockResolvedValueOnce(challenge);

  await expect(
    requestCode({}).mutateAsync({ data: { login }, onUnauthorized }),
  ).resolves.toEqual(challenge);
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
  expect(clearRejectedAccessToken).toHaveBeenCalledWith(
    "Bearer visitor-session",
  );
  expect(issue).toHaveBeenCalledTimes(2);
  const retry = issue.mock.calls[1][0];
  expect(retry.data).toEqual({ login });
  const headers = new Headers(retry.options?.headers);
  expect(headers.has("Authorization")).toBe(false);
  expect(headers.get("X-SPS-Consistency")).toBe("1");
  expect(persistAuthenticationTokens).not.toHaveBeenCalled();
});

it.each([
  { login, purpose: "add-password" },
  { login, previousChallengeId: challenge.challengeId },
] as const)(
  "keeps a failed retry tied to its session for %o",
  async (input) => {
    issue.mockRejectedValueOnce(invalidSession);
    await expect(requestCode({}).mutateAsync({ data: input })).rejects.toBe(
      invalidSession,
    );
    expect(issue).toHaveBeenCalledTimes(1);
    expect(clearRejectedAccessToken).not.toHaveBeenCalled();
  },
);

it.each([
  invalidSession,
  Object.assign(new Error("Conflict error. Account already exists"), {
    status: 409,
  }),
  new TypeError("Failed to fetch"),
])(
  "keeps the existing session and does not retry failed confirmation for %s",
  async (error) => {
    register.mockRejectedValueOnce(error);
    await expect(action({}).mutateAsync({ data })).rejects.toBe(error);
    expect(register).toHaveBeenCalledTimes(1);
    expect(clearRejectedAccessToken).not.toHaveBeenCalled();
    expect(persistAuthenticationTokens).not.toHaveBeenCalled();
    expect(mockResetQueries).not.toHaveBeenCalled();
  },
);

it("stores the verified session and records only mutation metadata", async () => {
  register.mockResolvedValueOnce(tokens);
  await expect(action({}).mutateAsync({ data })).resolves.toEqual(tokens);
  expect(persistAuthenticationTokens).toHaveBeenCalledTimes(1);
  expect(persistAuthenticationTokens).toHaveBeenCalledWith(
    { jwt: tokens.jwt, sessionId: "event-id" },
    existing,
  );
  expect(mockResetQueries).toHaveBeenCalledTimes(1);
  expect(mockAddAction).toHaveBeenCalledWith({
    type: "mutation",
    name: "/api/rbac/subjects/authentication/email-and-password/registration",
    props: {},
    timestamp: expect.any(Number),
    requestId: "event-id",
  });
});

it("keeps the newer session if it changed while confirmation was pending", async () => {
  readTokens.mockReturnValueOnce(existing).mockReturnValueOnce({
    jwt: "other-access",
    revision: "other-revision",
  });
  register.mockResolvedValueOnce(tokens);
  await expect(action({}).mutateAsync({ data })).rejects.toMatchObject({
    name: "RegistrationSessionChangedError",
  });
  expect(persistAuthenticationTokens).not.toHaveBeenCalled();
  expect(mockResetQueries).not.toHaveBeenCalled();
});

it("does not apply credentials after the form aborts confirmation", async () => {
  const request = new AbortController();
  register.mockImplementationOnce(async () => {
    request.abort();
    return tokens;
  });
  await expect(
    action({}).mutateAsync({ data, options: { signal: request.signal } }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(persistAuthenticationTokens).not.toHaveBeenCalled();
  expect(mockResetQueries).not.toHaveBeenCalled();
});
