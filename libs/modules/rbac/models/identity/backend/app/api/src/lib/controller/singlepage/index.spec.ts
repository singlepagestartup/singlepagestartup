/**
 * BDD Suite: identity read responses.
 *
 * Given: an identity row holding a password hash, a salt and a reset code.
 * When: the row is returned through the REST find and find-by-id handlers.
 * Then: every caller receives only public columns.
 */

import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { Configuration } from "../../configuration";
import { Controller } from ".";
import { Repository } from "../../repository";
import { outputSchema } from "@sps/rbac/models/identity/backend/repository/database";

const identity = {
  id: "4858dd96-7a78-4282-8135-fc3be88442f0",
  createdAt: new Date("2026-05-10T00:46:04.443Z"),
  updatedAt: new Date("2026-05-10T00:46:04.443Z"),
  variant: "default",
  provider: "email_and_password",
  usage: "inbound",
  account: null,
  email: "operator@example.com",
  password: "bcrypt-hash",
  salt: "bcrypt-salt",
  code: "reset-code",
  emailVerifiedAt: new Date("2026-05-10T00:46:04.443Z"),
};

const publicIdentity = {
  id: identity.id,
  createdAt: identity.createdAt,
  updatedAt: identity.updatedAt,
  variant: identity.variant,
  provider: identity.provider,
  usage: identity.usage,
  account: identity.account,
  email: identity.email,
};

function createController() {
  const service = {
    find: jest.fn().mockResolvedValue([identity]),
    findById: jest.fn().mockResolvedValue(identity),
    create: jest.fn().mockResolvedValue(identity),
    update: jest.fn().mockResolvedValue(identity),
    repository: { configuration: new Configuration().getConfiguration() },
  } as any;

  return { controller: new Controller(service), service };
}

function createContext(props?: { privileged?: boolean; body?: unknown }) {
  return {
    var: { parsedQuery: {} },
    header: jest.fn(),
    req: {
      param: jest.fn().mockReturnValue(identity.id),
      parseBody: jest
        .fn()
        .mockResolvedValue({ data: JSON.stringify(props?.body ?? {}) }),
    },
    get: jest.fn((key: string) => {
      return key === RBAC_PRIVILEGED_CONTEXT_KEY
        ? Boolean(props?.privileged)
        : undefined;
    }),
    json: jest.fn((payload) => {
      return new Response(JSON.stringify(payload));
    }),
  } as any;
}

describe("Given: an identity row holding credentials", () => {
  /**
   * BDD Scenario
   * Given: an ordinary caller reads the identity collection.
   * When: the find handler answers.
   * Then: the password hash, the salt and the reset code are absent and every other column is kept.
   */
  it("When: the collection is read Then: omits the secret columns", async () => {
    const { controller } = createController();
    const context = createContext();

    await controller.find(context, jest.fn() as any);

    expect(context.json).toHaveBeenCalledWith({ data: [publicIdentity] });
    expect(context.header).toHaveBeenCalledWith(
      "X-SPS-SKIP-ACTION-LOGGER",
      "1",
    );
    expect(context.header).toHaveBeenCalledWith(
      "Cache-Control",
      "private, no-store",
    );
  });

  /**
   * BDD Scenario
   * Given: an ordinary caller reads one identity by id.
   * When: the find-by-id handler answers.
   * Then: the same columns are omitted.
   */
  it("When: one identity is read Then: omits the secret columns", async () => {
    const { controller } = createController();
    const context = createContext();

    await controller.findById(context, jest.fn() as any);

    expect(context.json).toHaveBeenCalledWith({ data: publicIdentity });
  });

  /**
   * BDD Scenario
   * Given: a request carrying the operator secret key.
   * When: the find handler answers.
   * Then: credentials remain private for operator requests.
   */
  it("When: the caller is privileged Then: omits the secret columns", async () => {
    const { controller } = createController();
    const context = createContext({ privileged: true });

    await controller.find(context, jest.fn() as any);

    expect(context.json).toHaveBeenCalledWith({ data: [publicIdentity] });
  });

  /**
   * BDD Scenario
   * Given: an ordinary caller creates or updates an identity.
   * When: the create and update handlers answer.
   * Then: their responses are filtered exactly like a read.
   */
  it.each([false, true])(
    "write responses omit credentials (operator=%s)",
    async (privileged) => {
      const { controller } = createController();
      const createContextInstance = createContext({
        body: { email: identity.email },
        privileged,
      });
      const updateContextInstance = createContext({
        body: { email: identity.email },
        privileged,
      });

      await controller.create(createContextInstance, jest.fn() as any);
      await controller.update(updateContextInstance, jest.fn() as any);

      expect(createContextInstance.json).toHaveBeenCalledWith(
        { data: publicIdentity },
        201,
      );
      expect(updateContextInstance.json).toHaveBeenCalledWith({
        data: publicIdentity,
      });
    },
  );
});

describe("generic Identity repository", () => {
  const credential = "synthetic-provider-credential";

  function setup() {
    const repository = new Repository(new Configuration());
    const select = jest.fn();
    repository.db = { select } as any;
    return { repository, select };
  }

  it.each(["password", "salt", "code"])(
    "rejects filters and sorting on %s before reading the database",
    async (column) => {
      const { repository, select } = setup();
      const params = {
        filters: {
          and: [{ column, method: "eq" as const, value: credential }],
        },
      };
      await expect(repository.find({ params })).rejects.toThrow(
        "Validation error",
      );
      await expect(repository.count({ params })).rejects.toThrow(
        "Validation error",
      );
      await expect(
        repository.find({
          params: { orderBy: { and: [{ column, method: "desc" }] } },
        }),
      ).rejects.toThrow("Validation error");
      await expect(repository.findByField(column, credential)).rejects.toThrow(
        "Validation error",
      );
      expect(select).not.toHaveBeenCalled();
    },
  );

  it("omits a malformed credential body from validation errors", async () => {
    const { controller, service } = createController();
    const context = createContext({ privileged: true });
    context.req.parseBody.mockResolvedValue({ data: credential });
    const error = await controller
      .create(context, jest.fn())
      .catch((cause) => cause);
    expect(error.message).toMatch("Invalid JSON in body");
    expect(JSON.stringify(error)).not.toContain(credential);
    expect(service.create).not.toHaveBeenCalled();
  });

  it("only requests public SQL columns, and removes provider keys from generic results", async () => {
    const { repository, select } = setup();
    const row = {
      ...identity,
      provider: "openai",
      usage: "outbound_api",
      password: credential,
      salt: null,
      code: null,
    };
    select.mockReturnValue({
      from: () => ({ where: () => ({ execute: async () => [row] }) }),
    });
    const [result] = await repository.findByField("id", row.id);
    expect(Object.keys(select.mock.calls[0][0]).sort()).toEqual(
      Object.keys(outputSchema.shape).sort(),
    );
    expect(result).toEqual(outputSchema.parse(row));
    expect(JSON.stringify(result)).not.toContain(credential);
  });

  it("never returns driver parameters or causes on a failed credential query", async () => {
    const { repository, select } = setup();
    select.mockImplementation(() => {
      throw new Error(credential, { cause: new Error(credential) });
    });
    const error = await repository
      .findByField("id", identity.id)
      .catch((cause) => cause);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).not.toContain(credential);
    expect(error.cause).toBeUndefined();
  });
});
