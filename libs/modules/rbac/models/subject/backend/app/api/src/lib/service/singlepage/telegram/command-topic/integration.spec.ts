import { randomInt, randomUUID } from "node:crypto";
import { v5 } from "uuid";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { DATABASE_OPTIONS, KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Service } from "../../../startup/telegram/command-topic";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  TELEGRAM_SERVICE_BOT_TOKEN: "test-topic-integration",
}));

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("keeps one Topic Action and one Social thread for a replay of a confirmed Telegram topic", async () => {
  expect(["127.0.0.1", "localhost", "::1"]).toContain(DATABASE_OPTIONS.host);
  const db = getDrizzle({});
  const owner = configureSubjectRecordAccess(createAppAssembly());
  const replayOwner = configureSubjectRecordAccess(createAppAssembly());
  const social = owner.modules.social;
  const botId = String(randomInt(100000000, 900000000));
  const updateId = randomInt(100000000, 900000000);
  const scope = v5(`telegram-command-topic:${botId}:${updateId}`, v5.URL);
  const filter = {
    params: {
      filters: {
        and: [
          {
            column: "variant",
            method: "eq" as const,
            value: "telegram-command-topic",
          },
          { column: "payload->>scope", method: "eq" as const, value: scope },
        ],
      },
    },
  };
  const stop = new Error("Rollback Telegram topic fixture");
  const fetch = jest.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({
      ok: true,
      result: { message_thread_id: 42, name: "Help" },
    }),
  );

  try {
    await expect(
      db.transaction((tx) =>
        withConsistencyDatabase(tx, async () => {
          const subject = await owner.create({ data: {} });
          const profile = await social.profile.create({
            data: { slug: randomUUID() },
          });
          const chat = await social.chat.create({
            data: {
              slug: randomUUID(),
              variant: "telegram",
              sourceSystemId: `-${randomInt(100000000, 900000000)}`,
            },
          });
          await owner.module.subjectsToSocialModuleProfiles.create({
            data: {
              subjectId: subject.id,
              socialModuleProfileId: profile.id,
            },
          });
          await social.profilesToChats.create({
            data: { chatId: chat.id, profileId: profile.id },
          });
          const input = {
            subjectId: subject.id,
            socialModuleChatId: chat.id,
            title: "Help",
            update: {
              botId,
              updateId,
              messageDate: Math.floor(Date.now() / 1000),
            },
          };
          const first = await new Service(owner).execute(input);
          const replay = await new Service(replayOwner).execute(input);

          expect(first.sourceSystemId).toBe("42");
          expect(replay.id).toBe(first.id);
          expect(fetch).toHaveBeenCalledTimes(1);
          expect(await owner.module.action.find(filter)).toEqual([
            expect.objectContaining({
              payload: expect.objectContaining({
                status: "complete",
                socialModuleThreadId: first.id,
              }),
            }),
          ]);

          throw stop;
        }),
      ),
    ).rejects.toBe(stop);
    expect(await owner.module.action.find(filter)).toEqual([]);
  } finally {
    fetch.mockRestore();
  }
});
