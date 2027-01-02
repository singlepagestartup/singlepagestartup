/**
 * BDD Suite: Chat presence
 * Given an employee replying in a thread
 * When a tool takes longer than one lease or fails
 * Then the typing indicator stays active through the work and clears on exit.
 */
import { CHAT_TYPING_TTL_MS } from "@sps/social/models/action/sdk/model";
import { Service } from "./index";

it("projects a departed actor only through the selected authorized Action link", async () => {
  const profilePresentation = jest.fn(async ({ id }) => ({
    id,
    title: { en: "Former member" },
    subtitle: {},
    avatar: null,
  }));
  const service = new Service({
    modules: {
      social: {
        profilesToActions: {
          find: jest.fn(async () => [
            { actionId: "visible", profileId: "departed" },
            { actionId: "outside", profileId: "private-outside" },
          ]),
        },
        profile: { profilePresentation },
      },
    },
  } as any);
  const result = await service.enrich([{ id: "visible" }] as any);
  const [selected] = await service.enrich([
    {
      id: "visible",
      variant: "chat-button",
      payload: {
        input: { value: "private choice" },
        placement: "server receipt",
        label: "Order tea",
      },
    },
  ] as any);
  expect(selected.payload).toEqual({ label: "Order tea" });
  expect(profilePresentation).toHaveBeenCalledTimes(2);
  expect(profilePresentation).toHaveBeenCalledWith({ id: "departed" });
  expect(result[0].actorProfileIds).toEqual(["departed"]);
  expect(result[0].actorProfiles[0]).toEqual({
    id: "departed",
    title: { en: "Former member" },
    subtitle: {},
    avatar: null,
  });
});

it("renews the same lease and releases it after a failed tool call", async () => {
  jest.useFakeTimers();
  try {
    const service = new Service({} as never);
    const update = jest
      .spyOn(service, "setTyping")
      .mockResolvedValue(undefined);
    const actor = { chatId: "chat", threadId: "topic", profileId: "writer" };
    await expect(
      service.withTyping(actor, async () => {
        await jest.advanceTimersByTimeAsync(CHAT_TYPING_TTL_MS + 1);
        expect(update.mock.calls.length).toBeGreaterThan(1);
        expect(update.mock.calls.every(([input]) => input.active)).toBe(true);
        throw new Error("Tool unavailable");
      }),
    ).rejects.toThrow("Tool unavailable");
    const { sessionId } = update.mock.calls[0][0];
    expect(
      new Set(update.mock.calls.map(([input]) => input.sessionId)),
    ).toEqual(new Set([sessionId]));
    expect(update).toHaveBeenLastCalledWith({
      ...actor,
      sessionId,
      active: false,
    });
    const count = update.mock.calls.length;
    await jest.advanceTimersByTimeAsync(CHAT_TYPING_TTL_MS);
    expect(update).toHaveBeenCalledTimes(count);
  } finally {
    jest.useRealTimers();
  }
});

it("waits for the last refresh before clearing the lease and preserves the reply if cleanup fails", async () => {
  const service = new Service({} as never);
  const started = Promise.withResolvers<void>();
  const refreshed = Promise.withResolvers<void>();
  const update = jest
    .spyOn(service, "setTyping")
    .mockImplementation(async ({ active }) => {
      if (!active) throw new Error("Network error");
      started.resolve();
      await refreshed.promise;
    });
  const reply = service.withTyping(
    { chatId: "a", threadId: "b", profileId: "c" },
    async () => "done",
  );
  await started.promise;
  expect(update).toHaveBeenCalledTimes(1);
  refreshed.resolve();
  await expect(reply).resolves.toBe("done");
  expect(update).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: false }),
  );
});
