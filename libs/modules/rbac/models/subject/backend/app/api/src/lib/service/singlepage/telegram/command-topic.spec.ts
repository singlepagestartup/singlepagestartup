jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  TELEGRAM_SERVICE_BOT_TOKEN: "test-token",
}));

import { Service } from "./command-topic";

function fixture() {
  const rows = new Map<
    string,
    { id: string; variant: string; payload: { scope: string } }
  >();
  const threads = new Map<
    string,
    { id: string; title: string; sourceSystemId: string }
  >();
  const action = {
    find: jest.fn(async ({ params }) => {
      const { value: scope } = params.filters.and.find(
        ({ column }: { column: string }) => column === "payload->>scope",
      )!;
      return [...rows.values()].filter((row) => row.payload.scope === scope);
    }),
    findById: jest.fn(async ({ id }) => rows.get(id)),
    create: jest.fn(async ({ data }) => {
      const created = { ...data, id: `action-${rows.size + 1}` };
      rows.set(created.id, created);
      return created;
    }),
    update: jest.fn(async ({ id, data }) =>
      rows.set(id, { ...rows.get(id)!, ...data }),
    ),
  };
  const thread = {
    find: jest.fn(async ({ params }) =>
      [...threads.values()].filter((row) =>
        params.filters.and.every(
          ({
            column,
            method,
            value,
          }: {
            column: string;
            method: string;
            value: string | string[];
          }) =>
            method === "inArray" && Array.isArray(value)
              ? value.includes(String(row[column]))
              : row[column] === value,
        ),
      ),
    ),
    findById: jest.fn(async ({ id }) => threads.get(id)),
    create: jest.fn(async ({ data }) => {
      const created = { ...data, id: `thread-${threads.size + 1}` };
      threads.set(created.id, created);
      return created;
    }),
  };
  const withLock = async <T>(_key: string, operation: () => Promise<T>) =>
    operation();
  const placements: {
    id: string;
    chatId: string;
    threadId: string;
    variant: string;
  }[] = [];
  const owner = {
    module: { action },
    protectedContent: { grants: jest.fn().mockResolvedValue({ links: [] }) },
    modules: {
      social: {
        thread,
        chat: {
          findById: jest.fn(async ({ id }) => ({
            id,
            variant: "telegram",
            sourceSystemId: "-123",
          })),
        },
        chatsToThreads: {
          find: jest.fn(async ({ params }) =>
            placements.filter((row) =>
              params.filters.and.every(
                ({
                  column,
                  value,
                }: {
                  column: keyof typeof row;
                  value: string;
                }) => row[column] === value,
              ),
            ),
          ),
          create: jest.fn(async ({ data }) => {
            const placement = { ...data, id: `placement-${placements.length}` };
            placements.push(placement);
            return placement;
          }),
        },
      },
    },
    repository: {
      withTelegramTopicLock: withLock,
      withChatSettingsLock: withLock,
    },
    socialModuleChatLifecycleAssertSubjectOwnsChat: jest.fn(),
    socialModuleChatLifecycleAssertThreadBelongsToChat: jest.fn(),
  };
  const service = new Service(owner as never);
  const input = {
    subjectId: "buyer",
    socialModuleChatId: "chat",
    title: "Help",
    update: {
      botId: "9",
      updateId: 30,
      messageDate: Math.floor(Date.now() / 1000),
    },
  };
  return { action, rows, thread, service, input };
}

afterEach(() => jest.restoreAllMocks());

it("creates one Telegram topic for the original update and gives another update its own thread", async () => {
  const f = fixture();
  const fetch = jest.spyOn(globalThis, "fetch").mockImplementation(async () => {
    expect([...f.rows.values()]).toContainEqual(
      expect.objectContaining({
        payload: expect.objectContaining({ status: "dispatching" }),
      }),
    );
    return Response.json({
      ok: true,
      result: {
        message_thread_id: 40 + f.action.create.mock.calls.length,
        name: "Help",
      },
    });
  });

  const first = await f.service.execute(f.input);
  await expect(f.service.execute(f.input)).resolves.toEqual(first);
  await expect(
    f.service.execute({ ...f.input, socialModuleChatId: "other" }),
  ).rejects.toThrow("belongs to another topic request");
  const next = await f.service.execute({
    ...f.input,
    update: { ...f.input.update, updateId: 31 },
  });

  expect(next.id).not.toBe(first.id);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(f.thread.create).toHaveBeenCalledTimes(2);
});

it.each([
  ["the connection is lost", new TypeError("connection lost")],
  ["Telegram returns HTTP 408", Response.json({ ok: false }, { status: 408 })],
])(
  "preserves an unknown outcome on replay after %s",
  async (_scenario, failure) => {
    const f = fixture();
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => {
        if (failure instanceof Error) {
          throw failure;
        }
        return failure;
      });

    await expect(f.service.execute(f.input)).rejects.toThrow(
      "needs reconciliation",
    );
    await expect(f.service.execute(f.input)).rejects.toThrow(
      "needs reconciliation",
    );

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(f.thread.create).not.toHaveBeenCalled();
    expect(f.action.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { payload: expect.objectContaining({ status: "unknown" }) },
      }),
    );
  },
);

it.each([401, 429])(
  "retries the same update after Telegram rejects it with HTTP %s",
  async (status) => {
    const f = fixture();
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status }))
      .mockResolvedValueOnce(
        Response.json({
          ok: true,
          result: { message_thread_id: 42, name: "Help" },
        }),
      );

    await expect(f.service.execute(f.input)).rejects.toThrow(String(status));
    await expect(f.service.execute(f.input)).resolves.toMatchObject({
      sourceSystemId: "42",
    });

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(f.thread.create).toHaveBeenCalledTimes(1);
  },
);

it("reuses Telegram's confirmed topic when SPS must retry recording the Social thread", async () => {
  const f = fixture();
  f.thread.create.mockRejectedValueOnce(new Error("temporary DB issue"));
  const fetch = jest.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({
      ok: true,
      result: { message_thread_id: 42, name: "Help" },
    }),
  );

  await expect(f.service.execute(f.input)).rejects.toThrow(
    "temporary DB issue",
  );
  await expect(f.service.execute(f.input)).resolves.toMatchObject({
    sourceSystemId: "42",
  });

  expect(fetch).toHaveBeenCalledTimes(1);
});
