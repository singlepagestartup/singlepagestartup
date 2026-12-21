import { randomUUID } from "node:crypto";
import {
  createAppAssembly,
  withConsistencyTransaction,
  registerRecordRoute,
  registerAdministrativeRoute,
} from "@sps/shared-backend-api";
import { route as chatRoute } from "@sps/social/models/chat/sdk/model";
import { route as messageRoute } from "@sps/social/models/message/sdk/model";
import { route as threadMessageRoute } from "@sps/social/relations/threads-to-messages/sdk/model";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { DATABASE_OPTIONS, KV_PROVIDER } from "@sps/shared-utils";
import { bootstrap } from "../../../../bootstrap";
import { Service as Grants } from "../../../startup/social-module/chat/grants";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("records one creator atomically and keeps chat membership independent of ownership", async () => {
  registerRecordRoute(chatRoute);
  registerRecordRoute(threadMessageRoute);
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const { service } = await bootstrap(createAppAssembly());
  const rollback = new Error("Rollback chat ownership fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await service.create({ data: {} });
      const member = await service.create({ data: {} });
      const creatorProfile = await service.modules.social.profile.create({
        data: {},
      });
      await service.module.subjectsToSocialModuleProfiles.create({
        data: { subjectId: owner.id, socialModuleProfileId: creatorProfile.id },
      });
      const { socialModuleChat: chat, socialModuleDefaultThread: thread } =
        await service.socialModuleChatLifecycleCreateChatWithDefaultThread({
          subjectId: owner.id,
          data: { variant: "ai-chat" },
          autoBootstrapProfile: false,
        });
      expect(thread.id).toBeTruthy();
      const ownerRole = await service.protectedContent.personalRoleId(owner.id);
      const legacyMessage = await service.modules.social.message.create({
        data: { description: "Legacy message" },
      });
      await service.modules.social.chatsToMessages.create({
        data: { chatId: chat.id, messageId: legacyMessage.id },
      });
      await service.protectedContent.issueRecordPermissions(
        [`${messageRoute}/${legacyMessage.id}`],
        [ownerRole],
      );
      const normalized =
        await service.socialModuleChatNormalizeMessageThreadPlacement({
          chatId: chat.id,
          threadId: thread.id,
          messageId: legacyMessage.id,
        });
      const normalizedPath = `${threadMessageRoute}/${normalized.id}`;
      await expect(
        service.isAuthorizedService.canReadRecord(owner.id, normalizedPath),
      ).resolves.toBe(true);
      await service.repository.removeRecordPermissions([normalizedPath]);
      await expect(
        service.socialModuleChatNormalizeMessageThreadPlacement({
          chatId: chat.id,
          threadId: thread.id,
          messageId: legacyMessage.id,
        }),
      ).resolves.toMatchObject({ id: normalized.id });
      await expect(
        service.isAuthorizedService.canReadRecord(owner.id, normalizedPath),
      ).resolves.toBe(false);
      const memberProfile = await service.modules.social.profile.create({
        data: {},
      });
      await service.module.subjectsToSocialModuleProfiles.create({
        data: { subjectId: member.id, socialModuleProfileId: memberProfile.id },
      });
      await service.modules.social.profilesToChats.create({
        data: { chatId: chat.id, profileId: memberProfile.id },
      });
      await expect(
        service.chatOwnership.assertOwner(owner.id, chat.id),
      ).resolves.toBeUndefined();
      await expect(
        service.chatOwnership.assertOwner(member.id, chat.id),
      ).rejects.toThrow("Forbidden");
      const slug = randomUUID();
      await expect(
        service.chatOwnership.create(randomUUID(), { slug }),
      ).rejects.toThrow();
      await expect(
        service.modules.social.chat.find({
          params: {
            filters: { and: [{ column: "slug", method: "eq", value: slug }] },
          },
        }),
      ).resolves.toEqual([]);
      const legacy = await service.modules.social.chat.create({
        data: { variant: "default" },
      });
      await service.module.subjectsToSocialModuleChats.create({
        data: {
          subjectId: owner.id,
          socialModuleChatId: legacy.id,
          variant: "owner",
        },
      });
      await service.modules.social.profilesToChats.create({
        data: { chatId: legacy.id, profileId: creatorProfile.id },
      });
      await service.modules.social.profilesToChats.create({
        data: { chatId: legacy.id, profileId: memberProfile.id },
      });
      const grants = new Grants(service);
      const path = `${chatRoute}/${legacy.id}`;
      await expect(grants.convert(legacy.id)).resolves.toMatchObject({
        status: "eligible",
      });
      await expect(
        service.isAuthorizedService.canReadRecord(owner.id, path),
      ).resolves.toBe(false);
      await expect(grants.convert(legacy.id, true)).resolves.toMatchObject({
        status: "converted",
      });
      await expect(
        service.isAuthorizedService.canReadRecord(owner.id, path),
      ).resolves.toBe(true);
      await expect(
        service.isAuthorizedService.canReadRecord(member.id, path),
      ).resolves.toBe(true);
      await expect(
        service.isAuthorizedService.canReadRecord(undefined, path),
      ).resolves.toBe(false);
      await service.repository.removeRecordPermissions([path]);
      await expect(grants.convert(legacy.id, true)).resolves.toMatchObject({
        status: "already-managed",
      });
      await expect(
        service.isAuthorizedService.canReadRecord(owner.id, path),
      ).resolves.toBe(false);
      const publicPath = `${chatRoute}/${randomUUID()}`;
      const adminCollection = "/api/acl-test/protected-admin";
      registerRecordRoute(adminCollection);
      registerAdministrativeRoute(adminCollection + "/:uuid", "GET");
      const adminPath = `${adminCollection}/${randomUUID()}`;
      await service.repository.issueRecordPermissions([publicPath, adminPath]);
      await expect(
        service.isAuthorizedService.canReadRecords(undefined, [
          publicPath,
          adminPath,
          path,
        ]),
      ).resolves.toEqual(new Set([publicPath]));
      const role = await service.protectedContent.personalRoleId(member.id);
      await service.protectedContent.setRole(publicPath, ["GET"], role, true);
      await expect(
        service.isAuthorizedService.canReadRecords(member.id, [
          publicPath,
          adminPath,
          path,
        ]),
      ).resolves.toEqual(new Set([publicPath]));
      await expect(
        service.isAuthorizedService.canReadRecord(undefined, publicPath),
      ).resolves.toBe(false);
      const root =
        await service.module.role.module.permission.resolveRootPermission(
          "HTTP",
        );
      expect(root).toBeDefined();
      await service.module.role.module.rolesToPermissions.create({
        data: { roleId: role, permissionId: root!.id },
      });
      await expect(
        service.isAuthorizedService.canReadRecords(member.id, [
          publicPath,
          adminPath,
          path,
        ]),
      ).resolves.toEqual(new Set([publicPath, adminPath, path]));
      const assignment = await service.module.subjectsToRoles.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: member.id },
              { column: "roleId", method: "eq", value: role },
            ],
          },
        },
      });
      await service.module.subjectsToRoles.delete({ id: assignment[0].id });
      await expect(
        service.isAuthorizedService.canReadRecords(member.id, [
          publicPath,
          adminPath,
          path,
        ]),
      ).resolves.toEqual(new Set());
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
