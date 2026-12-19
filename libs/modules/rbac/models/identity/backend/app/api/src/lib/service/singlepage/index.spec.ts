/**
 * BDD Suite: Identity credentials.
 * Given: an existing Identity or a proposed sign-in method.
 * When: the caller creates, changes or recovers a password.
 * Then: credential changes follow the authorized flow and preserve ownership.
 */
import bcrypt from "bcrypt";

type IFilter = { column: string; method: string; value: unknown };
type IRow = Record<string, string>;

let mockRows: IRow[] = [];

jest.mock("@sps/shared-utils", () => {
  return {
    ...jest.requireActual("@sps/shared-utils"),
    RBAC_SECRET_KEY: "operator-secret",
    RBAC_JWT_SECRET: "jwt-secret",
  };
});

import { Service } from ".";
import { insertSchema } from "@sps/rbac/models/identity/backend/repository/database";

const resetCredential = {
  id: "identity-owner",
  password: "$2b$10$HIfoJ6CyMWMSYB2u739xduuMQna45GQA8JKmX0RCM5Wkwig7OyFc6",
  salt: "$2b$10$HIfoJ6CyMWMSYB2u739xdu",
};

describe("one-time password reset codes", () => {
  it("stores a digest tied to the matched email and rejects that digest as a credential", async () => {
    const consume = jest.fn().mockResolvedValue({ id: "identity-owner" });
    const service = new Service({
      consumeFirstByField: consume,
      findInboundCredential: async () => resetCredential,
    } as any);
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
          { column: "password", method: "eq", value: resetCredential.password },
          { column: "salt", method: "eq", value: resetCredential.salt },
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
      findInboundCredential: async ({
        field,
        value,
      }: {
        field: string;
        value: string;
      }) => {
        if (field === "id" || (field === "code" && value === stored)) {
          return resetCredential;
        }
        return undefined;
      },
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

  it("does not issue reset codes for an Identity without a password credential", async () => {
    const consumeFirstByField = jest.fn();
    const service = new Service({
      findInboundCredential: async () => ({
        id: "contact",
        password: null,
        salt: null,
      }),
      consumeFirstByField,
    } as any);

    await expect(
      service.issuePasswordResetCode({
        id: "contact",
        email: "contact@example.com",
      }),
    ).resolves.toBeNull();
    expect(consumeFirstByField).not.toHaveBeenCalled();
  });

  it("cannot set the first password by redeeming a reset code", async () => {
    const consumeFirstByField = jest.fn();
    const service = new Service({
      findInboundCredential: async () => ({
        id: "contact",
        password: null,
        salt: null,
      }),
      consumeFirstByField,
    } as any);

    await expect(
      service.resetPassword({
        code: resetCredential.salt,
        password: "next-password",
      }),
    ).rejects.toThrow("Invalid or expired");
    expect(consumeFirstByField).not.toHaveBeenCalled();
  });

  it("rejects an expired link before reading or changing the identity", async () => {
    const findInboundCredential = jest.fn();
    const service = new Service({ findInboundCredential } as any);
    const code = `${Date.now() - 1}.${"a".repeat(43)}`;
    await expect(
      service.resetPassword({ code, password: "next-password" }),
    ).rejects.toThrow("Invalid or expired");
    expect(findInboundCredential).not.toHaveBeenCalled();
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
    const findInboundCredential = jest.fn(async () => identity);
    const consumeFirstByField = jest
      .fn()
      .mockResolvedValue({ id: identity.id });
    const service = new Service({
      findInboundCredential,
      consumeFirstByField,
    } as any);
    const result = await service.changePassword({
      id: identity.id,
      data: { password: "current-password", newPassword: "next-password" },
    });
    expect(findInboundCredential).toHaveBeenCalledWith({
      provider: "email_and_password",
      field: "id",
      value: identity.id,
    });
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
      findInboundCredential: jest.fn(async () => ({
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

describe("Given: a request to create a password Identity", () => {
  it("refuses credential creation through the legacy Identity operation and generic writes", async () => {
    const insert = jest.fn();
    const updateFirstByField = jest.fn();
    const service = new Service({ insert, updateFirstByField } as any);
    const login = "owner@example.com";

    await expect(
      service.emailAndPassowrd({
        data: {
          type: "registration",
          login,
          password: "correct horse battery",
        },
      }),
    ).rejects.toThrow("Request a registration code");
    const data = { provider: "email_and_password", ...resetCredential };
    await expect(service.create({ data })).rejects.toThrow("Permission error");
    await expect(service.findOrCreate({ data })).rejects.toThrow(
      "Permission error",
    );
    await expect(service.update({ id: "credential", data })).rejects.toThrow(
      "Permission error",
    );
    expect(insert).not.toHaveBeenCalled();
    expect(updateFirstByField).not.toHaveBeenCalled();
  });

  it("rejects proof supplied through generic create, find-or-create or update", async () => {
    const service = new Service({} as any);
    const data = { email: "owner@example.com", emailVerifiedAt: new Date() };

    await expect(service.create({ data })).rejects.toThrow("Permission error");
    await expect(service.findOrCreate({ data })).rejects.toThrow(
      "Permission error",
    );
    await expect(service.update({ id: "credential", data })).rejects.toThrow(
      "Permission error",
    );
  });

  it("creates a normalized password Identity with a hash and proof through the verified operation", async () => {
    const insertIdentityWithEmailEvidence = jest.fn().mockResolvedValue({
      id: "credential",
      email: "owner@example.com",
      provider: "email_and_password",
    });
    const service = new Service({
      insertIdentityWithEmailEvidence,
      insertSchema,
    } as any);
    const password = "correct horse battery";
    const prepared = await service.preparePasswordRegistration({ password });
    const identity = await service.createVerifiedPasswordIdentity({
      email: " Owner@Example.COM ",
      ...prepared,
    });

    expect(insertIdentityWithEmailEvidence).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "email_and_password",
        email: "owner@example.com",
        password: prepared.passwordHash,
        salt: prepared.salt,
        emailVerifiedAt: expect.any(Date),
      }),
    );
    const [inserted] = insertIdentityWithEmailEvidence.mock.calls[0];
    expect(inserted.createdAt).toEqual(inserted.emailVerifiedAt);
    expect(await bcrypt.compare(password, prepared.passwordHash)).toBe(true);
    expect(identity).toEqual({
      id: "credential",
      email: "owner@example.com",
      provider: "email_and_password",
    });
  });
});

describe("email ownership evidence", () => {
  it("preserves evidence on a same-address edit and clears it with a real address change", async () => {
    const stored = {
      id: "identity",
      provider: "email_and_password",
      account: null,
      email: "owner@example.com",
      emailVerifiedAt: new Date("2026-01-01") as Date | null,
      code: "pending-reset" as string | null,
    };
    const service = new Service({
      inTransaction: (operation: () => Promise<unknown>) => operation(),
      findFirstByField: async () => ({ ...stored }),
      lockInboundBinding: async ({ email }: { email: string }) => ({
        ...stored,
        emailMatches: stored.email.toLowerCase() === email.toLowerCase(),
      }),
      updateFirstByField: async (
        _field: string,
        _id: string,
        data: Partial<typeof stored>,
      ) => {
        return Object.assign(stored, data);
      },
      updateEmailEvidence: async (
        _id: string,
        data: Partial<typeof stored>,
      ) => {
        return Object.assign(stored, data);
      },
    } as any);

    await service.update({
      id: stored.id,
      data: { email: "Owner@Example.com" },
    });
    expect(stored.emailVerifiedAt).toEqual(new Date("2026-01-01"));
    expect(stored.code).toBe("pending-reset");

    await service.update({
      id: stored.id,
      data: { email: "other@example.com" },
    });
    expect(stored).toMatchObject({
      email: "other@example.com",
      emailVerifiedAt: null,
      code: null,
    });
  });

  it("keeps existing Google evidence for the same address and clears it on a new unverified address", async () => {
    const date = new Date("2026-01-01");
    const stored = {
      email: "owner@example.com",
      emailVerifiedAt: date as Date | null,
    };
    const repository = {
      inTransaction: (operation: () => Promise<unknown>) => operation(),
      lockInboundBinding: async ({ email }: { email: string }) => ({
        provider: "oauth_google",
        account: "google-sub",
        emailVerifiedAt: stored.emailVerifiedAt,
        emailMatches: stored.email === email,
      }),
      updateEmailEvidence: async (_id: string, data: typeof stored) => {
        Object.assign(stored, data);
        return { id: "identity", email: stored.email };
      },
    };
    const service = new Service(repository as any);
    const input = {
      id: "identity",
      account: "google-sub",
      emailVerified: false,
    };

    await expect(
      service.updateGoogleSignInIdentity({
        ...input,
        email: " Owner@Example.com ",
      }),
    ).resolves.toEqual({ id: input.id, email: "owner@example.com" });
    expect(stored.emailVerifiedAt).toEqual(date);

    await service.updateGoogleSignInIdentity({
      ...input,
      email: "other@example.com",
    });
    expect(stored.emailVerifiedAt).toBeNull();
  });

  it("accepts only a complete verified password binding for the locked address", async () => {
    const valid = {
      provider: "email_and_password",
      emailMatches: true,
      emailVerifiedAt: new Date(),
      hasPassword: true,
      hasSalt: true,
    };
    const locked = jest.fn().mockResolvedValue(valid);
    const service = new Service({ lockInboundBinding: locked } as any);
    const binding = { id: "login", email: "owner@example.test" };
    expect(await service.lockVerifiedPasswordBinding(binding)).toBe(true);
    expect(locked).toHaveBeenCalledWith(binding);
    for (const row of [
      undefined,
      { ...valid, emailMatches: false },
      { ...valid, emailVerifiedAt: null },
      { ...valid, hasPassword: false },
      { ...valid, hasSalt: false },
      { ...valid, provider: "oauth_google" },
    ]) {
      locked.mockResolvedValueOnce(row);
      expect(await service.lockVerifiedPasswordBinding(binding)).toBe(false);
    }
  });

  it("rejects an old password address or an Identity without a password credential", async () => {
    const current = {
      provider: "email_and_password",
      emailMatches: false,
      hasPassword: true,
      hasSalt: true,
    };
    const updateEmailEvidence = jest.fn();
    const service = new Service({
      inTransaction: (operation: () => Promise<unknown>) => operation(),
      lockInboundBinding: async () => current,
      updateEmailEvidence,
    } as any);
    const input = {
      id: "identity",
      currentEmail: "owner@example.com",
      email: "other@example.com",
    };

    await expect(service.verifyPasswordIdentityEmail(input)).rejects.toThrow(
      "changed during verification",
    );
    current.emailMatches = true;
    current.hasSalt = false;
    await expect(service.verifyPasswordIdentityEmail(input)).rejects.toThrow(
      "changed during verification",
    );
    expect(updateEmailEvidence).not.toHaveBeenCalled();
  });
});

function signIn(login: string, password: string) {
  const repository = {
    findInboundCredential: async ({
      provider,
      value,
    }: {
      provider: string;
      value: string;
    }) =>
      mockRows.find((row) => row.provider === provider && row.email === value),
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
