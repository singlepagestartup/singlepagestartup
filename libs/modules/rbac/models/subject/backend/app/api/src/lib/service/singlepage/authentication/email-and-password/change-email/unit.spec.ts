/**
 * BDD Suite: Confirmation of a password address.
 * Given: an owner with a current mailbox.
 * When: the owner proves or replaces the address.
 * Then: only the authorized, verified address is saved.
 */
import { createHmac, randomUUID } from "node:crypto";
import { Service } from "./index";

interface IAction {
  id: string;
  payload: Record<string, string>;
  createdAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
}

interface IFilter {
  column: string;
  method: string;
  value?: string;
}

const mockActions = new Map<string, IAction>();
const mockSend = jest.fn();
const mockUpdate = jest.fn();
jest.mock("@sps/shared-utils", () => ({ RBAC_SECRET_KEY: "unit-test-secret" }));

function matches(row: IAction, filters: IFilter[]) {
  return filters.every(({ column, method, value }) => {
    const field = column.startsWith("payload->>")
      ? row.payload[column.slice("payload->>".length)]
      : row[column as keyof IAction];
    switch (method) {
      case "eq":
        return field === value;
      case "isNull":
        return field == null;
      case "isNotNull":
        return field != null;
      case "gt":
        return field instanceof Date && field.getTime() > Date.parse(value!);
      default:
        throw new Error(`Unexpected filter ${method}`);
    }
  });
}

const actions = {
  findById: async ({ id }: { id: string }) => mockActions.get(id) ?? null,
  find: async ({
    params,
  }: {
    params: { filters: { and: IFilter[] }; limit: number };
  }) =>
    [...mockActions.values()]
      .filter((row) => matches(row, params.filters.and))
      .sort((left, right) => +right.createdAt - +left.createdAt)
      .slice(0, params.limit),
  create: async ({
    data,
  }: {
    data: Omit<IAction, "id" | "consumedAt" | "createdAt"> & {
      createdAt?: Date;
    };
  }) => {
    const id = randomUUID();
    const row = {
      ...data,
      id,
      createdAt: data.createdAt ?? new Date(),
      consumedAt: null,
    };
    mockActions.set(id, row);
    return row;
  },
  consume: async ({
    id,
    data,
    filters,
  }: {
    id: string;
    data: Partial<IAction>;
    filters: { and: IFilter[] };
  }) => {
    const row = mockActions.get(id);
    if (!row || !matches(row, filters.and)) {
      return null;
    }
    Object.assign(row, data);
    return row;
  },
  delete: async ({ id }: { id: string }) => mockActions.delete(id),
};

function example(email = "old@example.com") {
  const identity = {
    id: "identity",
    email,
    provider: "email_and_password",
  };
  mockUpdate.mockImplementation(async ({ email }: any) =>
    Object.assign(identity, { email }),
  );
  const deps = {
    repository: {
      withAuthenticationLocks: async (
        _keys: string[],
        run: () => Promise<unknown>,
      ) => run(),
      withSubjectLock: async (_scope: unknown, run: () => Promise<unknown>) =>
        run(),
    },
    modules: {
      notification: { notification: { sendVerificationCode: mockSend } },
    },
    module: {
      action: actions,
      subjectsToIdentities: {
        find: jest.fn(async ({ params }: any) =>
          params.filters.and.every(
            ({ column, value }: { column: string; value: string }) =>
              ({
                subjectId: "owner",
                identityId: "identity",
                variant: "default",
              })[column] === value,
          )
            ? [
                {
                  subjectId: "owner",
                  identityId: "identity",
                  variant: "default",
                },
              ]
            : [],
        ),
      },
      identity: {
        findById: jest.fn(async () => identity),
        verifyPasswordIdentityEmail: mockUpdate,
        emailIdentities: jest.fn(async () => []),
        find: jest.fn(async () => []),
      },
    },
  };
  return { service: new Service(deps as any), identity };
}
beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse("2026-01-01T10:00:59.999Z") });
  mockActions.clear();
  jest.clearAllMocks();
  mockSend.mockResolvedValue({ sent: true });
});

afterEach(() => jest.useRealTimers());

it("changes the address only after a real delivery and both single-use email codes are verified", async () => {
  const { service, identity } = example();
  const first = await service.request({
    subjectId: "owner",
    identityId: "identity",
    data: { language: "ru" },
  });
  expect(mockSend.mock.calls[0][0]).toMatchObject({
    email: "old@example.com",
    language: "ru",
    expiresInMinutes: 10,
  });
  expect((first as any).code).toBeUndefined();
  const proof = await service.verify({
    subjectId: "owner",
    identityId: "identity",
    data: {
      challengeId: first.challengeId,
      code: mockSend.mock.calls[0][0].code,
    },
  });
  expect(proof.stage).toBe("current-verified");
  expect(mockUpdate).toHaveBeenCalledWith({
    id: identity.id,
    currentEmail: "old@example.com",
    email: "old@example.com",
  });
  const second = await service.request({
    subjectId: "owner",
    identityId: "identity",
    data: {
      email: "NEW@example.com",
      language: "en",
      verificationId: (proof as any).verificationId,
    },
  });
  expect(mockSend.mock.calls[1][0]).toMatchObject({
    email: "new@example.com",
    language: "en",
  });
  const result = await service.verify({
    subjectId: "owner",
    identityId: "identity",
    data: {
      challengeId: second.challengeId,
      code: mockSend.mock.calls[1][0].code,
    },
  });
  expect(result.stage).toBe("complete");
  expect(identity.email).toBe("new@example.com");
  await expect(
    service.verify({
      subjectId: "owner",
      identityId: "identity",
      data: {
        challengeId: second.challengeId,
        code: mockSend.mock.calls[1][0].code,
      },
    }),
  ).rejects.toThrow();
  expect(mockUpdate).toHaveBeenCalledTimes(2);
});

it("rejects a foreign Subject before sending mail or consuming a challenge", async () => {
  const { service } = example();
  await expect(
    service.request({ subjectId: "foreign", identityId: "identity", data: {} }),
  ).rejects.toThrow("does not belong");
  expect(mockSend).not.toHaveBeenCalled();
});

it("rejects a new address without proof of the current address", async () => {
  const { service } = example();
  await expect(
    service.request({
      subjectId: "owner",
      identityId: "identity",
      data: { email: "new@example.com" },
    }),
  ).rejects.toThrow("current email first");
  expect(mockSend).not.toHaveBeenCalled();
});

it("expires codes and consumes a failed code so it cannot be brute-forced", async () => {
  const { service } = example();
  const sent = await service.request({
    subjectId: "owner",
    identityId: "identity",
    data: {},
  });
  const code = mockSend.mock.calls[0][0].code;
  const incorrect = code === "111111" ? "222222" : "111111";
  await expect(
    service.verify({
      subjectId: "owner",
      identityId: "identity",
      data: { challengeId: sent.challengeId, code: incorrect },
    }),
  ).rejects.toThrow("incorrect");
  await expect(
    service.verify({
      subjectId: "owner",
      identityId: "identity",
      data: { challengeId: sent.challengeId, code },
    }),
  ).rejects.toThrow("expired");
  expect(mockUpdate).not.toHaveBeenCalled();
  mockActions.get(sent.challengeId)!.consumedAt = null;
  mockActions.get(sent.challengeId)!.expiresAt = new Date(0);
  await expect(
    service.verify({
      subjectId: "owner",
      identityId: "identity",
      data: { challengeId: sent.challengeId, code },
    }),
  ).rejects.toThrow("expired");
});

it("limits sends and rolls back a challenge if delivery fails", async () => {
  const { service } = example();
  mockSend.mockRejectedValueOnce(new Error("Delivery unavailable"));
  await expect(
    service.request({ subjectId: "owner", identityId: "identity", data: {} }),
  ).rejects.toThrow("could not be sent");
  expect(mockActions.size).toBe(0);
  await service.request({
    subjectId: "owner",
    identityId: "identity",
    data: {},
  });
  await expect(
    service.request({ subjectId: "owner", identityId: "identity", data: {} }),
  ).rejects.toThrow("Wait one minute");
});

it("uses the stored ID only after delivery and binds proof to the saved canonical address", async () => {
  const { service, identity } = example("Old@Example.com");
  mockSend.mockImplementationOnce(async ({ email, code }) => {
    const [pending] = mockActions.values();
    expect(pending.payload.codeHash).toBeUndefined();
    await expect(
      service.verify({
        subjectId: "owner",
        identityId: identity.id,
        data: { challengeId: pending.id, code },
      }),
    ).rejects.toThrow("expired");
    expect(email).toBe("old@example.com");
    return { sent: true };
  });
  const challenge = await service.request({
    subjectId: "owner",
    identityId: identity.id,
    data: {},
  });
  const code = mockSend.mock.calls[0][0].code;
  const stored = mockActions.get(challenge.challengeId)!;
  const digest = createHmac("sha256", "unit-test-secret")
    .update(`${stored.id}:${code}`)
    .digest("hex");
  expect(stored.payload).toHaveProperty("codeHash", digest);
  expect(stored.payload).not.toHaveProperty("code");

  const result = await service.verify({
    subjectId: "owner",
    identityId: identity.id,
    data: { challengeId: stored.id, code },
  });
  expect(identity.email).toBe("old@example.com");
  expect(result.stage).toBe("current-verified");
  expect(mockActions.get(result.verificationId!)?.payload.currentEmail).toBe(
    identity.email,
  );
  expect(stored.payload).not.toHaveProperty("codeHash");
});

it("limits sends across a clock-minute boundary even after the code is consumed", async () => {
  const { service, identity } = example();
  const request = { subjectId: "owner", identityId: identity.id, data: {} };
  const { challengeId } = await service.request(request);
  await service.verify({
    ...request,
    data: { challengeId, code: mockSend.mock.calls[0][0].code },
  });
  jest.advanceTimersByTime(1);
  await expect(service.request(request)).rejects.toThrow("Wait one minute");
  jest.advanceTimersByTime(59_999);
  await expect(service.request(request)).resolves.toHaveProperty("challengeId");
  expect(mockSend).toHaveBeenCalledTimes(2);
});

it("still accepts an unexpired challenge whose old hash used the proposed ID", async () => {
  const { service, identity } = example();
  const now = new Date();
  const previousMinute = Math.floor(now.getTime() / 60_000) - 1;
  const oldDigest = createHmac("sha256", "unit-test-secret")
    .update(`owner:${identity.id}:current:${previousMinute}`)
    .digest("hex");
  const proposedId = `${oldDigest.slice(0, 8)}-${oldDigest.slice(8, 12)}-4${oldDigest.slice(13, 16)}-a${oldDigest.slice(17, 20)}-${oldDigest.slice(20, 32)}`;
  const code = "123456";
  const codeHash = createHmac("sha256", "unit-test-secret")
    .update(`${proposedId}:${code}`)
    .digest("hex");
  const row = await actions.create({
    data: {
      createdAt: now,
      expiresAt: new Date(now.getTime() + 600_000),
      payload: {
        type: "email-change-code",
        subjectId: "owner",
        identityId: identity.id,
        currentEmail: identity.email,
        email: identity.email,
        codeHash,
      },
    },
  });
  await expect(
    service.verify({
      subjectId: "owner",
      identityId: identity.id,
      data: { challengeId: row.id, code },
    }),
  ).resolves.toMatchObject({ stage: "current-verified" });
});

it("will not reuse the address proof if another flow consumed it after the send", async () => {
  const { service, identity } = example();
  const owner = { subjectId: "owner", identityId: identity.id };
  const current = await service.request({ ...owner, data: {} });
  const verified = await service.verify({
    ...owner,
    data: {
      challengeId: current.challengeId,
      code: mockSend.mock.calls[0][0].code,
    },
  });
  const verificationId = verified.verificationId!;
  const next = await service.request({
    ...owner,
    data: { email: "new@example.com", verificationId },
  });
  mockActions.get(verificationId)!.consumedAt = new Date();
  await expect(
    service.verify({
      ...owner,
      data: {
        challengeId: next.challengeId,
        code: mockSend.mock.calls[1][0].code,
      },
    }),
  ).rejects.toThrow("expired");
  expect(identity.email).toBe("old@example.com");
  expect(mockUpdate).toHaveBeenCalledTimes(1);
});
