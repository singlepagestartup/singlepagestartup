/**
 * BDD Suite: Private media and publication access
 * Given stored content and scoped roles or chat memberships
 * When a reader requests metadata, content or a byte range
 * Then the response reflects the grants and associations at request time.
 */
import { createHash, randomUUID } from "node:crypto";
import { basename } from "node:path";
import { and, eq, exists, like } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { PrivateDirectory } from "@sps/providers-file-storage";
import { PublicUpload } from "@sps/file-storage/models/file/backend/app/api/src/lib/service/startup/public-upload";
import { StoredFiles } from "@sps/file-storage/models/file/backend/app/api/src/lib/service/startup/stored-files";
import { Provider as KvProvider } from "@sps/providers-kv";
import { FILE_STORAGE_FOLDER, KV_PROVIDER } from "@sps/shared-utils";
import {
  createAppAssembly,
  configureRecordAccess,
  type FindServiceProps,
  type IRepository,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { api as blogModuleArticlesToWebsiteBuilderModuleWidgetsApi } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/server";
import { route as placementRoute } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { route as articleFileRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { api as websiteBuilderModuleWidgetApi } from "@sps/website-builder/models/widget/sdk/server";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { Table as BroadcastMessage } from "@sps/broadcast/models/message/backend/repository/database";
import { Table as BroadcastChannel } from "@sps/broadcast/models/channel/backend/repository/database";
import { Table as BroadcastDelivery } from "@sps/broadcast/relations/channels-to-messages/backend/repository/database";
import { Table as FileRecord } from "@sps/file-storage/models/file/backend/repository/database";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/server";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { Service as ChatMembership } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/membership";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as SocialMessage } from "@sps/social/models/message/backend/repository/database";
import {
  purgeFixture,
  purgePrivateFileFixture,
} from "../../../../../../../tools/testing/purge-fixture";
import { getApiUrl, getRequiredEnv } from "../../issue-152/test-utils/env";

interface IFixtureService {
  repository: IRepository;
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

function trackRow<T extends { id: string }>(service: IFixtureService, row: T) {
  cleanups.push(() => purgeFixture(service.repository, row.id));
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
  status: 401 | 403 | 404,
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
  const assembly = createAppAssembly();
  const subject = createService(assembly);
  subject.configureRoleRevocation();
  // The local fixtures and the API process each own a service assembly.
  configureRecordAccess(
    {
      visibility: () => subject.permissionVisibility.recordVisibility(),
    },
    assembly,
  );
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
    return rolesToPermissions.create({
      data: { permissionId: match.id, roleId },
    });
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
        const db = getDrizzle({});
        if (storedDigest) {
          await purgePrivateFileFixture(files, { id });
          expect(
            await db.$count(
              Permission,
              like(Permission.path, contentPath(id, "%")),
            ),
          ).toBe(0);
          expect(await files.privateContent.metadataByIds([id])).toEqual([]);
          // The File foreign key removes remaining private placements.
          expect(
            await subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
              [id],
            ),
          ).toEqual([]);
          await expect(
            new PrivateDirectory().read(id, digest, png.length),
          ).rejects.toMatchObject({ code: "ENOENT" });
        } else {
          const objectName = basename(storedPath);
          expect(storedPath).toBe(`/${FILE_STORAGE_FOLDER}/${objectName}`);
          await files.repository.withPublicObjectLock(objectName, async () => {
            await purgeFixture(files.repository, id);
            // The API and the test runner can have different working directories.
            const storage = new StoredFiles(files, new PublicUpload(files));
            await storage.removeLocal({ id, file: storedPath });
          });
          await expectStatus(`/public${storedPath}`, 404);
          // Only the upload receipt for this fixture belongs to the test.
          const uploads = await db
            .select({ id: BroadcastMessage.id })
            .from(BroadcastMessage)
            .innerJoin(
              BroadcastDelivery,
              eq(BroadcastDelivery.messageId, BroadcastMessage.id),
            )
            .innerJoin(
              BroadcastChannel,
              eq(BroadcastChannel.id, BroadcastDelivery.channelId),
            )
            .where(
              and(
                eq(BroadcastChannel.slug, "file-storage-object-cleanup"),
                like(BroadcastMessage.payload, `%"fileId":"${id}"%`),
              ),
            );
          for (const upload of uploads)
            await purgeFixture(
              subject.modules.broadcast.channel.module.message.repository,
              upload.id,
            );
        }
      }
      expect(await rows()).toEqual([]);
    });
    return {
      name,
      file: new File([png], name, { type: "application/octet-stream" }),
      rows,
    };
  };

  const protectedUpload = async () => {
    const { name, file } = uploadFixture();
    const created = await fileStorageModuleFileApi.createPrivate({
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
  const templatePath = contentPath(target.id, "[subjectId]");
  await grant("GET", templatePath, sharedRole.id);
  await grant("HEAD", templatePath, sharedRole.id);
  for (const member of [first, second]) {
    await expectPrivateDenial(path, 404, member.headers);
  }
  await grant("GET", path, sharedRole.id);
  await grant("GET", contentPath(other.id), otherRole.id);
  for (const member of [first, second]) {
    await expectPrivate(path, member.headers);
    await expectPrivateDenial(path, 404, member.headers, "HEAD");
    await expectPrivateDenial(contentPath(other.id), 403, member.headers);
  }
  const headGrant = await grant("HEAD", path, sharedRole.id);
  await expectPrivate(path, first.headers, "HEAD");
  await expectPrivate(path, second.headers, "HEAD");
  await expectPrivate(contentPath(other.id), outsider.headers);
  await expectPrivateDenial(path, 403, outsider.headers);
  await expectPrivateDenial(path, 403, outsider.headers, "HEAD");
  await expectPrivateDenial(path, 401, guest.headers);
  await expectPrivateDenial(path, 403);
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
  await expectPrivateDenial(path, 403, {
    ...outsider.headers,
    Range: "bytes=0-7",
  });

  const { rolesToPermissions } = subject.module.role.module;
  const revoked = await rolesToPermissions.delete({ id: headGrant.id });
  // Removing the final grant must not open public access or fall through to the template.
  await expectPrivateDenial(path, 403, undefined, "HEAD");
  for (const member of [first, second]) {
    await expectPrivateDenial(path, 403, member.headers, "HEAD");
    await expectPrivate(path, member.headers);
  }
  await rolesToPermissions.restore({
    id: headGrant.id,
    deletedAt: revoked.deletedAt!.toISOString(),
  });
  await expectPrivate(path, first.headers, "HEAD");

  const { subjectsToRoles, subjectsToFileStorageModuleFiles } = subject.module;
  await subjectsToRoles.delete({ id: firstGrant.id });
  await expectPrivateDenial(path, 403, first.headers);
  await expectPrivateDenial(path, 403, first.headers, "HEAD");
  await expectPrivate(path, second.headers);
  await expectPrivate(path, second.headers, "HEAD");
  await assignRole(first.id, sharedRole.id);
  await subjectsToRoles.delete({ id: secondGrant.id });
  await expectPrivate(path, first.headers);
  await expectPrivate(path, first.headers, "HEAD");
  await expectPrivateDenial(path, 403, second.headers);
  await expectPrivateDenial(path, 403, second.headers, "HEAD");
  await assignRole(second.id, sharedRole.id);
  await expectPrivate(path, second.headers);
  await expectPrivate(path, second.headers, "HEAD");

  async function linkFile(
    subjectId: string,
    fileStorageModuleFileId: string,
    variant = "owner",
  ) {
    return trackRow(
      subjectsToFileStorageModuleFiles,
      await subjectsToFileStorageModuleFiles.create({
        data: { subjectId, fileStorageModuleFileId, variant },
      }),
    );
  }
  const ownerLink = await linkFile(owner.id, target.id);
  const oldPath = contentPath(target.id, owner.id);
  await expectPrivateDenial(path, 403, owner.headers);
  // The ownership link does not grant the route at the middleware boundary.
  await expectPrivateDenial(oldPath, 403, owner.headers);
  await expectPrivateDenial(oldPath, 401, first.headers);
  const personal = await newRole();
  await assignRole(owner.id, personal.id);
  const ownerGet = await grant("GET", oldPath, personal.id);
  const ownerHead = await grant("HEAD", oldPath, personal.id);
  await expectPrivate(oldPath, owner.headers);
  await expectPrivate(oldPath, owner.headers, "HEAD");
  await rolesToPermissions.delete({ id: ownerGet.id });
  await expectPrivateDenial(oldPath, 403, owner.headers);
  await expectPrivate(oldPath, owner.headers, "HEAD");

  await rolesToPermissions.delete({ id: ownerHead.id });
  await subjectsToFileStorageModuleFiles.delete({ id: ownerLink.id });
  await linkFile(owner.id, other.id);
  const successor = await actor("new-owner");
  await linkFile(successor.id, target.id);
  await linkFile(owner.id, target.id, "default");
  await expectPrivateDenial(oldPath, 403, owner.headers);
  await expectPrivateDenial(oldPath, 403, owner.headers, "HEAD");
  const otherPersonalPath = contentPath(other.id, owner.id);
  const successorPath = contentPath(target.id, successor.id);
  await expectPrivateDenial(otherPersonalPath, 404, owner.headers);
  await expectPrivateDenial(successorPath, 403, successor.headers);
  const successorRole = await newRole();
  await assignRole(successor.id, successorRole.id);
  await grant("GET", otherPersonalPath, personal.id);
  await grant("HEAD", otherPersonalPath, personal.id);
  await grant("GET", successorPath, successorRole.id);
  await grant("HEAD", successorPath, successorRole.id);
  await expectPrivate(otherPersonalPath, owner.headers);
  await expectPrivate(otherPersonalPath, owner.headers, "HEAD");
  await expectPrivate(successorPath, successor.headers);
  await expectPrivate(successorPath, successor.headers, "HEAD");
  for (const member of [first, second]) {
    const personalPath = contentPath(target.id, member.id);
    await expectPrivateDenial(personalPath, 404, member.headers);
    await grant("GET", personalPath, sharedRole.id);
    await expectPrivate(personalPath, member.headers);
    await expectPrivateDenial(personalPath, 404, member.headers, "HEAD");
    const personalHeadGrant = await grant("HEAD", personalPath, sharedRole.id);
    await expectPrivate(personalPath, member.headers, "HEAD");
    await rolesToPermissions.delete({ id: personalHeadGrant.id });
    await expectPrivateDenial(personalPath, 403, member.headers, "HEAD");
  }

  for (const [key, status] of [
    [operatorHeaders(), 200],
    [first.headers, 403],
  ] as const) {
    await expectStatus(`${filesRoute}/${target.id}`, status, { headers: key });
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
    await fileStorageModuleFileApi.find({
      options: { headers: operatorHeaders() },
      params: only("id", target.id).params,
    }),
  ).toEqual([]);

  const { file, name } = uploadFixture();
  const publicFile = await fileStorageModuleFileApi.create({
    data: { file, adminTitle: name },
    options: { headers: operatorHeaders() },
  });
  expect(
    await fileStorageModuleFileApi.findById({
      id: publicFile.id,
      options: { headers: operatorHeaders() },
    }),
  ).toMatchObject({ id: publicFile.id, mimeType: "image/png" });
  await expectBytes(`${filesRoute}/${publicFile.id}/content`, {
    headers: operatorHeaders(),
  });
  await expectStatus(`/public${publicFile.file}`, 404);
  await subject.recordAccess.createPublicReadPermission(
    filesRoute,
    publicFile.id,
  );
  await expectBytes(`/public${publicFile.file}`);
  await expectPrivateDenial(contentPath(publicFile.id), 404, first.headers);
  await subject.logout({
    token: first.headers.Authorization.slice("Bearer ".length),
  });
  await expectPrivateDenial(path, 401, first.headers);
  await expectPrivateDenial(path, 401, first.headers, "HEAD");
  await expectPrivate(path, second.headers);
});

async function chatUpload() {
  const { subject, actor, newRole, assignRole, grant, uploadFixture } =
    fixtures();
  const { social, broadcast } = subject.modules;
  const author = await actor("chat-author");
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
  const membership = new ChatMembership(subject);
  const personalRoles = new Set<string>();
  const trackPersonalRole = (subjectId: string) => {
    if (personalRoles.has(subjectId)) return;
    personalRoles.add(subjectId);
    cleanups.push(async () => {
      const [role] = await subject.module.role.find(
        only("slug", `subject-${subjectId}`),
      );
      if (role?.variant === "personal")
        await purgeFixture(subject.module.role.repository, role.id);
    });
  };
  const createChat = async (ownerId: string, profileId: string) => {
    trackPersonalRole(ownerId);
    const { socialModuleChat: chat, socialModuleDefaultThread: thread } =
      await subject.socialModuleChatLifecycleCreateChatWithDefaultThread({
        subjectId: ownerId,
        data: { slug: randomUUID(), variant: "default" },
        requestedSocialModuleProfileId: profileId,
        autoBootstrapProfile: false,
      });
    cleanups.push(() => purgeFixture(social.chat.repository, chat.id));
    cleanups.push(() => purgeFixture(social.thread.repository, thread.id));
    return { chat, thread };
  };
  const authorProfile = await profileFor(author.id);
  const { chat, thread } = await createChat(author.id, authorProfile);
  const join = async (subjectId: string, profileId: string) => {
    trackPersonalRole(subjectId);
    const invitation = await membership.invite({
      subjectId: author.id,
      chatId: chat.id,
      profileId,
      history: "all",
    });
    cleanups.push(() =>
      purgeFixture(social.profilesToChats.repository, invitation.id),
    );
    return invitation;
  };
  const removeMember = (profileId: string) =>
    membership.remove(author.id, chat.id, profileId);

  const postPath = `/api/rbac/subjects/${author.id}/social-module/profiles/${authorProfile}/chats/${chat.id}/threads/${thread.id}/messages`;
  const postingRole = await newRole();
  await grant("POST", postPath, postingRole.id);
  await assignRole(author.id, postingRole.id);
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
      await purgeFixture(social.message.repository, id);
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
  const message =
    await rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate(
      {
        host: getApiUrl(),
        id: author.id,
        socialModuleProfileId: authorProfile,
        socialModuleChatId: chat.id,
        socialModuleThreadId: thread.id,
        options: { headers: author.headers },
        data: {
          description: "Private group upload",
          sourceSystemId,
          files: [file],
        },
      },
    );
  expect(message.attachments).toEqual([]);
  expect(message.privateAttachments).toEqual([
    { id: expect.any(String), name, mimeType: "image/png", source: "chat" },
  ]);
  const [attachment] = message.privateAttachments ?? [];
  if (!attachment) {
    throw new Error("Missing private chat attachment");
  }
  const { id } = attachment;
  const placements = await social.messagesToFileStorageModuleFiles.find(
    only("messageId", message.id),
  );
  expect(placements).toEqual([
    expect.objectContaining({
      fileStorageModuleFileId: id,
      variant: "chat-attachment",
    }),
  ]);
  const path = contentPath(id);
  const expectHistory = async (chatPath: string, headers: HeadersInit) => {
    const timeline = `${chatPath}/threads/${thread.id}/messages`;
    const index = `${timeline}?populate=attachment-index`;
    const routes = [timeline, `${chatPath}/messages`, index];
    for (const route of routes) {
      const response = await expectStatus(route, 200, { headers });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const { data } = JSON.parse(response.body);
      expect(data).toEqual([
        expect.objectContaining({
          id: message.id,
          privateAttachments: message.privateAttachments,
        }),
      ]);
      if (route === index) {
        expect(data[0]).not.toHaveProperty("description");
      } else {
        expect(data[0].description).toBe(message.description);
      }
      expect(response.body).not.toContain(digest);
      expect(response.body).not.toContain(`private:${id}`);
    }
    return routes;
  };
  return {
    subject,
    actor,
    newRole,
    assignRole,
    grant,
    profileFor,
    join,
    createChat,
    removeMember,
    social,
    author,
    chat,
    thread,
    name,
    expectHistory,
    message,
    placement: placements[0],
    id,
    path,
  };
}

async function expectPrivateRange(path: string, headers: HeadersInit) {
  const partial = await request(path, { headers });
  expect(partial.status).toBe(206);
  expect(partial.headers.get("cache-control")).toBe("private, no-store");
  expect(partial.headers.get("content-range")).toBe(`bytes 0-7/${png.length}`);
  expect(Buffer.from(await partial.arrayBuffer())).toEqual(png.subarray(0, 8));
}

it("stores a scoped Social message upload privately and checks current group membership on each request", async () => {
  const {
    subject,
    actor,
    newRole,
    assignRole,
    grant,
    profileFor,
    join,
    createChat,
    removeMember,
    social,
    author,
    chat,
    thread,
    name,
    expectHistory,
    placement,
    id,
    path,
  } = await chatUpload();
  const reader = await actor("chat-reader");
  const outsider = await actor("chat-outsider");
  const readerProfile = await profileFor(reader.id);
  await createChat(outsider.id, await profileFor(outsider.id));
  const readerPath = `/api/rbac/subjects/${reader.id}/social-module/profiles/${readerProfile}/chats/${chat.id}`;
  const timeline = `${readerPath}/threads/${thread.id}/messages`;
  const readingRole = await newRole();
  await grant("GET", timeline, readingRole.id);
  await grant("GET", `${readerPath}/messages`, readingRole.id);
  await assignRole(reader.id, readingRole.id);

  const unrelatedRole = await newRole();
  const { permission, rolesToPermissions } = subject.module.role.module;
  const [fileGrant] = await permission.find({
    params: {
      filters: {
        and: [
          { column: "path", method: "eq", value: path },
          { column: "method", method: "eq", value: "GET" },
        ],
      },
    },
  });
  expect(fileGrant).toBeDefined();
  trackRow(
    rolesToPermissions,
    await rolesToPermissions.create({
      data: { permissionId: fileGrant.id, roleId: unrelatedRole.id },
    }),
  );
  await assignRole(outsider.id, unrelatedRole.id);
  await expectPrivateDenial(path, 404, outsider.headers);
  await expectPrivate(path, author.headers);
  await expectPrivateDenial(path, 403, reader.headers);
  await expectStatus(`${filesRoute}/${id}`, 403, { headers: reader.headers });
  const membership = await join(reader.id, readerProfile);
  const routes = await expectHistory(readerPath, reader.headers);
  await expectPrivate(path, reader.headers);
  await expectPrivate(path, reader.headers, "HEAD");
  const seek = { ...reader.headers, Range: "bytes=0-7" };
  await expectPrivateRange(path, seek);
  await expectPrivateDenial(path, 404, outsider.headers);
  await expectPrivateDenial(path, 403);
  await expectPrivateDenial(contentPath(id, author.id), 404, author.headers);
  for (const headers of [operatorHeaders(), author.headers, reader.headers]) {
    const result = await expectStatus(`${filesRoute}/${id}`, 200, { headers });
    const metadata = JSON.parse(result.body).data;
    expect(metadata.id).toBe(id);
    expect(metadata).not.toHaveProperty("file");
    expect(metadata).not.toHaveProperty("privateDigest");
    expect(metadata).not.toHaveProperty("legacyOriginId");
    expect(result.body).not.toContain(digest);
    expect(result.body).not.toContain(`private:${id}`);
  }
  await expectStatus(`${filesRoute}/${id}`, 403, { headers: outsider.headers });
  await expectStatus(`${filesRoute}/${id}`, 403);
  await expectStatus(`/public/${FILE_STORAGE_FOLDER}/${id}`, 404);
  await expectStatus(`/public/private:${id}`, 404);
  for (const method of ["GET", "HEAD"]) {
    await expectStatus(`${filesRoute}/${id}/content`, 404, { method });
  }

  const expectMembershipDenial = async (status: 403 | 404) => {
    for (const route of routes) {
      const revoked = await request(route, { headers: reader.headers });
      expect([401, 403, 404]).toContain(revoked.status);
      const body = await revoked.text();
      expect(body).not.toContain(name);
      expect(body).not.toContain(id);
    }
    await expectPrivateDenial(path, status, reader.headers);
    await expectPrivateDenial(path, status, reader.headers, "HEAD");
    await expectPrivateDenial(path, status, seek);
  };

  await social.profilesToChats.update({
    id: membership.id,
    data: { variant: "hidden" },
  });
  await expectMembershipDenial(404);
  await social.profilesToChats.update({
    id: membership.id,
    data: { variant: membership.variant },
  });
  await expectHistory(readerPath, reader.headers);
  await expectPrivate(path, reader.headers);

  await removeMember(readerProfile);
  await expectMembershipDenial(403);
  await expectStatus(`${filesRoute}/${id}`, 403, { headers: reader.headers });
  await expectPrivate(path, author.headers);
  await join(reader.id, readerProfile);
  await expectPrivate(path, reader.headers);
  await social.messagesToFileStorageModuleFiles.delete({ id: placement.id });
  await expectPrivateDenial(path, 404, author.headers);
  await expectPrivateDenial(path, 404, seek);
});

it("keeps an unrelated profile outside an ordinary chat before and after the root role is revoked", async () => {
  const {
    subject,
    actor,
    assignRole,
    profileFor,
    social,
    chat,
    thread,
    name,
    message,
    path,
  } = await chatUpload();
  const { role, subjectsToRoles } = subject.module;
  const [adminRole] = await role.find(only("slug", "admin"));
  const admin = await actor("chat-admin");
  const grant = await assignRole(admin.id, adminRole.id);
  const adminProfile = await profileFor(admin.id);
  const adminPath = `/api/rbac/subjects/${admin.id}/social-module/profiles/${adminProfile}/chats/${chat.id}`;
  const options = { headers: admin.headers };
  const membership = () =>
    social.profilesToChats.find(only("profileId", adminProfile));
  expect(await membership()).toEqual([]);
  expect(await subject.isAuthorizedService.hasRootPermission(admin.id)).toBe(
    true,
  );
  await expectStatus(adminPath, 403, options);
  const attempt = randomUUID();
  await expect(
    rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate(
      {
        host: getApiUrl(),
        id: admin.id,
        socialModuleProfileId: adminProfile,
        socialModuleChatId: chat.id,
        socialModuleThreadId: thread.id,
        options,
        data: {
          description: "Observer post",
          sourceSystemId: attempt,
          files: [new File(["notes"], "notes.txt", { type: "text/plain" })],
        },
      },
    ),
  ).rejects.toMatchObject({ status: 401 });
  expect(await social.message.find(only("sourceSystemId", attempt))).toEqual(
    [],
  );
  await expect(
    rbacModuleSubjectApi.socialModuleProfileFindByIdChatFindByIdMessageUpdate({
      host: getApiUrl(),
      id: admin.id,
      socialModuleProfileId: adminProfile,
      socialModuleChatId: chat.id,
      socialModuleMessageId: message.id,
      data: { description: "Observer edit" },
      options,
    }),
  ).rejects.toMatchObject({ status: 404 });
  const timeline = `${adminPath}/threads/${thread.id}/messages`;
  const routes = [
    adminPath,
    timeline,
    `${adminPath}/messages`,
    `${timeline}?populate=attachment-index`,
  ];
  const seek = { ...admin.headers, Range: "bytes=0-7" };
  const denied = async (fileStatus: 403 | 404) => {
    for (const route of routes) {
      const response = await request(route, options);
      expect([401, 403, 404]).toContain(response.status);
      const body = await response.text();
      expect(body).not.toContain(name);
      expect(body).not.toContain(message.id);
    }
    await expectPrivateDenial(path, fileStatus, admin.headers);
    await expectPrivateDenial(path, fileStatus, admin.headers, "HEAD");
    await expectPrivateDenial(path, fileStatus, seek);
    expect(await membership()).toEqual([]);
  };
  await denied(404);
  await subjectsToRoles.delete({ id: grant.id });
  expect(await subject.isAuthorizedService.hasRootPermission(admin.id)).toBe(
    false,
  );
  await denied(403);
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
    file,
    data: { roleId, orderIndex },
  });
  const permissionsForFile = (fileId: string) =>
    permission.find({
      params: {
        filters: { and: [{ column: "path", method: "like", value: fileId }] },
      },
    });
  const expectStoredGrants = async (id: string, roleIds: string[]) => {
    const exact = await permissionsForFile(id);
    const [placement] = await placements.placementsForFiles([id]);
    const linkPermissions = await permission.find(
      only("path", `${articleFileRoute}/${placement.id}`),
    );
    expect(linkPermissions).toMatchObject([{ type: "HTTP", method: "GET" }]);
    expect(
      exact
        .map(({ type, path, method }) => ({ type, path, method }))
        .sort(
          (a, b) =>
            a.method.localeCompare(b.method) || a.path.localeCompare(b.path),
        ),
    ).toEqual([
      { type: "HTTP", path: `${filesRoute}/${id}`, method: "GET" },
      { type: "HTTP", path: contentPath(id), method: "GET" },
      { type: "HTTP", path: contentPath(id), method: "HEAD" },
    ]);
    const expectedRoleIds = [...roleIds].sort();
    for (const entry of [...exact, ...linkPermissions]) {
      const saved = await rolesToPermissions.find(
        only("permissionId", entry.id),
      );
      expect(saved.map(({ roleId }) => roleId).sort()).toEqual(expectedRoleIds);
    }
  };
  const rejectedUpload = uploadFixture();
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
      articleId: first.id,
      ...readerRequest,
    }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileCreate({
      articleId: first.id,
      ...upload(rejectedUpload.file, firstRole.id, 0),
      ...readerRequest,
    }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
      articleId: first.id,
      ...operatorRequest,
    }),
  ).rejects.toMatchObject({ status: 401 });
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileCreate({
      articleId: first.id,
      ...upload(rejectedUpload.file, firstRole.id, 0),
      ...operatorRequest,
    }),
  ).rejects.toMatchObject({ status: 401 });
  expect(await rejectedUpload.rows()).toEqual([]);
  const { file: invalidFile, rows: invalidRows } = uploadFixture();
  const invalidOrder = upload(invalidFile, firstRole.id, -1);
  const clientSelectedPath = {
    file: invalidFile,
    data: { roleId: firstRole.id, orderIndex: 0, path: "/api/blog/articles" },
  };
  for (const data of [invalidOrder, clientSelectedPath]) {
    await expect(
      rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileCreate({
        articleId: first.id,
        ...data,
        ...adminRequest,
      }),
    ).rejects.toMatchObject({ status: 400 });
  }
  const unexpectedField = new FormData();
  unexpectedField.set(
    "data",
    JSON.stringify({ roleId: firstRole.id, orderIndex: 0 }),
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
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
      articleId: "invalid-article-id",
      ...adminRequest,
    }),
  ).rejects.toMatchObject({ status: 400 });
  const nonexistentRole = randomUUID();
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileCreate({
      articleId: first.id,
      ...upload(invalidFile, nonexistentRole, 0),
      ...adminRequest,
    }),
  ).rejects.toMatchObject({ status: 404 });
  expect(await invalidRows()).toEqual([]);
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
      articleId: first.id,
      ...adminRequest,
    }),
  ).resolves.toEqual({ files: [] });
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
      articleId: second.id,
      ...adminRequest,
    }),
  ).resolves.toEqual({ files: [] });

  const firstUpload = uploadFixture();
  const secondUpload = uploadFixture();
  const firstResult =
    await rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileCreate({
      articleId: first.id,
      ...upload(firstUpload.file, firstRole.id, 2),
      ...adminRequest,
    });
  const secondResult =
    await rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileCreate({
      articleId: second.id,
      ...upload(secondUpload.file, secondRole.id, 7),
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
      rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
        articleId: savedLesson.id,
        ...adminRequest,
      }),
    ).resolves.toEqual(safeMetadata);
    expect(await placements.find(only("articleId", savedLesson.id))).toEqual(
      await placements.privatePlacements(savedLesson.id),
    );
    expect(await placements.privatePlacements(savedLesson.id)).toEqual([
      expect.objectContaining({
        fileStorageModuleFileId: id,
        orderIndex,
        variant: "private",
      }),
    ]);
    await expectStoredGrants(id, [readerRole.id]);
    const response = await expectStatus(filesRoute + "/" + id, 200, {
      headers: operatorHeaders(),
    });
    const metadata = JSON.parse(response.body).data;
    expect(metadata.id).toBe(id);
    expect(metadata).not.toHaveProperty("file");
    expect(metadata).not.toHaveProperty("privateDigest");
    await expectStatus(`${filesRoute}/${id}/content`, 404, {
      headers: operatorHeaders(),
    });
    await expectStatus(`/public/${FILE_STORAGE_FOLDER}/${id}`, 404);
    await expect(
      fileStorageModuleFileApi.find({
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
    await expectPrivateDenial(firstPath, 403, secondReader.headers, method);
    await expectPrivateDenial(secondPath, 403, firstReader.headers, method);
    await expectPrivateDenial(firstPath, 403, undefined, method);
  }

  const grantSecondRole = {
    roleId: secondRole.id,
    fileId: firstFile.id,
  };
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate(
      {
        articleId: first.id,
        ...grantSecondRole,
        roleId: nonexistentRole,
        ...adminRequest,
      },
    ),
  ).rejects.toMatchObject({ status: 404 });
  await expectStoredGrants(firstFile.id, [firstRole.id]);
  await expect(
    rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate(
      {
        articleId: second.id,
        ...grantSecondRole,
        ...adminRequest,
      },
    ),
  ).rejects.toMatchObject({ status: 404 });
  await expectPrivateDenial(firstPath, 403, secondReader.headers);
  // Two editors can save the same role at once. Both should observe one
  // complete pair of grants, or no grants after a concurrent revoke.
  for (const action of ["grant", "revoke"] as const) {
    const change = () =>
      (action === "grant"
        ? rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate
        : rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFindByIdRoleFindByIdDelete)(
        {
          articleId: first.id,
          ...grantSecondRole,
          ...adminRequest,
        },
      );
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
      rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
        articleId: first.id,
        ...adminRequest,
      }),
    ).resolves.toEqual(result);
    for (const method of ["GET", "HEAD"] as const) {
      if (action === "grant") {
        await expectPrivate(firstPath, secondReader.headers, method);
      } else {
        await expectPrivateDenial(firstPath, 403, secondReader.headers, method);
      }
      await expectPrivate(firstPath, firstReader.headers, method);
      await expectPrivate(secondPath, secondReader.headers, method);
    }
  }

  const rollbackUpload = uploadFixture();
  const rollback = new Error("Roll back the Blog private file fixture");
  let rolledBackFileId = "";
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const result =
        await subject.blogModuleArticleFindByIdPrivateFileCreate.execute(
          first.id,
          { roleId: firstRole.id, orderIndex: 8 },
          rollbackUpload.file,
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

  await expect(
    rbacModuleSubjectApi.authenticationLogout(adminRequest),
  ).resolves.toEqual({
    ok: true,
  });
  expect(
    (await subject.findById({ id: admin.id }))?.tokensValidAfter,
  ).toBeInstanceOf(Date);
  for (const attempt of [
    () =>
      rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFind({
        articleId: first.id,
        ...adminRequest,
      }),
    () =>
      rbacModuleSubjectApi.blogModuleArticleFindByIdPrivateFileFindByIdRoleCreate(
        {
          articleId: first.id,
          ...grantSecondRole,
          ...adminRequest,
        },
      ),
  ]) {
    const status = await attempt().then(
      () => 200,
      (error: { status?: number }) => error.status,
    );
    expect([401, 403]).toContain(status);
  }
  await expectPrivateDenial(firstPath, 403, secondReader.headers);
});

it("checks exact widget and placement grants on every ordinary read, search and edit", async () => {
  const { subject, actor, assignRole, newRole } = fixtures();
  const { article, articlesToWebsiteBuilderModuleWidgets: placements } =
    subject.modules.blog;
  const widgets = subject.modules.websiteBuilder.widget;
  const { role, subjectsToRoles } = subject.module;
  const { permission } = role.module;
  const [adminRole] = await role.find(only("slug", "admin"));
  const admin = await actor("widget-admin");
  const adminGrant = await assignRole(admin.id, adminRole.id);
  const a = await actor("reader-a");
  const b = await actor("reader-b");
  const audience = await newRole();
  const other = await newRole();
  const member = await assignRole(a.id, audience.id);
  await assignRole(b.id, other.id);
  const adminOptions = { headers: admin.headers };
  const title = "Subscriber section " + randomUUID();
  const content = (marker: string) => ({
    title: { en: title },
    description: {
      en: JSON.stringify({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: marker }] },
        ],
      }),
    },
  });
  const createArticle = async () => {
    const slug = "issue-489-widget-" + randomUUID();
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
  const first = await createArticle();
  const second = await createArticle();
  const createPrivate = async (
    articleId: string,
    roleId: string,
    marker: string,
  ) =>
    withConsistencyTransaction(getDrizzle({}), async () => {
      const pair = await placements.createPublicationWidget({
        visibility: "private",
        articleId,
        orderIndex: 1,
        ...content(marker),
      });
      trackRow(widgets, pair.widget);
      trackRow(placements, pair.placement);
      await subject.publicationGrants.setPlacementRoles(
        [pair.placement],
        [roleId],
        true,
      );
      return pair;
    });
  const marker = randomUUID();
  const revision = randomUUID();
  const intro = trackRow(
    widgets,
    await websiteBuilderModuleWidgetApi.create({
      options: adminOptions,
      data: {
        slug: randomUUID(),
        adminTitle: randomUUID(),
        variant: "content-default",
        ...content("public"),
      },
    }),
  );
  const introLink = trackRow(
    placements,
    await blogModuleArticlesToWebsiteBuilderModuleWidgetsApi.create({
      options: adminOptions,
      data: {
        articleId: first.id,
        websiteBuilderModuleWidgetId: intro.id,
        variant: "default",
        orderIndex: 0,
      },
    }),
  );
  await subject.recordAccess.createPublicReadPermission(widgetRoute, intro.id);
  await subject.recordAccess.createPublicReadPermission(
    placementRoute,
    introLink.id,
  );
  const { placement, widget } = await createPrivate(
    first.id,
    audience.id,
    marker,
  );
  const sibling = await createPrivate(second.id, other.id, randomUUID());
  const detached = await withConsistencyTransaction(
    getDrizzle({}),
    async () => {
      const saved = trackRow(
        widgets,
        await widgets.createPublicationWidget(content(randomUUID())),
      );
      await subject.protectedContent.setRole(
        widgetRoute + "/" + saved.id,
        ["GET"],
        adminRole.id,
        true,
      );
      return saved;
    },
  );
  const widgetPath = widgetRoute + "/" + widget.id;
  const placementPath = placementRoute + "/" + placement.id;
  const read = (reader: typeof a, articleId = first.id) =>
    blogModuleArticlesToWebsiteBuilderModuleWidgetsApi.find({
      ...only("articleId", articleId),
      options: { headers: reader.headers },
    });
  const ids = (rows?: Array<{ id: string }>) => rows?.map((row) => row.id);
  const denied = async (path: string, headers?: HeadersInit) => {
    const response = await request(path, { headers });
    expect(response.status).toBe(403);
    expect(response.headers.get("x-sps-cache")).not.toBe("hit");
    const body = await response.text();
    expect(body).not.toContain(marker);
    expect(body).not.toContain(revision);
    expect(body).not.toContain(title);
  };
  for (const [route, id, publicId, keys] of [
    [
      widgetRoute,
      widget.id,
      intro.id,
      ["createdAt", "id", "slug", "updatedAt"],
    ],
    [
      placementRoute,
      placement.id,
      introLink.id,
      ["createdAt", "id", "orderIndex", "updatedAt"],
    ],
  ] as const) {
    const path = route + "/" + id;
    expect(await permission.find(only("path", path))).toMatchObject([
      { type: "HTTP", method: "GET", path },
    ]);
    const open = await expectStatus(route + "/" + publicId, 200);
    expect(JSON.parse(open.body).data.id).toBe(publicId);
    expect(open.body).not.toContain(marker);
    await denied(path);
    await denied(path, b.headers);
    for (const headers of [a.headers, admin.headers, operatorHeaders()]) {
      const response = await expectStatus(path, 200, { headers });
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(response.headers.get("x-sps-cache")).not.toBe("hit");
      expect(JSON.parse(response.body).data.id).toBe(id);
    }
    const query = new URLSearchParams({
      "filters[and]": JSON.stringify(only("id", id).params?.filters?.and),
    });
    for (const headers of [
      undefined,
      a.headers,
      b.headers,
      admin.headers,
      operatorHeaders(),
    ]) {
      const result = await expectStatus(route + "?" + query, 200, { headers });
      const { metadataOnly, data } = JSON.parse(result.body);
      expect(metadataOnly).toBe(true);
      expect(data).toMatchObject([{ id }]);
      expect(Object.keys(data[0]).sort()).toEqual(keys);
      const count = await expectStatus(route + "/count?" + query, 200, {
        headers,
      });
      expect(JSON.parse(count.body).data).toEqual(1);
    }
  }

  expect(ids(await read(a))).toEqual([introLink.id, placement.id]);
  expect(ids(await read(b))).toEqual([introLink.id]);
  expect(ids(await read(a, second.id))).toEqual([]);
  expect(ids(await read(b, second.id))).toEqual([sibling.placement.id]);
  const byWidget =
    await blogModuleArticlesToWebsiteBuilderModuleWidgetsApi.find({
      ...only("websiteBuilderModuleWidgetId", widget.id),
      metadataOnly: true,
    });
  expect(byWidget).toEqual([
    {
      id: placement.id,
      orderIndex: 1,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    },
  ]);
  const search = only("title->>en", title);
  const adminRows = await websiteBuilderModuleWidgetApi.find({
    ...search,
    options: adminOptions,
  });
  expect(ids(adminRows)?.sort()).toEqual(
    [intro.id, widget.id, sibling.widget.id, detached.id].sort(),
  );
  expect(
    await websiteBuilderModuleWidgetApi.count({
      ...search,
      options: adminOptions,
    }),
  ).toBe(4);
  expect(
    await websiteBuilderModuleWidgetApi.find({
      params: { ...search.params, offset: 1, limit: 1 },
      options: adminOptions,
    }),
  ).toEqual(adminRows?.slice(1, 2));
  expect(await websiteBuilderModuleWidgetApi.count(search)).toBe(1);
  expect(ids(await websiteBuilderModuleWidgetApi.find(search))).toEqual([
    intro.id,
  ]);
  for (const [reader, allowed] of [
    [a, widget],
    [b, sibling.widget],
  ] as const) {
    const options = { headers: reader.headers };
    expect(
      await websiteBuilderModuleWidgetApi.count({ ...search, options }),
    ).toBe(2);
    expect(
      ids(
        await websiteBuilderModuleWidgetApi.find({
          ...search,
          options,
          metadataOnly: true,
        }),
      )?.sort(),
    ).toEqual([intro.id, allowed.id].sort());
    await denied(widgetRoute + "/" + detached.id, reader.headers);
  }

  const sort = {
    params: {
      filters: {
        and: [
          {
            column: "id",
            method: "inArray",
            value: [intro.id, widget.id, detached.id],
          },
        ],
      },
      orderBy: { and: [{ column: "adminTitle", method: "asc" }] },
    },
  };
  expect(
    ids(
      await websiteBuilderModuleWidgetApi.find({ ...sort, metadataOnly: true }),
    ),
  ).toEqual([intro.id]);
  expect(await websiteBuilderModuleWidgetApi.count(sort)).toBe(1);
  const saved = await websiteBuilderModuleWidgetApi.update({
    id: widget.id,
    data: content(revision),
    options: adminOptions,
  });
  expect(saved).toMatchObject({
    ...content(revision),
    variant: widget.variant,
  });
  await blogModuleArticlesToWebsiteBuilderModuleWidgetsApi.update({
    id: placement.id,
    data: { orderIndex: 2 },
    options: adminOptions,
  });
  expect((await read(a))?.map((row) => row.orderIndex)).toEqual([0, 2]);
  const updated = await websiteBuilderModuleWidgetApi.findById({
    id: widget.id,
    options: { headers: a.headers },
  });
  expect(JSON.stringify(updated)).toContain(revision);
  expect(JSON.stringify(updated)).not.toContain(marker);
  await expect(
    websiteBuilderModuleWidgetApi.update({
      id: widget.id,
      data: content("unauthorized edit"),
      options: { headers: a.headers },
    }),
  ).rejects.toMatchObject({ status: 403 });
  expect(
    await websiteBuilderModuleWidgetApi.findById({
      id: widget.id,
      options: adminOptions,
    }),
  ).toEqual(updated);

  // The placement and its target have independent permissions.
  await subject.protectedContent.setRole(
    placementPath,
    ["GET"],
    other.id,
    true,
  );
  expect(ids(await read(b))).toEqual([introLink.id, placement.id]);
  await denied(widgetPath, b.headers);
  await subject.protectedContent.setRole(widgetPath, ["GET"], other.id, true);
  expect(
    await websiteBuilderModuleWidgetApi.findById({
      id: widget.id,
      options: { headers: b.headers },
    }),
  ).toEqual(updated);
  await subject.protectedContent.setRole(widgetPath, ["GET"], other.id, false);
  await denied(widgetPath, b.headers);
  await subject.protectedContent.setRole(
    placementPath,
    ["GET"],
    other.id,
    false,
  );
  expect(ids(await read(b))).toEqual([introLink.id]);

  await subjectsToRoles.delete({ id: adminGrant.id });
  await denied(widgetPath, admin.headers);
  await denied(widgetRoute + "/" + detached.id, admin.headers);
  expect(
    await websiteBuilderModuleWidgetApi.count({
      ...search,
      options: adminOptions,
    }),
  ).toBe(1);
  await expect(
    websiteBuilderModuleWidgetApi.update({
      id: widget.id,
      data: content("revoked admin"),
      options: adminOptions,
    }),
  ).rejects.toMatchObject({ status: 403 });
  await subjectsToRoles.delete({ id: member.id });
  await denied(widgetPath, a.headers);
  await denied(placementPath, a.headers);
  expect(ids(await read(a))).toEqual([introLink.id]);
  await subject.publicationGrants.setPlacementRoles(
    [placement],
    [audience.id],
    false,
  );
  for (const path of [placementPath, widgetPath]) {
    expect(await permission.find(only("path", path))).toEqual([]);
    await denied(path);
    await denied(path, a.headers);
  }
});
