import { createHash, randomUUID } from "node:crypto";
import { and, eq, exists, like, sql } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { PrivateDirectory } from "@sps/providers-file-storage";
import { Provider as KvProvider } from "@sps/providers-kv";
import { FILE_STORAGE_FOLDER, KV_PROVIDER } from "@sps/shared-utils";
import {
  createAppAssembly,
  type FindServiceProps,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as ArticleWidget } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { Table as Widget } from "@sps/website-builder/models/widget/backend/repository/database";
import {
  blogArticlePrivateWidgetsPath,
  type IArticlePrivateWidgets,
  protectedWidgetAdminPath,
} from "@sps/rbac/models/subject/sdk/model";
import { Table as BroadcastMessage } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as BroadcastChannel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as BroadcastDelivery } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as FileRecord } from "@sps/file-storage/models/file/backend/repository/database";
import { api as fileApi } from "@sps/file-storage/models/file/sdk/server";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/server";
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

  const uploadFixture = (cleanupLinks?: (id: string) => Promise<void>) => {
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
          // The File foreign key removes private placements. Public reads hide them even before cleanup.
          expect(
            await subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
              [id],
            ),
          ).toEqual([]);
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
    if (cleanupLinks) {
      cleanups.push(async () => {
        for (const { id } of await rows()) await cleanupLinks(id);
      });
    }
    return {
      name,
      file: new File([png], name, { type: "application/octet-stream" }),
      rows,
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

it("lets an active Blog administrator manage private files and exact read permissions for each lesson", async () => {
  const { subject, files, actor, newRole, assignRole, uploadFixture } =
    fixtures();
  const { role } = subject.module;
  const { permission, rolesToPermissions } = role.module;
  const { article, articlesToFileStorageModuleFiles: placements } =
    subject.modules.blog;
  const [adminRole] = await role.find(only("slug", "admin"));
  if (!adminRole)
    throw new Error("The connected database is missing the seeded admin role");

  const admin = await actor("blog-admin");
  const firstReader = await actor("lesson-one-reader");
  const secondReader = await actor("lesson-two-reader");
  await assignRole(admin.id, adminRole.id);
  const firstRole = await newRole();
  const secondRole = await newRole();
  await assignRole(firstReader.id, firstRole.id);
  await assignRole(secondReader.id, secondRole.id);

  const lesson = async () => {
    const slug = `issue-489-lesson-${randomUUID()}`;
    return trackRow(
      article,
      await article.create({
        data: {
          slug,
          adminTitle: slug,
          variant: "overview-with-private-content-default",
        },
      }),
    );
  };
  const first = await lesson();
  const second = await lesson();
  const host = getApiUrl();
  const adminRequest = { host, options: { headers: admin.headers } };
  const readerRequest = { host, options: { headers: firstReader.headers } };
  const operatorRequest = { host, options: { headers: operatorHeaders() } };
  const upload = (file: File, roleId: string, orderIndex: number) => ({
    action: "upload" as const,
    file,
    roleId,
    orderIndex,
  });
  const permissionsForFile = (fileId: string) =>
    permission.find({
      params: {
        filters: { and: [{ column: "path", method: "like", value: fileId }] },
      },
    });
  const expectStoredGrants = async (id: string, roleIds: string[]) => {
    const exact = await permissionsForFile(id);
    expect(
      exact
        .map(({ type, path, method }) => ({ type, path, method }))
        .sort((a, b) => a.method.localeCompare(b.method)),
    ).toEqual([
      { type: "HTTP", path: contentPath(id), method: "GET" },
      { type: "HTTP", path: contentPath(id), method: "HEAD" },
    ]);
    const expectedRoleIds = [...roleIds].sort();
    for (const entry of exact) {
      const saved = await rolesToPermissions.find(
        only("permissionId", entry.id),
      );
      expect(saved.map(({ roleId }) => roleId).sort()).toEqual(expectedRoleIds);
    }
  };
  const cleanupArticleFile = async (id: string) => {
    for (const entry of await permissionsForFile(id)) {
      const byPermission = only("permissionId", entry.id);
      for (const assignment of await rolesToPermissions.find(byPermission)) {
        await removeRow(rolesToPermissions, assignment.id);
      }
      await removeRow(permission, entry.id);
      expect(await rolesToPermissions.find(byPermission)).toEqual([]);
    }
    expect(await permissionsForFile(id)).toEqual([]);
  };

  const rejectedUpload = uploadFixture(cleanupArticleFile);
  await expect(
    subjectApi.blogArticlePrivateFiles({
      articleId: first.id,
      ...readerRequest,
    }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    subjectApi.blogArticlePrivateFileChange({
      articleId: first.id,
      data: upload(rejectedUpload.file, firstRole.id, 0),
      ...readerRequest,
    }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    subjectApi.blogArticlePrivateFiles({
      articleId: first.id,
      ...operatorRequest,
    }),
  ).rejects.toMatchObject({ status: 401 });
  await expect(
    subjectApi.blogArticlePrivateFileChange({
      articleId: first.id,
      data: upload(rejectedUpload.file, firstRole.id, 0),
      ...operatorRequest,
    }),
  ).rejects.toMatchObject({ status: 401 });
  expect(await rejectedUpload.rows()).toEqual([]);
  const { file: invalidFile, rows: invalidRows } =
    uploadFixture(cleanupArticleFile);
  const invalidOrder = upload(invalidFile, firstRole.id, -1);
  const clientSelectedPath = {
    ...upload(invalidFile, firstRole.id, 0),
    path: "/api/blog/articles",
  };
  for (const data of [invalidOrder, clientSelectedPath]) {
    await expect(
      subjectApi.blogArticlePrivateFileChange({
        articleId: first.id,
        data,
        ...adminRequest,
      }),
    ).rejects.toMatchObject({ status: 400 });
  }
  const unexpectedField = new FormData();
  unexpectedField.set(
    "data",
    JSON.stringify({ action: "upload", roleId: firstRole.id, orderIndex: 0 }),
  );
  unexpectedField.set("file", invalidFile);
  unexpectedField.set("path", "/api/blog/articles");
  await expectStatus(
    `/api/rbac/subjects/blog-module/articles/${first.id}/private-files`,
    400,
    {
      method: "POST",
      headers: admin.headers,
      body: unexpectedField,
    },
  );
  await expect(
    subjectApi.blogArticlePrivateFiles({
      articleId: "invalid-article-id",
      ...adminRequest,
    }),
  ).rejects.toMatchObject({ status: 400 });
  const nonexistentRole = randomUUID();
  await expect(
    subjectApi.blogArticlePrivateFileChange({
      articleId: first.id,
      data: upload(invalidFile, nonexistentRole, 0),
      ...adminRequest,
    }),
  ).rejects.toMatchObject({ status: 404 });
  expect(await invalidRows()).toEqual([]);
  await expect(
    subjectApi.blogArticlePrivateFiles({
      articleId: first.id,
      ...adminRequest,
    }),
  ).resolves.toEqual({ files: [] });
  await expect(
    subjectApi.blogArticlePrivateFiles({
      articleId: second.id,
      ...adminRequest,
    }),
  ).resolves.toEqual({ files: [] });

  const firstUpload = uploadFixture(cleanupArticleFile);
  const secondUpload = uploadFixture(cleanupArticleFile);
  const firstResult = await subjectApi.blogArticlePrivateFileChange({
    articleId: first.id,
    data: upload(firstUpload.file, firstRole.id, 2),
    ...adminRequest,
  });
  const secondResult = await subjectApi.blogArticlePrivateFileChange({
    articleId: second.id,
    data: upload(secondUpload.file, secondRole.id, 7),
    ...adminRequest,
  });
  const [firstFile] = firstResult.files;
  const [secondFile] = secondResult.files;
  expect(firstFile.id).not.toBe(secondFile.id);
  const roleMetadata = ({ id, title }: { id: string; title: string }) => ({
    id,
    title,
    methods: ["GET", "HEAD"],
  });
  for (const [savedLesson, result, id, orderIndex, name, readerRole] of [
    [first, firstResult, firstFile.id, 2, firstUpload.name, firstRole],
    [second, secondResult, secondFile.id, 7, secondUpload.name, secondRole],
  ] as const) {
    const safeMetadata = {
      files: [
        {
          id,
          name,
          mimeType: "image/png",
          orderIndex,
          roles: [roleMetadata(readerRole)],
        },
      ],
    };
    expect(result).toEqual(safeMetadata);
    await expect(
      subjectApi.blogArticlePrivateFiles({
        articleId: savedLesson.id,
        ...adminRequest,
      }),
    ).resolves.toEqual(safeMetadata);
    expect(await placements.find(only("articleId", savedLesson.id))).toEqual(
      [],
    );
    expect(await placements.privatePlacements(savedLesson.id)).toEqual([
      expect.objectContaining({
        fileStorageModuleFileId: id,
        orderIndex,
        variant: "private",
      }),
    ]);
    await expectStoredGrants(id, [readerRole.id]);
    await expectStatus(`${filesRoute}/${id}`, 404, {
      headers: operatorHeaders(),
    });
    await expectStatus(`${filesRoute}/${id}/content`, 404, {
      headers: operatorHeaders(),
    });
    await expectStatus(`/public/${FILE_STORAGE_FOLDER}/${id}`, 404);
    await expect(
      fileApi.find({
        params: only("id", id).params,
        options: { headers: operatorHeaders() },
      }),
    ).resolves.toEqual([]);
  }

  const firstPath = contentPath(firstFile.id);
  const secondPath = contentPath(secondFile.id);
  for (const method of ["GET", "HEAD"] as const) {
    await expectPrivate(firstPath, firstReader.headers, method);
    await expectPrivate(secondPath, secondReader.headers, method);
    await expectPrivateDenial(firstPath, 404, secondReader.headers, method);
    await expectPrivateDenial(secondPath, 404, firstReader.headers, method);
    await expectPrivateDenial(firstPath, 401, undefined, method);
  }

  const grantSecondRole = {
    action: "grant" as const,
    roleId: secondRole.id,
    fileId: firstFile.id,
  };
  await expect(
    subjectApi.blogArticlePrivateFileChange({
      articleId: first.id,
      data: { ...grantSecondRole, roleId: nonexistentRole },
      ...adminRequest,
    }),
  ).rejects.toMatchObject({ status: 404 });
  await expectStoredGrants(firstFile.id, [firstRole.id]);
  await expect(
    subjectApi.blogArticlePrivateFileChange({
      articleId: second.id,
      data: grantSecondRole,
      ...adminRequest,
    }),
  ).rejects.toMatchObject({ status: 404 });
  await expectPrivateDenial(firstPath, 404, secondReader.headers);
  // Two editors can save the same role at once. Both should observe one
  // complete pair of grants, or no grants after a concurrent revoke.
  for (const action of ["grant", "revoke"] as const) {
    const change = () =>
      subjectApi.blogArticlePrivateFileChange({
        articleId: first.id,
        data: { ...grantSecondRole, action },
        ...adminRequest,
      });
    const [result, repeated] = await Promise.all([change(), change()]);
    expect(repeated).toEqual(result);
    const expectedRoles =
      action === "grant" ? [firstRole, secondRole] : [firstRole];
    expect(result.files).toEqual([
      {
        ...firstFile,
        roles: expect.arrayContaining(expectedRoles.map(roleMetadata)),
      },
    ]);
    expect(result.files[0].roles).toHaveLength(expectedRoles.length);
    await expectStoredGrants(
      firstFile.id,
      expectedRoles.map(({ id }) => id),
    );
    await expect(
      subjectApi.blogArticlePrivateFiles({
        articleId: first.id,
        ...adminRequest,
      }),
    ).resolves.toEqual(result);
    for (const method of ["GET", "HEAD"] as const) {
      if (action === "grant") {
        await expectPrivate(firstPath, secondReader.headers, method);
      } else {
        await expectPrivateDenial(firstPath, 404, secondReader.headers, method);
      }
      await expectPrivate(firstPath, firstReader.headers, method);
      await expectPrivate(secondPath, secondReader.headers, method);
    }
  }

  const rollbackUpload = uploadFixture(cleanupArticleFile);
  const rollback = new Error("Roll back the Blog private file fixture");
  let rolledBackFileId = "";
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const result = await subject.blogArticlePrivateFiles.change(
        first.id,
        upload(rollbackUpload.file, firstRole.id, 8),
      );
      const saved = result.files.find(
        ({ name }) => name === rollbackUpload.name,
      );
      if (!saved)
        throw new Error("The transaction did not create its private File");
      rolledBackFileId = saved.id;
      await expectStoredGrants(saved.id, [firstRole.id]);
      expect(await placements.placementsForFiles([saved.id])).toEqual([
        expect.objectContaining({ articleId: first.id }),
      ]);
      expect(
        await new PrivateDirectory().read(saved.id, digest, png.length),
      ).toEqual(png);
      throw rollback;
    }),
  ).rejects.toBe(rollback);
  expect(await files.privateContent.metadataByIds([rolledBackFileId])).toEqual(
    [],
  );
  expect(await permissionsForFile(rolledBackFileId)).toEqual([]);
  expect(await placements.placementsForFiles([rolledBackFileId])).toEqual([]);
  await expect(
    new PrivateDirectory().read(rolledBackFileId, digest, png.length),
  ).rejects.toMatchObject({ code: "ENOENT" });

  await expect(subjectApi.authenticationLogout(adminRequest)).resolves.toEqual({
    ok: true,
  });
  expect(
    (await subject.findById({ id: admin.id }))?.tokensValidAfter,
  ).toBeInstanceOf(Date);
  for (const attempt of [
    () =>
      subjectApi.blogArticlePrivateFiles({
        articleId: first.id,
        ...adminRequest,
      }),
    () =>
      subjectApi.blogArticlePrivateFileChange({
        articleId: first.id,
        data: grantSecondRole,
        ...adminRequest,
      }),
  ]) {
    const status = await attempt().then(
      () => 200,
      (error: { status?: number }) => error.status,
    );
    expect([401, 403]).toContain(status);
  }
  await expectPrivateDenial(firstPath, 404, secondReader.headers);
});

it("isolates each article's private widgets from public reads, other roles and stale responses during admin edits", async () => {
  const { subject, actor, assignRole, newRole } = fixtures();
  const { article } = subject.modules.blog;
  const { role } = subject.module;
  const { permission, rolesToPermissions } = role.module;
  const [adminRole] = await role.find(only("slug", "admin"));
  const admin = await actor("widget-admin");
  const adminGrant = await assignRole(admin.id, adminRole.id);
  const a = await actor("reader-a"),
    b = await actor("reader-b");
  const audience = await newRole(),
    other = await newRole();
  const member = await assignRole(a.id, audience.id);
  await assignRole(b.id, other.id);
  const host = getApiUrl();
  const db = getDrizzle({});
  const fixtureTitle = `Subscriber section ${randomUUID()}`;
  const removeWidget = async (id: string) => {
    await db.delete(Widget).where(eq(Widget.id, id));
    expect(
      await db.select({ id: Widget.id }).from(Widget).where(eq(Widget.id, id)),
    ).toEqual([]);
  };
  const placementRoute = "/api/blog/articles-to-website-builder-module-widgets";
  const widgetRoute = "/api/website-builder/widgets";
  const createArticle = async () => {
    const slug = `issue-489-widget-${randomUUID()}`;
    const item = await article.create({
      data: {
        slug,
        adminTitle: slug,
        variant: "overview-with-private-content-default",
      },
    });
    const path = blogArticlePrivateWidgetsPath(item.id);
    cleanups.push(async () => {
      const rows = await db
        .select({
          id: ArticleWidget.websiteBuilderModuleWidgetId,
          placementId: ArticleWidget.id,
        })
        .from(ArticleWidget)
        .innerJoin(
          Widget,
          eq(ArticleWidget.websiteBuilderModuleWidgetId, Widget.id),
        )
        .where(
          and(
            eq(ArticleWidget.articleId, item.id),
            eq(ArticleWidget.variant, "private"),
            eq(Widget.variant, "content-protected-rich"),
            like(sql`${Widget.title}->>'en'`, `${fixtureTitle}%`),
          ),
        );
      for (const key of [
        path,
        ...rows.flatMap((row) => [
          placementRoute + "/" + row.placementId,
          widgetRoute + "/" + row.id,
        ]),
      ]) {
        for (const row of await permission.find(only("path", key))) {
          for (const link of await rolesToPermissions.find(
            only("permissionId", row.id),
          )) {
            await removeRow(rolesToPermissions, link.id);
          }
          await removeRow(permission, row.id);
        }
      }
      await removeRow(article, item.id);
      for (const row of rows) {
        await removeWidget(row.id);
      }
    });
    return {
      articleId: item.id,
      host,
      options: { headers: { ...admin.headers, "X-SPS-Consistency": "1" } },
    };
  };
  const first = await createArticle(),
    second = await createArticle();
  const path = blogArticlePrivateWidgetsPath(first.articleId);
  const read = async (
    who: typeof a,
    item = first,
  ): Promise<IArticlePrivateWidgets> => {
    const query = new URLSearchParams({
      "filters[and]": JSON.stringify([
        { column: "articleId", method: "eq", value: item.articleId },
        { column: "variant", method: "eq", value: "private" },
      ]),
    });
    const init = { headers: who.headers };
    const list = await expectStatus(placementRoute + "?" + query, 200, init);
    const widgets: IArticlePrivateWidgets["widgets"] = [];
    for (const entry of JSON.parse(list.body).data) {
      expect(Object.keys(entry).sort()).toEqual(["id", "orderIndex"]);
      const response = await request(placementRoute + "/" + entry.id, init);
      if (response.status === 403) return { widgets: [], locked: true };
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      const { data: placement } = await response.json();
      const widget = await expectStatus(
        widgetRoute + "/" + placement.websiteBuilderModuleWidgetId,
        200,
        init,
      );
      expect(widget.headers.get("cache-control")).toContain("no-store");
      widgets.push({ placement, widget: JSON.parse(widget.body).data });
    }
    return { widgets, locked: false };
  };
  const content = (marker: string, orderIndex = 1) => ({
    orderIndex,
    title: { en: fixtureTitle },
    description: {
      en: JSON.stringify({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: marker }] },
        ],
      }),
    },
  });
  const teaser = randomUUID();
  const adminSearch = `${fixtureTitle} admin`;
  const managedTitle = { en: `${adminSearch} linked`, ru: "" };
  const builder = subject.modules.websiteBuilder.widget;
  const intro = trackRow(
    builder,
    await builder.create({
      data: {
        slug: "issue-489-" + teaser,
        adminTitle: teaser,
        variant: "content-default",
        title: { en: `${adminSearch} public` },
        description: content(teaser).description,
      },
    }),
  );
  const placements = subject.modules.blog.articlesToWebsiteBuilderModuleWidgets;
  const introLink = trackRow(
    placements,
    await placements.create({
      data: {
        articleId: first.articleId,
        websiteBuilderModuleWidgetId: intro.id,
        variant: "default",
        orderIndex: 0,
      },
    }),
  );
  expect(await subjectApi.blogArticlePrivateWidgetSettings(first)).toEqual({
    widgets: [],
    roles: [],
  });
  const denied = { widgets: [], locked: true };
  const marker = randomUUID(),
    revision = randomUUID();
  await expect(
    subjectApi.blogArticlePrivateWidgetSettings({
      ...first,
      options: { headers: a.headers },
    }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    subjectApi.changeBlogArticlePrivateWidgets({
      ...first,
      options: { headers: a.headers },
      data: { action: "create", roleId: audience.id, ...content(marker) },
    }),
  ).rejects.toMatchObject({ status: 403 });
  expect(await read(a)).toEqual({ widgets: [], locked: false });
  const settings = await subjectApi.changeBlogArticlePrivateWidgets({
    ...first,
    data: {
      action: "create",
      roleId: audience.id,
      ...content(marker),
      title: managedTitle,
    },
  });
  const [{ placement, widget }] = settings.widgets;
  expect(settings.roles.map((r) => r.id)).toEqual([audience.id]);
  expect(widget.variant).toBe("content-protected-rich");
  expect(placement.variant).toBe("private");
  expect(await permission.find(only("path", path))).toMatchObject([
    { type: "HTTP", method: "GET", path },
  ]);
  await subjectApi.changeBlogArticlePrivateWidgets({
    ...second,
    data: { action: "create", roleId: other.id, ...content(randomUUID()) },
  });
  const allowed = await expectStatus(widgetRoute + "/" + widget.id, 200, {
    headers: a.headers,
  });
  expect(allowed.headers.get("cache-control")).toContain("no-store");
  expect(allowed.body).toContain(marker);
  expect(await read(b)).toEqual(denied);
  expect(await read(a, second)).toEqual(denied);
  expect((await read(b, second)).locked).toBe(false);
  expect([403, 404]).toContain(
    (await request(path, { headers: a.headers })).status,
  );
  for (const [route, id, publicId] of [
    ["/api/website-builder/widgets", widget.id, intro.id],
    [
      "/api/blog/articles-to-website-builder-module-widgets",
      placement.id,
      introLink.id,
    ],
  ]) {
    const query = new URLSearchParams({
      "filters[and][0][column]": "id",
      "filters[and][0][method]": "eq",
      "filters[and][0][value]": id,
    });
    const open = await expectStatus(route + "/" + publicId, 200);
    expect(open.body).toContain(publicId);
    expect(open.body).not.toContain(marker);
    const count = await expectStatus(route + "/count?" + query, 200);
    expect(JSON.parse(count.body).data).toEqual(0);
    await expectStatus(route + "/" + id, 401);
    await expectStatus(route + "/" + id, 403, { headers: b.headers });
    for (const headers of [a.headers, admin.headers, operatorHeaders()]) {
      const privateRow = await expectStatus(route + "/" + id, 200, { headers });
      expect(privateRow.headers.get("cache-control")).toContain("no-store");
      expect(JSON.parse(privateRow.body).data.id).toBe(id);
    }
    for (const headers of [
      undefined,
      a.headers,
      b.headers,
      operatorHeaders(),
    ]) {
      for (const url of [route + "?" + query]) {
        const response = await request(url, { headers });
        expect([200, 401, 403, 404]).toContain(response.status);
        const body = await response.text();
        expect(body).not.toContain(marker);
        if (response.ok) expect(body).not.toContain(id);
      }
    }
  }
  await expect(
    subjectApi.changeBlogArticlePrivateWidgets({
      ...second,
      data: {
        action: "update",
        placementId: placement.id,
        ...content(revision),
      },
    }),
  ).rejects.toMatchObject({ status: 404 });
  expect(JSON.stringify(await read(a))).toContain(marker);
  await subjectApi.changeBlogArticlePrivateWidgets({
    ...first,
    data: {
      action: "update",
      placementId: placement.id,
      ...content(revision, 2),
      title: managedTitle,
    },
  });
  await subjectApi.changeBlogArticlePrivateWidgets({
    ...first,
    data: { action: "create", roleId: audience.id, ...content(randomUUID()) },
  });
  const updated = await read(a);
  expect(JSON.stringify(updated)).not.toContain(teaser);
  expect(updated.widgets.map((x) => x.placement.orderIndex)).toEqual([1, 2]);
  expect(JSON.stringify(updated)).toContain(revision);
  expect(JSON.stringify(updated)).not.toContain(marker);
  await subjectApi.changeBlogArticlePrivateWidgets({
    ...first,
    data: { action: "grant", roleId: other.id },
  });
  expect(await read(b)).toEqual(updated);
  await subjectApi.changeBlogArticlePrivateWidgets({
    ...first,
    data: { action: "revoke", roleId: other.id },
  });
  expect(await read(b)).toEqual(denied);
  expect(await read(a)).toEqual(updated);

  const detachedMarker = randomUUID();
  const detached = await builder.createProtectedText({
    title: { en: "", ru: `${adminSearch} detached` },
    description: content(detachedMarker).description,
  });
  cleanups.push(() => removeWidget(detached.id));
  const adminRequest = { host, options: { headers: admin.headers } };
  const adminListPath = `${protectedWidgetAdminPath()}?${new URLSearchParams({ search: adminSearch })}`;
  const adminDetailPath = protectedWidgetAdminPath(widget.id);
  const detail = (widgetId: string) =>
    subjectApi.protectedWidgetAdminDetail({ ...adminRequest, widgetId });
  const [list, linked, unlinked] = await Promise.all([
    subjectApi.protectedWidgetAdminList({
      ...adminRequest,
      search: adminSearch,
    }),
    detail(widget.id),
    detail(detached.id),
  ]);
  expect(list.total).toBe(2);
  expect(list.items).toHaveLength(2);
  expect(list.items).toEqual(
    expect.arrayContaining(
      [linked, unlinked].map(({ id, title, updatedAt }) => ({
        id,
        title,
        updatedAt,
      })),
    ),
  );
  expect(
    await subjectApi.protectedWidgetAdminList({
      ...adminRequest,
      search: adminSearch,
      offset: 1,
      limit: 1,
    }),
  ).toEqual({ items: list.items.slice(1), total: 2 });
  expect(linked).toEqual({
    id: widget.id,
    title: managedTitle,
    description: { ...content(revision).description, ru: "" },
    updatedAt: expect.any(String),
    placements: [
      { id: placement.id, articleId: first.articleId, orderIndex: 2 },
    ],
  });
  expect(unlinked).toEqual({
    id: detached.id,
    title: detached.title,
    description: detached.description,
    updatedAt: expect.any(String),
    placements: [],
  });

  const expectUncached = async (url: string, init: RequestInit) => {
    const result = await expectStatus(url, 200, init);
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(result.headers.get("x-sps-cache")).not.toBe("hit");
    return JSON.parse(result.body);
  };
  for (const [url, expected] of [
    [adminListPath, list],
    [adminDetailPath, linked],
  ] as const) {
    const response = await expectUncached(url, { headers: admin.headers });
    expect(response).toEqual({ data: expected });
    expect(await expectUncached(url, { headers: admin.headers })).toEqual(
      response,
    );
  }
  expect(
    await expectUncached("/api/rbac/subjects/authentication/me", {
      headers: admin.headers,
    }),
  ).toMatchObject({
    data: { id: admin.id, authenticated: true },
  });

  const newMarker = randomUUID();
  const changes = {
    title: { en: `${adminSearch} edited`, ru: "" },
    description: { ...content(newMarker).description, ru: "" },
  };
  const save = (widgetId: string, expectedUpdatedAt: string) =>
    subjectApi.updateProtectedWidgetAdmin({
      ...adminRequest,
      widgetId,
      data: { ...changes, expectedUpdatedAt },
    });
  const expectAdminDenial = async (
    statuses: number[],
    expectedUpdatedAt: string,
    headers?: Record<string, string>,
  ) => {
    const responses = await Promise.all([
      request(adminListPath, { headers }),
      request(adminDetailPath, { headers }),
      request(adminDetailPath, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          data: {
            ...changes,
            description: content(randomUUID()).description,
            expectedUpdatedAt,
          },
        }),
      }),
    ]);
    for (const response of responses) {
      const body = await response.text();
      expect(statuses).toContain(response.status);
      expect(response.headers.get("x-sps-cache")).not.toBe("hit");
      expect(JSON.parse(body)).not.toHaveProperty("data");
      for (const value of [
        detached.id,
        managedTitle.en,
        revision,
        detachedMarker,
        newMarker,
      ]) {
        expect(body).not.toContain(value);
      }
    }
  };
  const guest = await actor("widget-guest", "anonymous");
  await expectAdminDenial([401, 403], linked.updatedAt);
  await expectAdminDenial([401, 403], linked.updatedAt, guest.headers);
  await expectAdminDenial([403], linked.updatedAt, a.headers);
  await expectAdminDenial([401], linked.updatedAt, operatorHeaders());
  await expectAdminDenial([403], linked.updatedAt, {
    ...operatorHeaders(),
    ...a.headers,
  });
  expect(await detail(widget.id)).toEqual(linked);
  await expect(detail(intro.id)).rejects.toMatchObject({ status: 404 });
  await expect(save(intro.id, linked.updatedAt)).rejects.toMatchObject({
    status: 404,
  });

  const saved = await save(widget.id, linked.updatedAt);
  expect(saved).toEqual({
    ...linked,
    ...changes,
    updatedAt: expect.any(String),
  });
  expect(Date.parse(saved.updatedAt)).toBeGreaterThan(
    Date.parse(linked.updatedAt),
  );
  await expect(save(widget.id, linked.updatedAt)).rejects.toMatchObject({
    status: 409,
  });
  expect(await detail(widget.id)).toEqual(saved);
  expect(
    await expectUncached(protectedWidgetAdminPath(detached.id), {
      method: "PATCH",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        data: { ...changes, expectedUpdatedAt: unlinked.updatedAt },
      }),
    }),
  ).toEqual({
    data: { ...unlinked, ...changes, updatedAt: expect.any(String) },
  });
  const afterEdit = await read(a);
  expect(afterEdit.widgets.map((entry) => entry.placement)).toEqual(
    updated.widgets.map((entry) => entry.placement),
  );
  expect(
    afterEdit.widgets.find((entry) => entry.widget.id === widget.id)?.widget,
  ).toMatchObject({
    ...changes,
    variant: "content-protected-rich",
  });
  expect(await read(b)).toEqual(denied);
  for (const id of [widget.id, detached.id]) {
    const { body } = await expectStatus(
      `/api/website-builder/widgets/${id}`,
      401,
    );
    expect(body).not.toContain(newMarker);
  }
  await removeRow(subject.module.subjectsToRoles, adminGrant.id);
  await expectAdminDenial([403], saved.updatedAt, admin.headers);
  expect(await read(a)).toEqual(afterEdit);
  await removeRow(subject.module.subjectsToRoles, member.id);
  expect(await read(a)).toEqual(denied);
});
