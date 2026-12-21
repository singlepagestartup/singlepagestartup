/**
 * BDD Scenario: a Telegram participant sends the same event to two API instances.
 * Given a Telegram chat whose participant has access to its message history.
 * When both processes receive the event, followed by changed input and a new event.
 * Then the original event keeps one placement and the new event gets its own.
 */
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { telegramFixture } from "./telegram-fixture";
import { concurrentRequests } from "./api";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("keeps one Social placement for the same Telegram event across API processes and accepts a new event with identical text", async () => {
  const fixture = await telegramFixture();
  try {
    const replies = await concurrentRequests([fixture.send(0), fixture.send(1)]);
    for (const reply of replies) {
      expect(reply).toMatchObject({
        status: expect.any(Number),
        id: expect.any(String),
        error: undefined,
      });
      expect([200, 201]).toContain(reply.status);
    }
    expect(replies[1].id).toBe(replies[0].id);
    expect((await fixture.send(1, 0, "Changed input")).status).toBe(409);
    expect(await fixture.counts()).toEqual({ chat: 1, thread: 1, author: 1 });
    const next = await fixture.send(0, 1);
    expect(next.id).toBeTruthy();
    expect(next.id).not.toBe(replies[0].id);
    expect(await fixture.counts()).toEqual({ chat: 2, thread: 2, author: 2 });
  } finally {
    await fixture.cleanup();
  }
});
