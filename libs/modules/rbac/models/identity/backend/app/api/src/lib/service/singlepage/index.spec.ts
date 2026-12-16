/**
 * BDD Suite: password registration and sign-in against stored identities.
 *
 * Given: identities stored with the providers that created them.
 * When: a password registration or a password sign-in arrives for an address.
 * Then: registration is refused when a provider that proves the address
 *       already holds it, and proceeds otherwise, storing a bcrypt hash (issue
 *       #280 interim guard); sign-in answers an unknown address, an identity
 *       without a salt and a wrong password with one error after one bcrypt
 *       round each, and returns the identity for the right password (issue
 *       #310).
 */

import bcrypt from "bcrypt";

const OPERATOR_SECRET = "operator-secret";

type IFilter = { column: string; method: string; value: unknown };
type IRow = Record<string, string>;

let mockRows: IRow[] = [];

const mockFind = jest.fn(
  async (props: { params: { filters: { and: IFilter[] } } }) => {
    return mockRows.filter((row) =>
      props.params.filters.and.every((filter) => {
        if (filter.method === "eq") {
          return row[filter.column] === filter.value;
        }

        if (filter.method === "inArray") {
          return (filter.value as unknown[]).includes(row[filter.column]);
        }

        throw new Error(`Unexpected filter method: ${filter.method}`);
      }),
    );
  },
);

const mockInsert = jest.fn(async (data: IRow) => ({
  ...data,
  id: "identity-new",
  createdAt: new Date(),
  updatedAt: new Date(),
  code: null,
}));

const mockUpdate = jest.fn(async (props: { id: string; data: IRow }) => {
  return { ...props.data, id: props.id };
});

jest.mock("@sps/rbac/models/identity/sdk/server", () => {
  return {
    api: {
      find: (props: any) => mockFind(props),
      update: (props: any) => mockUpdate(props),
    },
  };
});

jest.mock("@sps/shared-utils", () => {
  return {
    ...jest.requireActual("@sps/shared-utils"),
    RBAC_SECRET_KEY: "operator-secret",
    RBAC_JWT_SECRET: "jwt-secret",
  };
});

import { Service } from ".";

describe("one-time password reset codes", () => {
  it("stores a digest tied to the matched email and rejects that digest as a credential", async () => {
    const consume = jest.fn().mockResolvedValue({ id: "identity-owner" });
    const service = new Service({ consumeFirstByField: consume } as any);
    const code = await service.issuePasswordResetCode({
      id: "identity-owner",
      email: "owner@example.com",
    });
    expect(code).toEqual(expect.any(String));
    const digest = consume.mock.calls[0][2].code;
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toBe(code);
    expect(consume).toHaveBeenCalledWith(
      "id",
      "identity-owner",
      { code: digest },
      {
        and: [
          { column: "email", method: "eq", value: "owner@example.com" },
          { column: "provider", method: "eq", value: "email_and_password" },
        ],
      },
    );
    await expect(
      service.resetPassword({ code: digest, password: "next-password" }),
    ).rejects.toThrow("Invalid or expired");
    expect(consume).toHaveBeenCalledTimes(1);
  });

  it("accepts the issued link once and rejects changes to its expiry", async () => {
    let stored: string | null = null;
    const consume = jest.fn(async (_field, id, data, predicate) => {
      const expected = predicate.and.find(
        (filter: IFilter) => filter.column === "code",
      );
      if (expected && expected.value !== stored) {
        return null;
      }
      stored = data.code;
      return { id };
    });
    const service = new Service({
      consumeFirstByField: consume,
      passwordResetIdentity: async (code: string) =>
        code === stored ? { id: "owner" } : undefined,
    } as any);
    const code = await service.issuePasswordResetCode({
      id: "owner",
      email: "owner@example.com",
    });
    if (!code) {
      throw new Error("Expected an issued reset link");
    }
    const [expiry, token] = code.split(".");
    const password = "replacement-password";
    await expect(
      service.resetPassword({
        code: `${Number(expiry) + 1000}.${token}`,
        password,
      }),
    ).rejects.toThrow("Invalid or expired");
    await service.resetPassword({ code, password });
    await expect(service.resetPassword({ code, password })).rejects.toThrow(
      "Invalid or expired",
    );
  });

  it("rejects changes to an outgoing provider identity through generic CRUD", async () => {
    const repository = {
      findFirstByField: jest.fn().mockResolvedValue(null),
      updateFirstByField: jest.fn(),
    };
    const service = new Service(
      repository as unknown as ConstructorParameters<typeof Service>[0],
    );
    await expect(
      service.update({
        id: "provider",
        data: { email: "test@example.com" } as Parameters<
          Service["update"]
        >[0]["data"],
      }),
    ).resolves.toBeNull();
    expect(repository.updateFirstByField).not.toHaveBeenCalled();
  });

  it("clears an outstanding link when updating the recovery address", async () => {
    const id = "identity-owner";
    const data = { email: "new@example.com" };
    const updateFirstByField = jest.fn().mockResolvedValue({
      id,
      ...data,
      code: null,
    });
    const repository = {
      updateFirstByField,
      findFirstByField: jest.fn().mockResolvedValue({ id, usage: "inbound" }),
    } as unknown as ConstructorParameters<typeof Service>[0];
    const service = new Service(repository);
    await expect(
      service.update({
        id,
        data: data as Parameters<Service["update"]>[0]["data"],
      }),
    ).resolves.toEqual({ id, ...data, code: null });
    expect(updateFirstByField).toHaveBeenCalledWith("id", id, {
      ...data,
      code: null,
    });
  });

  it("rejects an expired link before reading or changing the identity", async () => {
    const service = new Service({} as any);
    const find = jest.fn();
    Object.assign(service, { find });
    const code = `${Date.now() - 1}.${"a".repeat(43)}`;
    await expect(
      service.resetPassword({ code, password: "next-password" }),
    ).rejects.toThrow("Invalid or expired");
    expect(find).not.toHaveBeenCalled();
  });
});

describe("owned password changes through the Identity service", () => {
  it("reads and writes through its service methods without HTTP and stores only a bcrypt hash", async () => {
    const salt = await bcrypt.genSalt(4);
    const identity = {
      id: "credential",
      provider: "email_and_password",
      salt,
      password: await bcrypt.hash("current-password", salt),
    };
    const passwordIdentity = jest.fn(async () => identity);
    const consumeFirstByField = jest
      .fn()
      .mockResolvedValue({ id: identity.id });
    const service = new Service({
      passwordIdentity,
      consumeFirstByField,
    } as any);
    const result = await service.changePassword({
      id: identity.id,
      data: { password: "current-password", newPassword: "next-password" },
    });
    expect(passwordIdentity).toHaveBeenCalledWith("id", identity.id);
    expect(consumeFirstByField).toHaveBeenCalledTimes(1);
    const [, , patch, condition] = consumeFirstByField.mock.calls[0];
    expect(condition.and).toContainEqual({
      column: "password",
      method: "eq",
      value: identity.password,
    });
    expect(await bcrypt.compare("next-password", patch.password)).toBe(true);
    expect(result).not.toHaveProperty("password");
  });

  it("rejects the wrong current password before writing", async () => {
    const salt = await bcrypt.genSalt(4);
    const update = jest.fn();
    const service = new Service({
      passwordIdentity: jest.fn(async () => ({
        id: "credential",
        salt,
        password: await bcrypt.hash("current-password", salt),
      })),
      consumeFirstByField: update,
    } as any);
    await expect(
      service.changePassword({
        id: "credential",
        data: { password: "wrong-password", newPassword: "next-password" },
      }),
    ).rejects.toThrow("Invalid credentials");
    expect(update).not.toHaveBeenCalled();
  });
});

it("returns the same authentication failure for an unknown login and a wrong password", async () => {
  const email = "sps-login@example.invalid";
  const salt = await bcrypt.genSalt(4);
  const login = () => signIn(email, "wrong-password");
  mockRows = [];
  await expect(login()).rejects.toThrow(
    /^Authentication error\. Invalid credentials$/,
  );
  mockRows = [
    {
      id: "test",
      email,
      provider: "email_and_password",
      salt,
      password: await bcrypt.hash("test-password", salt),
    },
  ];
  await expect(login()).rejects.toThrow(
    /^Authentication error\. Invalid credentials$/,
  );
});

function register(login: string, password = "correct horse battery") {
  return new Service({ insert: mockInsert } as any).emailAndPassowrd({
    data: { type: "registration", login, password },
  });
}

describe("Given: a password registration for an address", () => {
  beforeEach(() => {
    mockRows = [];
    mockFind.mockClear();
    mockInsert.mockClear();
  });

  /**
   * BDD Scenario
   * Given: a Google identity already holds the address.
   * When: a password registration arrives for it in another letter case.
   * Then: it is refused before any identity is created, and the lookup that
   *       refuses it carries the operator secret, because anonymous callers
   *       cannot read identities.
   */
  it("refuses the address a Google identity already holds", async () => {
    mockRows = [
      {
        id: "identity-google",
        email: "owner@example.com",
        provider: "oauth_google",
      },
    ];

    await expect(register("Owner@Example.com")).rejects.toThrow(
      "already used to sign in with another method",
    );

    expect(mockInsert).not.toHaveBeenCalled();

    const guardLookup = mockFind.mock.calls
      .map(([props]) => props as any)
      .find((props) =>
        props.params.filters.and.some(
          (filter: IFilter) => filter.method === "inArray",
        ),
      );

    expect(guardLookup?.options?.headers?.["X-RBAC-SECRET-KEY"]).toBe(
      OPERATOR_SECRET,
    );
  });

  /**
   * BDD Scenario
   * Given: only a Telegram identity carries the address.
   * When: a password registration arrives for it.
   * Then: it proceeds, because Telegram carries an address without proving it,
   *       and the stored password is a bcrypt hash of the one submitted.
   */
  it("registers an address that only a Telegram identity carries", async () => {
    mockRows = [
      {
        id: "identity-telegram",
        email: "owner@example.com",
        provider: "telegram",
      },
    ];

    const identity = await register("owner@example.com");

    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(identity).toMatchObject({
      email: "owner@example.com",
      provider: "email_and_password",
    });
    expect(identity).not.toHaveProperty("password");
    expect(identity).not.toHaveProperty("salt");
    expect(identity).not.toHaveProperty("code");
    expect(identity.createdAt).toBeInstanceOf(Date);
    expect(identity.updatedAt).toBeInstanceOf(Date);
    expect(
      await bcrypt.compare(
        "correct horse battery",
        mockInsert.mock.calls[0][0].password,
      ),
    ).toBe(true);
  });

  /**
   * BDD Scenario
   * Given: no identity holds the address.
   * When: a password registration arrives for it.
   * Then: the identity is created with the address in lower case.
   */
  it("registers an address no identity holds", async () => {
    const identity = await register("New@Example.com");

    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(identity).toMatchObject({
      email: "new@example.com",
      provider: "email_and_password",
    });
  });
});

function signIn(login: string, password: string) {
  const repository = {
    passwordIdentity: async (_field: string, email: string) =>
      mockRows.find(
        (row) => row.provider === "email_and_password" && row.email === email,
      ),
  };
  return new Service(repository as any).emailAndPassowrd({
    data: { type: "login", login, password },
  });
}

async function storeIdentity(props: { password: string; withSalt?: boolean }) {
  const salt = await bcrypt.genSalt(4);

  mockRows = [
    {
      id: "identity-owner",
      email: "owner@example.com",
      provider: "email_and_password",
      ...(props.withSalt === false ? {} : { salt }),
      password: await bcrypt.hash(props.password, salt),
    },
  ];
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }

  throw new Error("The sign-in was expected to be refused");
}

describe("Given: a password sign-in for an address", () => {
  beforeEach(() => {
    mockRows = [];
    mockFind.mockClear();
    mockUpdate.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  /**
   * BDD Scenario
   * Given: one password identity holds the address.
   * When: a sign-in arrives for an unknown address and another with a wrong
   *       password for the known one.
   * Then: both are refused with the same error.
   */
  it("refuses an unknown address and a wrong password with the same error", async () => {
    await storeIdentity({ password: "correct horse battery" });

    const unknown = await rejection(
      signIn("nobody@example.com", "correct horse battery"),
    );
    const wrong = await rejection(
      signIn("owner@example.com", "incorrect horse battery"),
    );

    expect(unknown).toBe("Authentication error. Invalid credentials");
    expect(wrong).toBe(unknown);
  });

  /**
   * BDD Scenario
   * Given: one password identity holds the address.
   * When: a sign-in arrives for an unknown address and another with a wrong
   *       password.
   * Then: each spends exactly one bcrypt round, so the time taken does not
   *       tell the two apart.
   */
  it("spends one bcrypt round for an unknown address as for a wrong password", async () => {
    await storeIdentity({ password: "correct horse battery" });

    const hash = jest.spyOn(bcrypt, "hash");

    await rejection(signIn("nobody@example.com", "correct horse battery"));

    expect(hash).toHaveBeenCalledTimes(1);

    await rejection(signIn("owner@example.com", "incorrect horse battery"));

    expect(hash).toHaveBeenCalledTimes(2);
  });

  /**
   * BDD Scenario
   * Given: a password identity stored without a salt.
   * When: a sign-in arrives for it.
   * Then: it is refused with the same error as an unknown address.
   */
  it("refuses an identity without a salt with the same error", async () => {
    await storeIdentity({ password: "correct horse battery", withSalt: false });

    await expect(
      signIn("owner@example.com", "correct horse battery"),
    ).rejects.toThrow("Authentication error. Invalid credentials");
  });

  /**
   * BDD Scenario
   * Given: one password identity holds the address.
   * When: a sign-in arrives with the right password in another letter case of
   *       the address.
   * Then: the identity is returned.
   */
  it("returns the identity for the right password", async () => {
    await storeIdentity({ password: "correct horse battery" });

    await expect(
      signIn("Owner@Example.com", "correct horse battery"),
    ).resolves.toMatchObject({ id: "identity-owner" });
  });
});
