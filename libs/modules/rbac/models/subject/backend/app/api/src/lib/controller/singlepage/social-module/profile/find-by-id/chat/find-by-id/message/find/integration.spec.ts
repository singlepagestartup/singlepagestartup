/**
 * BDD Suite: browsing a chat's attachment directory
 * Given two threads with messages and files
 * When a member browses a directory, timeline or individual attachment
 * Then each response is limited to the requested thread and the reader's access.
 */
import { randomUUID } from "node:crypto";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Hono } from "hono";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { route as threadRoute } from "@sps/social/models/thread/sdk/model";
import { route as chatThreadRoute } from "@sps/social/relations/chats-to-threads/sdk/model";
import { route as chatMessageRoute } from "@sps/social/relations/chats-to-messages/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { Table as ChatMessage } from "@sps/social/relations/chats-to-messages/backend/repository/database";
import { Table as Message } from "@sps/social/models/message/backend/repository/database";
import { Table as Placement } from "@sps/social/relations/threads-to-messages/backend/repository/database";
import { Table as Attachment } from "@sps/social/relations/messages-to-file-storage-module-files/backend/repository/database";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import { Handler } from "./index";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "fixture",
  RBAC_JWT_SECRET: "fixture",
}));
afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

interface IThreadFixture {
  read: (query?: string, thread?: string) => Promise<Response>;
  ids: string[];
  files: Map<string, { id: string; name: string }>;
  otherThread: string;
  subject: ReturnType<typeof configureSubjectRecordAccess>;
}

async function scenario(
  mode: "member" | "admin",
  run: (fixture: IThreadFixture) => Promise<void>,
) {
  const rollback = new Error("Discard conversation");
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { social } = subject.modules;
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const actor = await subject.create({ data: {} });
        const profile = await social.profile.create({ data: {} });
        const chat = await social.chat.create({
          data: { variant: mode === "member" ? "ai-chat" : "default" },
        });
        if (mode === "member") {
          await subject.module.subjectsToSocialModuleProfiles.create({
            data: { subjectId: actor.id, socialModuleProfileId: profile.id },
          });
          await social.profilesToChats.create({
            data: { profileId: profile.id, chatId: chat.id },
          });
        }
        const thread = await social.thread.create({ data: {} });
        const other = await social.thread.create({ data: {} });
        const chatThread = await social.chatsToThreads.create({
          data: { chatId: chat.id, threadId: thread.id },
        });
        const ids = Array.from({ length: 106 }, () => randomUUID()).sort();
        const placements = ids.map(() => randomUUID()).sort();
        await tx.insert(Message).values(
          ids.map((id, i) => ({
            id,
            description: "Private notes",
            createdAt: new Date(i === 0 ? 2000 : 1000),
          })),
        );
        await tx.insert(Placement).values(
          ids.map((messageId, i) => ({
            id: placements[i],
            messageId,
            threadId: i === 105 ? other.id : thread.id,
          })),
        );
        const chatMessages = await tx.insert(ChatMessage).values(
          ids.slice(0, 105).map((messageId) => ({ chatId: chat.id, messageId })),
        ).returning();
        const role = await subject.protectedContent.personalRoleId(actor.id);
        await subject.protectedContent.issueRecordPermissions([
          `${chatRoute}/${chat.id}`,
          `${threadRoute}/${thread.id}`,
          `${chatThreadRoute}/${chatThread.id}`,
          ...ids.slice(0, 105).map((messageId) => `${messageRoute}/${messageId}`),
          ...placements.slice(0, 105).map((id) => `${threadMessageRoute}/${id}`),
          ...chatMessages.map(({id}) => `${chatMessageRoute}/${id}`),
        ], [role]);
        const files = new Map(
          [0, 101, 104, 105].map((i) => [
            ids[i],
            { id: randomUUID(), name: "note-" + i + ".txt" },
          ]),
        );
        await tx.insert(File).values(
          Array.from(files.values(), ({ id, name }) => ({
            id,
            file: "/file-storage/static/" + id + ".txt",
            slug: "notes-" + id,
            adminTitle: name,
            mimeType: "text/plain",
            size: 5,
            extension: "txt",
          })),
        );
        await tx.insert(Attachment).values(
          Array.from(files, ([messageId, file]) => ({
            messageId,
            fileStorageModuleFileId: file.id,
          })),
        );
        const handler = new Handler(subject);
        const app = new Hono<{
          Variables: { parsedQuery: { populate?: string } };
        }>().get(
          "/:id/:socialModuleProfileId/:socialModuleChatId/:socialModuleThreadId",
          (c) => {
            c.set("parsedQuery", { populate: c.req.query("populate") });
            return handler.execute(c, undefined);
          },
        );
        const read = (query = "", threadId: string = thread.id) =>
          app.request(
            "/" +
              [actor.id, profile.id, chat.id, threadId].join("/") +
              "?" +
              query,
          );
        await run({
          read: async (...args) => read(...args),
          ids,
          files,
          otherThread: other.id,
          subject,
        });
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

it("lists all attachment references in date and ID order while a timeline page stays bounded", () =>
  scenario("member", async ({ read, ids, files, subject }) => {
    const storage = jest
      .spyOn(subject.modules.fileStorage.file, "readBytes")
      .mockResolvedValue(Buffer.alloc(0));
    const directory = await read("populate=attachment-index");
    expect(directory.status).toBe(200);
    expect(directory.headers.get("cache-control")).toBe("private, no-store");
    await expect(directory.json()).resolves.toEqual({
      data: [101, 104, 0].map((i) => ({
        id: ids[i],
        variant: "default",
        privateAttachments: [],
        publicAttachmentRefs: [files.get(ids[i])],
      })),
    });
    expect(storage).not.toHaveBeenCalled();
    const timeline = await read();
    expect(timeline.status).toBe(200);
    const { data } = (await timeline.json()) as { data: { id: string }[] };
    expect(new Set(data.map((row) => row.id)).size).toBe(100);
    expect(data.map((row) => row.id)).not.toContain(ids[105]);
  }));

it("refuses another thread and only resolves a file's message within this conversation", () =>
  scenario("member", async ({ read, ids, otherThread }) => {
    const invalid = await read("populate=attachment-index", otherThread);
    expect(invalid.status).toBe(400);
    await expect(invalid.text()).resolves.toContain("thread is not linked");
    const outside = await read("attachmentMessageId=" + ids[105]);
    expect(outside.status).toBe(200);
    await expect(outside.json()).resolves.toEqual({ data: [] });
    const own = await read("attachmentMessageId=" + ids[101]);
    expect(own.status).toBe(200);
    await expect(own.json()).resolves.toMatchObject({
      data: [{ id: ids[101] }],
    });
  }));

it("requires root permission for an administrator outside an ordinary chat", () =>
  scenario("admin", async ({ read, subject, ids }) => {
    jest
      .spyOn(subject, "socialModuleChatLifecycleIsSubjectAdmin")
      .mockResolvedValue(true);
    const root = jest
      .spyOn(subject.isAuthorizedService, "hasRootPermission")
      .mockResolvedValue(false);
    const query = "attachmentMessageId=" + ids[101];
    expect((await read(query)).status).toBe(404);
    root.mockResolvedValue(true);
    const allowed = await read(query);
    expect(allowed.status).toBe(200);
    await expect(allowed.json()).resolves.toMatchObject({
      data: [{ id: ids[101] }],
    });
  }));
