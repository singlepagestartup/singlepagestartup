/**
 * BDD Suite: Choosing an account for password sign-in.
 * Given: a guest session or an existing login.
 * When: the user registers or signs in.
 * Then: the operation returns tokens for the correct Subject.
 */
const mockIdentity = jest.fn();
const mockSubjectCreate = jest.fn();
const mockSubjectFind = jest.fn();
const mockLinkCreate = jest.fn();
const mockLinkFind = jest.fn();
const mockRoleCreate = jest.fn();
const mockVerify = jest.fn();
jest.mock(
  "../../../startup/authentication/email-and-password/registration-code",
  () => ({
    Service: class {
      verify = mockVerify;
    },
  }),
);
jest.mock("@sps/shared-utils", () => ({
  RBAC_SECRET_KEY: "test-secret",
  RBAC_JWT_SECRET: "test-jwt-secret",
  RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS: 3600,
  RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS: 7200,
}));
jest.mock("@sps/rbac/models/identity/sdk/server", () => ({
  api: { emailAndPassword: (props: any) => mockIdentity(props) },
}));
jest.mock("@sps/rbac/models/subject/sdk/server", () => ({
  api: {
    create: (props: any) => mockSubjectCreate(props),
    findById: (props: any) => mockSubjectFind(props),
  },
}));
jest.mock("@sps/rbac/relations/subjects-to-identities/sdk/server", () => ({
  api: {
    create: (props: any) => mockLinkCreate(props),
    find: (props: any) => mockLinkFind(props),
  },
}));
import { verify } from "hono/jwt";
import { Service } from "./index";

function registration(
  banks: string[] = [],
  existing: { workPayout: boolean }[] = [],
) {
  const create = jest.fn(async (_id: string, _input: unknown) => ({
    id: "wallet",
  }));
  const start = jest.fn();
  const subject = {
    repository: {
      withWalletLocks: async (_keys: string[], run: () => Promise<unknown>) =>
        run(),
      withAuthenticationLocks: async (
        _keys: string[],
        run: () => Promise<unknown>,
      ) => run(),
      withSubjectLock: async (_scope: unknown, run: () => Promise<unknown>) =>
        run(),
    },
    findById: mockSubjectFind,
    create: mockSubjectCreate,
    modules: {
      billing: {
        currency: {
          find: async () => [
            { id: "r", slug: "rub" },
            { id: "u", slug: "usd" },
            { id: "e", slug: "eur" },
            { id: "custom", slug: "cad", isDefault: true },
            { id: "internal", slug: "token" },
          ],
        },
      },
      ecommerce: {
        storesToProducts: { bank: { servicingStoreIds: async () => banks } },
      },
    },
    billingModuleWalletCreate: { execute: create },
    billingModuleWalletIdServicingStart: { execute: start },
    module: {
      subjectsToBillingModuleWallets: { accessible: async () => existing },
      identity: {
        emailIdentities: async () => [],
        preparePasswordRegistration: async () => ({}),
        createVerifiedPasswordIdentity: mockIdentity,
      },
      subjectsToIdentities: { find: mockLinkFind, create: mockLinkCreate },
      role: { find: async () => [{ id: "user-role" }] },
      subjectsToRoles: { find: async () => [], create: mockRoleCreate },
    },
  };
  return Object.assign(new Service(subject.repository as any, subject as any), {
    createWallet: create,
    startServicing: start,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIdentity.mockResolvedValue({ id: "identity" });
  mockSubjectCreate.mockResolvedValue({
    id: "new-account",
    variant: "default",
  });
  mockSubjectFind.mockImplementation(async ({ id }) => ({
    id,
    variant: "default",
  }));
  mockLinkFind.mockImplementation(async ({ params }) =>
    params.filters.and[0].column === "subjectId"
      ? []
      : [
          {
            subjectId:
              mockLinkCreate.mock.calls[0]?.[0].data.subjectId ??
              "existing-account",
          },
        ],
  );
});

it.each([[], ["bank"], ["first", "second"]].map((banks) => ({ banks })))(
  "opens the visitor’s own multicurrency account and chooses only an unambiguous bank ($banks)",
  async ({ banks }) => {
    const account = registration(banks);
    await account.execute({
      type: "registration",
      subjectId: "visitor",
      roles: [],
      data: {
        login: "buyer@example.com",
        password: "test-password",
        code: "123456",
        challengeId: "challenge",
      },
    });
    expect(account.createWallet).toHaveBeenCalledTimes(1);
    expect(account.createWallet).toHaveBeenCalledWith("visitor", {
      title: "Основной счёт",
      currencyIds: ["r", "u", "e", "custom"],
    });
    if (banks.length === 1) {
      expect(account.startServicing).toHaveBeenCalledWith("visitor", {
        bankId: banks[0],
        walletId: "wallet",
      });
    } else {
      expect(account.startServicing).not.toHaveBeenCalled();
    }
  },
);

it("preserves the visitor’s existing account and bank during registration", async () => {
  const account = registration(["bank"], [{ workPayout: false }]);
  await account.execute({
    type: "registration",
    subjectId: "visitor",
    roles: [],
    data: {
      login: "buyer@example.com",
      password: "test-password",
      code: "123456",
      challengeId: "challenge",
    },
  });
  expect(account.createWallet).not.toHaveBeenCalled();
  expect(account.startServicing).not.toHaveBeenCalled();
});

it("registers the current visitor Subject instead of creating a second Subject", async () => {
  const result = await registration().execute({
    type: "registration",
    subjectId: "visitor",
    roles: [],
    data: {
      login: "test@example.com",
      password: "test-password",
      code: "123456",
      challengeId: "challenge",
    },
  });
  expect(mockSubjectCreate).not.toHaveBeenCalled();
  expect(mockLinkCreate).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { subjectId: "visitor", identityId: "identity" },
    }),
  );
  expect(mockRoleCreate).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { subjectId: "visitor", roleId: "user-role" },
    }),
  );
  expect(
    (await verify(result.jwt, "test-jwt-secret", "HS256")).subject,
  ).toEqual(expect.objectContaining({ id: "visitor" }));
});

it("creates an account Subject when registration has no visitor session", async () => {
  await registration().execute({
    type: "registration",
    roles: [],
    data: {
      login: "test@example.com",
      password: "test-password",
      code: "123456",
      challengeId: "challenge",
    },
  });
  expect(mockSubjectCreate).toHaveBeenCalledTimes(1);
  expect(mockLinkCreate.mock.calls[0][0].data.subjectId).toBe("new-account");
});

it("rejects registration on an existing account before creating another Identity", async () => {
  mockLinkFind.mockResolvedValue([
    { subjectId: "account", identityId: "existing" },
  ]);
  await expect(
    registration().execute({
      type: "registration",
      subjectId: "account",
      roles: [],
      data: {
        login: "test@example.com",
        password: "test-password",
        code: "123456",
        challengeId: "challenge",
      },
    }),
  ).rejects.toThrow("already has an account");
  expect(mockIdentity).not.toHaveBeenCalled();
  expect(mockSubjectCreate).not.toHaveBeenCalled();
});

it("signs in to the existing account instead of using a caller's visitor Subject", async () => {
  const result = await registration().execute({
    type: "authentication",
    data: { login: "test@example.com", password: "test-password" },
  });
  expect(mockSubjectCreate).not.toHaveBeenCalled();
  expect(mockLinkCreate).not.toHaveBeenCalled();
  expect(
    (await verify(result.jwt, "test-jwt-secret", "HS256")).subject,
  ).toEqual(expect.objectContaining({ id: "existing-account" }));
});

it("cannot sign in when the Identity is linked only to an outbound connection", async () => {
  mockLinkFind.mockImplementation(async ({ params }) => {
    const inbound = params.filters.and.some(
      ({ column, method, value }) =>
        column === "variant" &&
        method === "notInArray" &&
        value.includes("provider-connection") &&
        value.includes("provider-connection-history"),
    );
    return inbound
      ? []
      : [
          {
            subjectId: "provider-owner",
            identityId: "identity",
            variant: "provider-connection",
          },
        ];
  });
  await expect(
    registration().execute({
      type: "authentication",
      data: { login: "test@example.com", password: "test-password" },
    }),
  ).rejects.toThrow(
    "No authentications subjects associated with this identity",
  );
  expect(mockSubjectFind).not.toHaveBeenCalled();
});

it("cannot use the legacy call to create an unverified password", async () => {
  await expect(
    registration().execute({
      type: "registration",
      roles: [],
      data: { login: "test@example.com", password: "test-password" },
    }),
  ).rejects.toThrow("verification code");
  expect(mockIdentity).not.toHaveBeenCalled();
  expect(mockSubjectCreate).not.toHaveBeenCalled();
});
it("leaves a visitor unchanged if code verification fails", async () => {
  mockVerify.mockRejectedValueOnce(new Error("expired"));
  await expect(
    registration().execute({
      type: "registration",
      subjectId: "visitor",
      roles: [],
      data: {
        login: "test@example.com",
        password: "test-password",
        code: "123456",
        challengeId: "challenge",
      },
    }),
  ).rejects.toThrow("expired");
  expect(mockIdentity).not.toHaveBeenCalled();
  expect(mockLinkCreate).not.toHaveBeenCalled();
  expect(mockRoleCreate).not.toHaveBeenCalled();
});
