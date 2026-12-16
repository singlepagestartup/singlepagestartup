/**
 * BDD Suite: Single-use registration codes.
 * Given: a code request with an address and session context.
 * When: delivery or confirmation succeeds or fails.
 * Then: only a delivered code in the original context can be consumed once.
 */
import { randomUUID } from "node:crypto";
import { Service, type IRequestProps } from "./registration-code";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-registration-key",
}));

interface IActionRow {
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

function matches(row: IActionRow, filters: IFilter[]) {
  return filters.every(({ column, method, value }) => {
    const cell = column.startsWith("payload->>")
      ? row.payload[column.slice("payload->>".length)]
      : row[column as keyof IActionRow];
    switch (method) {
      case "eq":
        return cell === value;
      case "ne":
        return cell !== value;
      case "gt":
        return cell instanceof Date && cell.getTime() > Date.parse(value!);
      case "isNull":
        return cell == null;
      default:
        throw new Error(`Unsupported filter ${method}`);
    }
  });
}

function example() {
  const rows = new Map<string, IActionRow>();
  const send = jest.fn(async (_input: { email: string; code: string }) => ({
    sent: true,
  }));
  const action = {
    create: async ({ data }: { data: Omit<IActionRow, "consumedAt"> }) => {
      const row = { ...data, id: randomUUID(), consumedAt: null };
      rows.set(row.id, row);
      return row;
    },
    delete: async ({ id }: { id: string }) => rows.delete(id),
    findById: async ({ id }: { id: string }) => rows.get(id),
    find: async ({
      params,
    }: {
      params: { filters: { and: IFilter[] }; limit?: number };
    }) =>
      [...rows.values()]
        .filter((row) => matches(row, params.filters.and))
        .sort((left, right) => +right.createdAt - +left.createdAt)
        .slice(0, params.limit),
    consume: async ({
      id,
      data,
      filters,
    }: {
      id: string;
      data: Partial<IActionRow>;
      filters: { and: IFilter[] };
    }) => {
      const row = rows.get(id);
      if (!row || !matches(row, filters.and)) {
        return null;
      }
      Object.assign(row, data);
      return row;
    },
  };
  const service = new Service({
    repository: {
      withAuthenticationLocks: async <T>(
        _keys: string[],
        work: () => Promise<T>,
      ) => work(),
    },
    module: { action },
    modules: { notification: { notification: { sendVerificationCode: send } } },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  return { service, rows, send };
}

function guest(): IRequestProps {
  return { data: { login: "reader@example.com" } };
}

function deferred() {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { release, waiting };
}

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse("2026-01-01T10:00:00Z") });
});
afterEach(() => jest.useRealTimers());

it("activates a code only after delivery and clears its verification data on use", async () => {
  const { service, rows, send } = example();
  send.mockImplementationOnce(async ({ email, code }) => {
    const [row] = rows.values();
    expect(JSON.stringify(row)).not.toContain(email);
    await expect(
      service.verify({
        data: { login: email, challengeId: row.id, code },
      }),
    ).rejects.toThrow("Invalid or expired");
    return { sent: true };
  });
  const result = await service.request(guest());
  const { code } = send.mock.calls[0][0];
  expect(result).toEqual({
    challengeId: expect.any(String),
    expiresInSeconds: 600,
    retryAfterSeconds: 60,
  });
  const row = rows.get(result.challengeId)!;
  expect(row.payload).not.toHaveProperty("code");
  expect(row.payload).toHaveProperty(
    "codeHash",
    expect.stringMatching(/^[0-9a-f]{64}$/),
  );
  expect(row.payload).toHaveProperty(
    "contextHash",
    expect.stringMatching(/^[0-9a-f]{64}$/),
  );
  await service.verify({
    data: { ...guest().data, challengeId: result.challengeId, code },
  });
  expect(row.consumedAt).toBeInstanceOf(Date);
  expect(row.payload).not.toHaveProperty("codeHash");
  expect(row.payload).not.toHaveProperty("contextHash");
  await expect(
    service.verify({
      data: { ...guest().data, challengeId: result.challengeId, code },
    }),
  ).rejects.toThrow("Invalid or expired");
});

it("checks the normalized address, purpose, roles, Subject, and Google account before consumption", async () => {
  const { service, rows, send } = example();
  const request: IRequestProps = {
    subjectId: "owner",
    googleAccount: "google-account",
    roles: [{ slug: "member" }, { slug: "reader" }],
    data: {
      login: " Reader@Example.com ",
      purpose: "add-password",
      language: "ru",
    },
  };
  const { challengeId } = await service.request(request);
  expect(send.mock.calls[0][0]).toMatchObject({
    email: "reader@example.com",
    purpose: "add-password",
    language: "ru",
    expiresInMinutes: 10,
  });
  const { code } = send.mock.calls[0][0];
  const proof = { ...request, data: { ...request.data, challengeId, code } };
  for (const altered of [
    { ...proof, subjectId: "other" },
    { ...proof, googleAccount: "different" },
    { ...proof, roles: [{ slug: "admin" }] },
    { ...proof, data: { ...proof.data, login: "other@example.com" } },
    { ...proof, data: { ...proof.data, purpose: "registration" as const } },
  ]) {
    await expect(service.verify(altered)).rejects.toThrow("Invalid or expired");
    expect(rows.get(challengeId)?.consumedAt).toBeNull();
  }
  await expect(
    service.verify({
      ...proof,
      roles: [...request.roles!].reverse(),
      data: { ...proof.data, login: "reader@example.com" },
    }),
  ).resolves.toBeUndefined();
});

it("permits one well-formed attempt and keeps the address send limit after use", async () => {
  const { service, send } = example();
  const { challengeId } = await service.request(guest());
  const { code } = send.mock.calls[0][0];
  const input = { ...guest().data, challengeId, code };
  await expect(
    service.verify({ data: { ...input, code: "short" } }),
  ).rejects.toThrow("Invalid or expired");
  await expect(
    service.verify({
      data: { ...input, code: code === "123456" ? "654321" : "123456" },
    }),
  ).rejects.toThrow("Invalid or expired");
  await expect(service.verify({ data: input })).rejects.toThrow(
    "Invalid or expired",
  );
  await expect(
    service.request({
      ...guest(),
      subjectId: "another-session",
      data: { login: " READER@example.com " },
    }),
  ).rejects.toMatchObject({ status: 429, retryAfterSeconds: 60 });
  expect(send).toHaveBeenCalledTimes(1);
});

it("leaves the previous guest code usable after a failed resend and replaces it after delivery", async () => {
  const { service, rows, send } = example();
  const first = await service.request(guest());
  const previous = {
    data: { ...guest().data, previousChallengeId: first.challengeId },
  };
  jest.advanceTimersByTime(60_000);
  send.mockRejectedValueOnce(new Error("provider details"));
  await expect(service.request(previous)).rejects.toThrow("could not be sent");
  expect(rows.size).toBe(1);
  expect(rows.get(first.challengeId)?.consumedAt).toBeNull();

  const replacement = await service.request(previous);
  await expect(
    service.verify({
      data: {
        ...guest().data,
        challengeId: first.challengeId,
        code: send.mock.calls[0][0].code,
      },
    }),
  ).rejects.toThrow("Invalid or expired");
  await expect(
    service.verify({
      data: {
        ...guest().data,
        challengeId: replacement.challengeId,
        code: send.mock.calls[2][0].code,
      },
    }),
  ).resolves.toBeUndefined();
});

it("keeps an active code in another session when presented as the previous challenge", async () => {
  const { service, send } = example();
  const { challengeId } = await service.request(guest());
  jest.advanceTimersByTime(60_000);
  await service.request({
    subjectId: "other-session",
    data: { ...guest().data, previousChallengeId: challengeId },
  });
  await expect(
    service.verify({
      data: { ...guest().data, challengeId, code: send.mock.calls[0][0].code },
    }),
  ).resolves.toBeUndefined();
});

it("refuses a response from a superseded send and enforces expiry even while its row exists", async () => {
  const { service, rows, send } = example();
  const pending = deferred();
  const sent = deferred();
  send.mockImplementationOnce(async () => {
    sent.release();
    await pending.waiting;
    return { sent: true };
  });
  const lateRequest = service.request(guest());
  await sent.waiting;
  jest.advanceTimersByTime(60_000);
  const { challengeId } = await service.request(guest());
  pending.release();
  await expect(lateRequest).rejects.toThrow("request expired");
  jest.advanceTimersByTime(600_000);
  expect(rows.has(challengeId)).toBe(true);
  await expect(
    service.verify({
      data: { ...guest().data, challengeId, code: send.mock.calls[1][0].code },
    }),
  ).rejects.toThrow("Invalid or expired");
});
