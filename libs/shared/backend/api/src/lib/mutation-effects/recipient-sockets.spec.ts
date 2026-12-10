import { RecipientSockets } from "./recipient-sockets";

function cluster() {
  const handlers = new Set<(value: string) => void>();
  const bus = {
    listen: jest.fn(async (_: string, handler: (value: string) => void) => {
      handlers.add(handler);
    }),
    notify: jest.fn(async (_: string, value: string) => {
      for (const receive of handlers) receive(value);
    }),
  };
  return () => new RecipientSockets(() => bus, 10);
}

it("replays after subscription readiness and only once for a socket's current subject", async () => {
  const sockets = cluster()();
  const resume = jest.fn(async (_id: string) => {});
  const tab = { send: jest.fn() };
  const session = { id: "reader", expiresAt: Date.now() + 60_000 };
  sockets.configureSubscription(resume);
  sockets.ready(tab);
  await sockets.connect(tab, session);
  expect(resume).not.toHaveBeenCalled();
  sockets.ready(tab);
  await sockets.connect(tab, session);
  sockets.ready(tab);
  sockets.disconnect(tab);
  sockets.ready(tab);
  await sockets.connect(tab, { ...session, id: "another" });
  sockets.ready(tab);
  expect(resume.mock.calls).toEqual([["reader"], ["another"]]);
});

it("delivers only to connected tabs of the authorized recipient across API processes", async () => {
  const instance = cluster();
  const router = instance();
  const host = instance();
  const tab = { send: jest.fn() };
  const other = { send: jest.fn() };
  const frame = { slug: "chat-message" };
  const expiresAt = Date.now() + 60_000;
  await host.connect(tab, { id: "reader", expiresAt });
  await host.connect(other, { id: "other", expiresAt });
  expect(await router.send("reader", frame)).toBe(true);
  expect(tab.send).toHaveBeenCalledWith(JSON.stringify(frame));
  expect(other.send).not.toHaveBeenCalled();
  host.disconnect(tab);
  expect(await router.send("reader", frame)).toBe(false);
  expect(tab.send).toHaveBeenCalledTimes(1);
});

it("drops expired, closed and switched sessions without reporting an online delivery", async () => {
  const sockets = cluster()();
  const tab = { send: jest.fn() };
  await sockets.connect(tab, { id: "old", expiresAt: Date.now() - 1 });
  expect(await sockets.send("old", {})).toBe(false);
  await sockets.connect(tab, { id: "old", expiresAt: Date.now() + 60_000 });
  await sockets.connect(tab, { id: "new", expiresAt: Date.now() + 60_000 });
  expect(await sockets.send("old", {})).toBe(false);
  tab.send.mockImplementationOnce(() => {
    throw new Error("closed");
  });
  expect(await sockets.send("new", {})).toBe(false);
  expect(tab.send).toHaveBeenCalledTimes(1);
});

it("rechecks revocation and connection ownership before writing a private frame", async () => {
  const sockets = cluster()();
  const tab = { send: jest.fn() };
  const principal = { id: "reader", expiresAt: Date.now() + 60_000 };
  await sockets.connect(tab, { ...principal, isCurrent: async () => false });
  expect(await sockets.send("reader", {})).toBe(false);
  await sockets.connect(tab, {
    ...principal,
    isCurrent: async () => {
      sockets.disconnect(tab);
      return true;
    },
  });
  expect(await sockets.send("reader", {})).toBe(false);
  expect(tab.send).not.toHaveBeenCalled();
});

it.each(["listen", "notify"] as const)(
  "releases a delivery waiting on %s by its deadline",
  async (stalled) => {
    jest.useFakeTimers();
    try {
      let unblock!: () => void;
      const gate = new Promise<void>((resolve) => {
        unblock = resolve;
      });
      const bus = {
        listen: jest.fn(async () => {
          if (stalled === "listen") await gate;
        }),
        notify: jest.fn(async () => {
          if (stalled === "notify") await gate;
        }),
      };
      const sockets = new RecipientSockets(() => bus, 20);
      const result = sockets.send("reader", { slug: "chat-message" });
      await jest.advanceTimersByTimeAsync(21);
      await expect(result).resolves.toBe(false);
      unblock();
      await jest.advanceTimersByTimeAsync(0);
      expect(bus.notify).toHaveBeenCalledTimes(stalled === "listen" ? 0 : 1);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  },
);

it("keeps a late authorization check from writing after the sender released the transaction", async () => {
  let release!: () => void;
  const awaitingConnection = new Promise<void>((resolve) => {
    release = resolve;
  });
  const sockets = cluster()();
  const tab = { send: jest.fn() };
  await sockets.connect(tab, {
    id: "reader",
    expiresAt: Date.now() + 60_000,
    isCurrent: async () => {
      await awaitingConnection;
      return true;
    },
  });
  expect(await sockets.send("reader", {})).toBe(false);
  release();
  await new Promise((resolve) => setImmediate(resolve));
  expect(tab.send).not.toHaveBeenCalled();
});

it("checks presence across API nodes and keeps a person available until the last authorized tab closes", async () => {
  const instance = cluster();
  const api = instance(),
    first = instance(),
    second = instance();
  const a = { send: jest.fn() },
    b = { send: jest.fn() };
  const session = { id: "human", expiresAt: Date.now() + 60_000 };
  await first.connect(a, session);
  await second.connect(b, session);
  expect(await api.online(["human", "absent"])).toEqual(new Set(["human"]));
  expect(a.send).not.toHaveBeenCalled();
  expect(b.send).not.toHaveBeenCalled();
  first.disconnect(a);
  expect(await api.online(["human"])).toEqual(new Set(["human"]));
  second.disconnect(b);
  expect(await api.online(["human"])).toEqual(new Set());
  await first.connect(a, session);
  expect(await api.online(["human"])).toEqual(new Set(["human"]));
});
it("expires silent tabs for both presence and notifications and checks revocation before either effect", async () => {
  jest.useFakeTimers();
  try {
    const sockets = cluster()(),
      tab = { send: jest.fn() };
    const valid = jest.fn().mockResolvedValue(true);
    await sockets.connect(tab, {
      id: "human",
      expiresAt: Date.now() + 180_000,
      isCurrent: valid,
    });
    await jest.advanceTimersByTimeAsync(46000);
    const expired = sockets.online(["human"]);
    const message = sockets.send("human", { slug: "chat-message" });
    await jest.advanceTimersByTimeAsync(11);
    expect(await expired).toEqual(new Set());
    expect(await message).toBe(false);
    expect(tab.send).not.toHaveBeenCalled();
    sockets.confirm(tab);
    expect(await sockets.online(["human"])).toEqual(new Set(["human"]));
    valid.mockResolvedValue(false);
    const revoked = sockets.online(["human"]);
    await jest.advanceTimersByTimeAsync(11);
    expect(await revoked).toEqual(new Set());
  } finally {
    jest.useRealTimers();
  }
});
