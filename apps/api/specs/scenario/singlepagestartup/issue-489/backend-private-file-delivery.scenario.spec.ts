import { createHash, randomUUID } from "node:crypto";
import { and, eq, exists } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { PrivateDirectory } from "@sps/providers-file-storage";
import { Provider as KvProvider } from "@sps/providers-kv";
import { FILE_STORAGE_FOLDER, KV_PROVIDER } from "@sps/shared-utils";
import {
  createAppAssembly,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as BroadcastMessage } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as BroadcastChannel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as BroadcastDelivery } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as FileRecord } from "@sps/file-storage/models/file/backend/repository/database";
import { api as fileApi } from "@sps/file-storage/models/file/sdk/server";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table as SocialMessage } from "@sps/social/models/message/backend/repository/database";
import { getApiUrl, getRequiredEnv } from "../issue-152/test-utils/env";

interface IRecordService {
  findById(input: { id: string }): Promise<unknown>;
  delete(input: { id: string }): Promise<unknown>;
}

interface IChatPost {
  id: string;
  attachments: unknown[];
  privateAttachments: Array<{
    id: string;
    name: string;
    mimeType: string;
    source: string;
  }>;
}

const filesRoute = "/api/file-storage/files";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const digest = createHash("sha256").update(png).digest("hex");
const cleanups: (() => Promise<void>)[] = [];

function operatorHeaders() {
  return { "X-RBAC-SECRET-KEY": getRequiredEnv("RBAC_SECRET_KEY") };
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function tokenFor(subjectId: string, lifetimeInSeconds = 600) {
  return signJwt(
    { subjectId, type: "access", lifetimeInSeconds },
    getRequiredEnv("RBAC_JWT_SECRET"),
  );
}

function contentPath(fileId: string, subjectId = "me") {
  return `/api/rbac/subjects/${subjectId}/file-storage-module/files/${fileId}/content`;
}

function request(path: string, init?: RequestInit) {
  return fetch(getApiUrl() + path, init);
}

function only(column: string, value: string): FindServiceProps {
  return { params: { filters: { and: [{ column, method: "eq", value }] } } };
}

async function removeRow(service: IRecordService, id: string) {
  if (await service.findById({ id })) {
    await service.delete({ id });
  }
  expect(await service.findById({ id })).toBeFalsy();
}

function trackRow<T extends { id: string }>(service: IRecordService, row: T) {
  cleanups.push(() => removeRow(service, row.id));
  return row;
}

async function expectStatus(path: string, status: number, init?: RequestInit) {
  const response = await request(path, init);
  const body = await response.text();
  expect({ path, status: response.status }).toEqual({ path, status });
  return { body, headers: response.headers };
}

async function expectBytes(path: string, init?: RequestInit) {
  const response = await request(path, init);
  const bytes = Buffer.from(await response.arrayBuffer());
  expect({ path, status: response.status }).toEqual({ path, status: 200 });
  expect(response.headers.get("content-type")).toBe("image/png");
  expect(response.headers.get("content-length")).toBe(String(png.length));
  expect(bytes).toEqual(init?.method === "HEAD" ? Buffer.alloc(0) : png);
  return response.headers;
}

async function expectPrivate(
  path: string,
  headers: HeadersInit,
  method: "GET" | "HEAD" = "GET",
) {
  const responseHeaders = await expectBytes(path, { method, headers });
  expect(responseHeaders.get("cache-control")).toBe("private, no-store");
  expect(responseHeaders.get("x-content-type-options")).toBe("nosniff");
  expect(responseHeaders.get("accept-ranges")).toBe("bytes");
}

async function expectPrivateDenial(
  path: string,
  status: 401 | 404,
  headers?: HeadersInit,
  method = "GET",
) {
  const result = await expectStatus(path, status, { method, headers });
  expect(result.headers.get("cache-control")).toBe("private, no-store");
  expect(result.headers.get("content-disposition")).toBe(null);
  expect(result.headers.get("content-range")).toBe(null);
  expect(result.headers.get("content-type")).not.toBe("image/png");
}

function fixtures() {
  const subject = createService(createAppAssembly());
  subject.configureRoleRevocation();
  const { identity, role, subjectsToIdentities, subjectsToRoles } =
    subject.module;
  const { permission, rolesToPermissions } = role.module;
  const files = subject.modules.fileStorage.file;

  const actor = async (label: string, variant = "default") => {
    const slug = `issue-489-${label}-${randomUUID()}`;
    const account = trackRow(
      subject,
      await subject.create({ data: { slug, variant } }),
    );
    if (variant === "default") {
      const address = trackRow(
        identity,
        await identity.create({ data: { email: `${slug}@example.test` } }),
      );
      trackRow(
        subjectsToIdentities,
        await subjectsToIdentities.create({
          data: { subjectId: account.id, identityId: address.id },
        }),
      );
    }
    return { id: account.id, headers: bearer(await tokenFor(account.id)) };
  };

  const newRole = async () => {
    const slug = `issue-489-${randomUUID()}`;
    return trackRow(role, await role.create({ data: { slug, title: slug } }));
  };

  const assignRole = async (subjectId: string, roleId: string) =>
    trackRow(
      subjectsToRoles,
      await subjectsToRoles.create({ data: { subjectId, roleId } }),
    );

  const grant = async (method: string, path: string, roleId: string) => {
    const match = trackRow(
      permission,
      await permission.create({ data: { path, type: "HTTP", method } }),
    );
    return trackRow(
      rolesToPermissions,
      await rolesToPermissions.create({
        data: { permissionId: match.id, roleId },
      }),
    );
  };

  const uploadFixture = () => {
    const name = `issue-489-${randomUUID()}.png`;
    const rows = () =>
      getDrizzle({})
        .select({
          id: FileRecord.id,
          storedPath: FileRecord.file,
          digest: FileRecord.privateDigest,
        })
        .from(FileRecord)
        .where(eq(FileRecord.adminTitle, name));
    cleanups.push(async () => {
      // The upload can commit before a failed HTTP response supplies its File ID.
      for (const { id, storedPath, digest: storedDigest } of await rows()) {
        if (storedDigest) {
          await files.privateContent.delete({ id });
          expect(await files.privateContent.metadataByIds([id])).toEqual([]);
          await expect(
            new PrivateDirectory().read(id, digest, png.length),
          ).rejects.toMatchObject({ code: "ENOENT" });
        } else {
          await expectStatus(`${filesRoute}/${id}`, 200, {
            method: "DELETE",
            headers: operatorHeaders(),
          });
          await expectStatus(`/public${storedPath}`, 404);
        }
      }
      expect(await rows()).toEqual([]);
    });
    return {
      name,
      file: new File([png], name, { type: "application/octet-stream" }),
    };
  };

  const protectedUpload = async () => {
    const { name, file } = uploadFixture();
    const created = await fileApi.createPrivate({
      host: getApiUrl(),
      data: { file },
      options: { headers: operatorHeaders() },
    });
    expect(created).toEqual({
      id: expect.any(String),
      name,
      mimeType: "image/png",
      size: png.length,
      variant: "protected",
      createdAt: expect.any(String),
    });
    expect(await files.privateContent.metadataByIds([created.id])).toEqual([
      expect.objectContaining({
        id: created.id,
        privateDigest: digest,
        variant: "protected",
      }),
    ]);
    return created;
  };

  return {
    subject,
    files,
    actor,
    newRole,
    assignRole,
    grant,
    uploadFixture,
    protectedUpload,
  };
}

afterEach(async () => {
  const failures: unknown[] = [];
  for (const cleanup of cleanups.splice(0).reverse()) {
    try {
      await cleanup();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    throw new AggregateError(failures, "Issue 489 fixture cleanup failed");
  }
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("serves one protected File UUID to two members and applies each role and method change on the next request", async () => {
  const {
    subject,
    actor,
    newRole,
    assignRole,
    grant,
    uploadFixture,
    protectedUpload,
  } = fixtures();
  const first = await actor("member-a");
  const second = await actor("member-b");
  const outsider = await actor("outsider");
  const guest = await actor("guest", "anonymous");
  const owner = await actor("owner");
  const sharedRole = await newRole();
  const otherRole = await newRole();
  const firstGrant = await assignRole(first.id, sharedRole.id);
  const secondGrant = await assignRole(second.id, sharedRole.id);
  await assignRole(guest.id, sharedRole.id);
  await assignRole(outsider.id, otherRole.id);

  const privateRoute = `${filesRoute}/private`;
  await grant("POST", privateRoute, sharedRole.id);
  for (const headers of [{}, first.headers]) {
    const { file } = uploadFixture();
    const form = new FormData();
    form.set("file", file);
    const denied = await request(privateRoute, {
      method: "POST",
      headers,
      body: form,
    });
    await denied.text();
    expect([401, 403]).toContain(denied.status);
  }

  const target = await protectedUpload();
  const other = await protectedUpload();
  const path = contentPath(target.id);
  await grant("GET", path, sharedRole.id);
  await grant("GET", contentPath(other.id), otherRole.id);
  for (const member of [first, second]) {
    await expectPrivate(path, member.headers);
    await expectPrivateDenial(path, 404, member.headers, "HEAD");
    await expectPrivateDenial(contentPath(other.id), 404, member.headers);
  }
  const headGrant = await grant("HEAD", path, sharedRole.id);
  await expectPrivate(path, first.headers, "HEAD");
  await expectPrivate(path, second.headers, "HEAD");
  await expectPrivate(contentPath(other.id), outsider.headers);
  await expectPrivateDenial(path, 404, outsider.headers);
  await expectPrivateDenial(path, 404, outsider.headers, "HEAD");
  await expectPrivateDenial(path, 401, guest.headers);
  await expectPrivateDenial(path, 401);
  await expectPrivateDenial(path, 401, { Authorization: "Bearer" });
  await expectPrivateDenial(path, 401, bearer("malformed-token"));
  await expectPrivateDenial(path, 401, bearer(await tokenFor(first.id, -60)));
  await expectPrivateDenial(contentPath(randomUUID()), 404, first.headers);

  for (const [range, start, end] of [
    ["bytes=0-7", 0, 7],
    ["bytes=8-", 8, png.length - 1],
    ["bytes=-4", png.length - 4, png.length - 1],
  ] as const) {
    const response = await request(path, {
      headers: { ...second.headers, Range: range },
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(response.status).toBe(206);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-range")).toBe(
      `bytes ${start}-${end}/${png.length}`,
    );
    expect(response.headers.get("content-length")).toBe(
      String(end - start + 1),
    );
    expect(bytes).toEqual(png.subarray(start, end + 1));
  }
  const unsatisfiable = await expectStatus(path, 416, {
    headers: { ...first.headers, Range: `bytes=${png.length}-` },
  });
  expect(unsatisfiable.headers.get("content-range")).toBe(
    `bytes */${png.length}`,
  );
  expect(unsatisfiable.headers.get("cache-control")).toBe("private, no-store");
  expect(unsatisfiable.body).toBe("");
  await expectPrivateDenial(path, 404, {
    ...outsider.headers,
    Range: "bytes=0-7",
  });

  const { rolesToPermissions } = subject.module.role.module;
  await removeRow(rolesToPermissions, headGrant.id);
  for (const member of [first, second]) {
    await expectPrivateDenial(path, 404, member.headers, "HEAD");
    await expectPrivate(path, member.headers);
  }
  trackRow(
    rolesToPermissions,
    await rolesToPermissions.create({
      data: { roleId: sharedRole.id, permissionId: headGrant.permissionId },
    }),
  );

  const { subjectsToRoles, subjectsToFileStorageModuleFiles } = subject.module;
  await removeRow(subjectsToRoles, firstGrant.id);
  await expectPrivateDenial(path, 404, first.headers);
  await expectPrivateDenial(path, 404, first.headers, "HEAD");
  await expectPrivate(path, second.headers);
  await expectPrivate(path, second.headers, "HEAD");
  await assignRole(first.id, sharedRole.id);
  await removeRow(subjectsToRoles, secondGrant.id);
  await expectPrivate(path, first.headers);
  await expectPrivate(path, first.headers, "HEAD");
  await expectPrivateDenial(path, 404, second.headers);
  await expectPrivateDenial(path, 404, second.headers, "HEAD");
  await assignRole(second.id, sharedRole.id);
  await expectPrivate(path, second.headers);
  await expectPrivate(path, second.headers, "HEAD");

  trackRow(
    subjectsToFileStorageModuleFiles,
    await subjectsToFileStorageModuleFiles.create({
      data: {
        subjectId: owner.id,
        fileStorageModuleFileId: target.id,
        variant: "owner",
      },
    }),
  );
  const oldPath = contentPath(target.id, owner.id);
  await expectPrivateDenial(path, 404, owner.headers);
  await expectPrivate(oldPath, owner.headers);
  await expectPrivate(oldPath, owner.headers, "HEAD");
  await expectPrivateDenial(oldPath, 401, first.headers);
  await expectPrivateDenial(
    contentPath(target.id, first.id),
    404,
    first.headers,
  );

  for (const key of [operatorHeaders(), first.headers]) {
    await expectStatus(`${filesRoute}/${target.id}`, 404, { headers: key });
    await expectStatus(`${filesRoute}/${target.id}/content`, 404, {
      headers: key,
    });
    await expectStatus(`${filesRoute}/${target.id}/content`, 404, {
      method: "HEAD",
      headers: key,
    });
  }
  await expectStatus(`/public/${FILE_STORAGE_FOLDER}/${target.id}`, 404);
  await expectStatus(`/public/private:${target.id}`, 404);
  expect(
    await fileApi.find({
      options: { headers: operatorHeaders() },
      params: only("id", target.id).params,
    }),
  ).toEqual([]);

  const { file, name } = uploadFixture();
  const publicFile = await fileApi.create({
    data: { file, adminTitle: name },
    options: { headers: operatorHeaders() },
  });
  expect(
    await fileApi.findById({
      id: publicFile.id,
      options: { headers: operatorHeaders() },
    }),
  ).toMatchObject({ id: publicFile.id, mimeType: "image/png" });
  await expectBytes(`${filesRoute}/${publicFile.id}/content`, {
    headers: operatorHeaders(),
  });
  await expectBytes(`/public${publicFile.file}`);
  await expectPrivateDenial(contentPath(publicFile.id), 404, first.headers);
  await subject.logout({
    token: first.headers.Authorization.slice("Bearer ".length),
  });
  await expectPrivateDenial(path, 401, first.headers);
  await expectPrivateDenial(path, 401, first.headers, "HEAD");
  await expectPrivate(path, second.headers);
});

it("stores a scoped Social message upload privately and checks current group membership on each request", async () => {
  const { subject, actor, newRole, assignRole, grant, uploadFixture } =
    fixtures();
  const { social, broadcast } = subject.modules;
  const author = await actor("chat-author");
  const reader = await actor("chat-reader");
  const outsider = await actor("chat-outsider");
  const chat = trackRow(
    social.chat,
    await social.chat.create({
      data: { slug: randomUUID(), variant: "default" },
    }),
  );
  const otherChat = trackRow(
    social.chat,
    await social.chat.create({
      data: { slug: randomUUID(), variant: "default" },
    }),
  );
  const thread = trackRow(
    social.thread,
    await social.thread.create({
      data: { slug: randomUUID(), variant: "default" },
    }),
  );
  trackRow(
    social.chatsToThreads,
    await social.chatsToThreads.create({
      data: { chatId: chat.id, threadId: thread.id },
    }),
  );
  const profileFor = async (subjectId: string) => {
    const profile = trackRow(
      social.profile,
      await social.profile.create({ data: { slug: randomUUID() } }),
    );
    const owners = subject.module.subjectsToSocialModuleProfiles;
    trackRow(
      owners,
      await owners.create({
        data: { socialModuleProfileId: profile.id, subjectId },
      }),
    );
    return profile.id;
  };
  const join = async (profileId: string, chatId: string) =>
    trackRow(
      social.profilesToChats,
      await social.profilesToChats.create({ data: { profileId, chatId } }),
    );
  const authorProfile = await profileFor(author.id);
  const readerProfile = await profileFor(reader.id);
  await join(authorProfile, chat.id);
  await join(await profileFor(outsider.id), otherChat.id);

  const postPath = `/api/rbac/subjects/${author.id}/social-module/profiles/${authorProfile}/chats/${chat.id}/threads/${thread.id}/messages`;
  const postingRole = await newRole();
  await grant("POST", postPath, postingRole.id);
  await assignRole(author.id, postingRole.id);
  const readerPath = `/api/rbac/subjects/${reader.id}/social-module/profiles/${readerProfile}/chats/${chat.id}`;
  const timeline = `${readerPath}/threads/${thread.id}/messages`;
  const readingRole = await newRole();
  await grant("GET", timeline, readingRole.id);
  await grant("GET", `${readerPath}/messages`, readingRole.id);
  await assignRole(reader.id, readingRole.id);

  const sourceSystemId = `issue-489-${randomUUID()}`;
  const { name, file } = uploadFixture();
  const deliveryChannel = only("slug", "rbac-social-message-delivery");
  const [existingChannel] = await broadcast.channel.find(deliveryChannel);
  cleanups.push(async () => {
    const [channel] = await broadcast.channel.find(deliveryChannel);
    const messages = await social.message.find(
      only("sourceSystemId", sourceSystemId),
    );
    for (const { id } of messages) {
      if (channel) {
        const filter = and(
          eq(BroadcastDelivery.channelId, channel.id),
          eq(BroadcastDelivery.deliveryKey, id),
        );
        const db = getDrizzle({});
        const rows = await db
          .select({ id: BroadcastDelivery.messageId })
          .from(BroadcastDelivery)
          .where(filter);
        for (const row of rows) {
          await db
            .delete(BroadcastMessage)
            .where(
              and(
                eq(BroadcastMessage.id, row.id),
                eq(BroadcastMessage.payload, id),
              ),
            );
          expect(
            await broadcast.channel.module.message.findPayloadById(row),
          ).toBe(null);
        }
        expect(await broadcast.channel.queue.states(channel.id, [id])).toEqual(
          [],
        );
        if (!existingChannel) {
          const removed = await db.transaction(async (tx) => {
            // PostgreSQL's default now() identifies rows from the same posting transaction.
            const [owned] = await tx
              .select({ id: BroadcastChannel.id })
              .from(BroadcastChannel)
              .where(
                and(
                  eq(BroadcastChannel.id, channel.id),
                  exists(
                    tx
                      .select({ id: SocialMessage.id })
                      .from(SocialMessage)
                      .where(
                        and(
                          eq(SocialMessage.id, id),
                          eq(
                            SocialMessage.createdAt,
                            BroadcastChannel.createdAt,
                          ),
                        ),
                      ),
                  ),
                ),
              )
              .for("update");
            const [linked] = await tx
              .select({ id: BroadcastDelivery.id })
              .from(BroadcastDelivery)
              .where(eq(BroadcastDelivery.channelId, channel.id))
              .limit(1);
            if (!owned || linked) return undefined;
            await tx
              .delete(BroadcastChannel)
              .where(eq(BroadcastChannel.id, owned.id));
            return owned;
          });
          if (removed)
            expect(await broadcast.channel.findById(removed)).toBeFalsy();
        }
      }
      await removeRow(social.message, id);
      const byMessage = only("messageId", id);
      expect(
        await Promise.all([
          social.chatsToMessages.find(byMessage),
          social.threadsToMessages.find(byMessage),
          social.profilesToMessages.find(byMessage),
          social.messagesToFileStorageModuleFiles.find(byMessage),
        ]),
      ).toEqual([[], [], [], []]);
    }
    expect(
      await social.message.find(only("sourceSystemId", sourceSystemId)),
    ).toEqual([]);
  });

  // At publication the author is the sole member, so no other account receives a notice.
  const form = new FormData();
  form.set(
    "data",
    JSON.stringify({ description: "Private group upload", sourceSystemId }),
  );
  form.append("files", file);
  const posted = await expectStatus(postPath, 200, {
    method: "POST",
    headers: author.headers,
    body: form,
  });
  const { data: message } = JSON.parse(posted.body) as { data: IChatPost };
  expect(message.attachments).toEqual([]);
  expect(message.privateAttachments).toEqual([
    { id: expect.any(String), name, mimeType: "image/png", source: "chat" },
  ]);
  const { id } = message.privateAttachments[0];
  expect(
    await social.messagesToFileStorageModuleFiles.find(
      only("messageId", message.id),
    ),
  ).toEqual([
    expect.objectContaining({
      fileStorageModuleFileId: id,
      variant: "chat-attachment",
    }),
  ]);
  const path = contentPath(id);
  const unrelatedRole = await newRole();
  await grant("GET", path, unrelatedRole.id);
  await assignRole(outsider.id, unrelatedRole.id);
  await expectPrivateDenial(path, 404, outsider.headers);
  await expectPrivate(path, author.headers);
  await expectPrivateDenial(path, 404, reader.headers);
  const membership = await join(readerProfile, chat.id);
  for (const route of [
    timeline,
    `${readerPath}/messages`,
    `${timeline}?populate=attachment-index`,
  ]) {
    const response = await expectStatus(route, 200, {
      headers: reader.headers,
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(JSON.parse(response.body).data).toEqual([
      expect.objectContaining({
        id: message.id,
        privateAttachments: message.privateAttachments,
      }),
    ]);
    expect(response.body).not.toContain(digest);
    expect(response.body).not.toContain(`private:${id}`);
  }
  await expectPrivate(path, reader.headers);
  await expectPrivate(path, reader.headers, "HEAD");
  await expectPrivateDenial(path, 404, outsider.headers);
  await expectPrivateDenial(path, 401);
  await expectPrivateDenial(contentPath(id, author.id), 404, author.headers);
  await expectStatus(`${filesRoute}/${id}`, 404, {
    headers: operatorHeaders(),
  });
  await expectStatus(`/public/${FILE_STORAGE_FOLDER}/${id}`, 404);

  await removeRow(social.profilesToChats, membership.id);
  const revoked = await request(timeline, { headers: reader.headers });
  expect([401, 403, 404]).toContain(revoked.status);
  expect(await revoked.text()).not.toContain(name);
  await expectPrivateDenial(path, 404, reader.headers);
  await expectPrivateDenial(path, 404, reader.headers, "HEAD");
  await expectPrivate(path, author.headers);
  await join(readerProfile, chat.id);
  await expectPrivate(path, reader.headers);
});
