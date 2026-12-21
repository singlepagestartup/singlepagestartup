/**
 * BDD Suite: Exact personal content grants.
 * Given: a legacy private File with an owner association and a new uploaded attachment.
 * When: personal grants are initialized, revoked, or converted again.
 * Then: only the current role on the matching subject-scoped path opens the bytes.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  DATABASE_OPTIONS,
  KV_PROVIDER,
  RBAC_JWT_SECRET,
} from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model";
import { RequestSignedInSubject } from "@sps/rbac/models/subject/backend/app/middlewares";
import { Handler } from "../../controller/startup/protected-file";
import { configureSubjectRecordAccess, createService } from "../../bootstrap";
import { storeCustomerWorkAttachment } from "./ecommerce/customer-work/media";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("converts an unambiguous owner once and denies revoked, cross-subject and shared-file access", async () => {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const assembly = createAppAssembly();
  const subject = createService(assembly);
  configureSubjectRecordAccess(assembly);
  const access = subject.protectedFile;
  const files = subject.modules.fileStorage.file;
  const ownership = subject.module.subjectsToFileStorageModuleFiles;
  const previousDirectory = process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
  const directory = await mkdtemp(join(tmpdir(), "sps-personal-file-grants-"));
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = directory;
  const rollback = new Error("Rollback personal file grant fixtures");
  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const owner = await subject.create({ data: { variant: "default" } });
        const peer = await subject.create({ data: { variant: "default" } });
        const own = (fileId: string, subjectId = owner.id) =>
          ownership.create({
            data: {
              subjectId,
              fileStorageModuleFileId: fileId,
              variant: "owner",
            },
          });
        const read = (fileId: string, subjectId = owner.id, method = "GET") =>
          access.content({
            subjectId,
            fileId,
            current: false,
            request: new Request("http://localhost/content", { method }),
          });
        const legacy = await files.createPrivateFile(
          new File(["legacy"], "legacy.txt"),
          "default",
        );
        await own(legacy.id);
        const path = protectedFileContentPath(owner.id, legacy.id);
        await expect(read(legacy.id)).rejects.toThrow("File not found");
        await expect(
          access.convertPersonalFile(legacy.id),
        ).resolves.toMatchObject({ status: "eligible" });
        expect(
          (await subject.protectedContent.grants([path], ["GET", "HEAD"]))
            .permissions,
        ).toEqual([]);
        await expect(read(legacy.id)).rejects.toThrow("File not found");
        await expect(
          access.convertPersonalFile(legacy.id, true),
        ).resolves.toMatchObject({ status: "converted" });
        expect(await (await read(legacy.id)).text()).toBe("legacy");
        expect((await read(legacy.id, owner.id, "HEAD")).status).toBe(200);
        await expect(read(legacy.id, peer.id)).rejects.toThrow(
          "File not found",
        );
        const app = new Hono();
        app.get(
          "/:id/file-storage-module/files/:fileId/content",
          new RequestSignedInSubject().init({
            allowCurrentSubject: true,
            getSubjectId: (token) =>
              subject.protectedContent.currentSubjectId(token),
            isAuthenticated: (id, current) =>
              subject.protectedContent.isAuthenticated(id, current),
          }),
          (c) => new Handler(access).execute(c),
        );
        const token = await signJwt(
          { subjectId: peer.id, type: "access", lifetimeInSeconds: 300 },
          RBAC_JWT_SECRET!,
        );
        expect(
          (
            await app.request(path.slice("/api/rbac/subjects".length), {
              headers: { Authorization: `Bearer ${token}` },
            })
          ).status,
        ).toBe(401);

        const role = await subject.protectedContent.existingPersonalRoleId(
          owner.id,
        );
        await subject.protectedContent.setRole(
          path,
          ["GET", "HEAD"],
          role,
          false,
        );
        await own(legacy.id, peer.id);
        await expect(
          access.convertPersonalFile(legacy.id, true),
        ).resolves.toMatchObject({ status: "already-managed" });
        await expect(read(legacy.id)).rejects.toThrow("File not found");
        await expect(read(legacy.id, peer.id)).rejects.toThrow(
          "File not found",
        );
        await expect(read(legacy.id, owner.id, "HEAD")).rejects.toThrow(
          "File not found",
        );

        const existing = await files.createPrivateFile(
          new File(["grant"], "existing.txt"),
          "default",
        );
        await own(existing.id);
        const foreignPath = protectedFileContentPath(peer.id, existing.id);
        await subject.protectedContent.setRole(
          foreignPath,
          ["GET"],
          role,
          true,
        );
        await expect(
          access.convertPersonalFile(existing.id, true),
        ).resolves.toMatchObject({ status: "existing-permissions" });
        await expect(read(existing.id)).rejects.toThrow("File not found");

        const article = await subject.modules.blog.article.create({ data: {} });
        const shared = await files.createPrivateFile(
          new File(["article"], "shared.txt"),
          "default",
        );
        await own(shared.id);
        await subject.modules.blog.articlesToFileStorageModuleFiles.create({
          data: {
            articleId: article.id,
            fileStorageModuleFileId: shared.id,
            variant: "private",
          },
        });
        await expect(
          access.convertPersonalFile(shared.id, true),
        ).resolves.toMatchObject({ status: "ambiguous" });

        const fresh = await storeCustomerWorkAttachment(
          subject,
          {
            name: "fresh.txt",
            mimeType: "application/octet-stream",
            bytes: new TextEncoder().encode("fresh"),
          },
          owner.id,
        );
        expect(await (await read(fresh.id)).text()).toBe("fresh");
        await subject.protectedContent.setRole(
          protectedFileContentPath(owner.id, fresh.id),
          ["GET", "HEAD"],
          role,
          false,
        );
        await expect(read(fresh.id)).rejects.toThrow("File not found");
        await expect(
          access.convertPersonalFile(fresh.id, true),
        ).resolves.toMatchObject({ status: "already-managed" });
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  } finally {
    if (previousDirectory === undefined)
      delete process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
    else process.env.FILE_STORAGE_PRIVATE_DIRECTORY = previousDirectory;
    await rm(directory, { recursive: true, force: true });
  }
}, 40_000);
