import type { TChatSettingsOperation } from "@sps/rbac/models/subject/sdk/model/src/lib/chat-access";
import { workAccounts } from "../../../test-utils/work-accounts";
import {
  connectAgentProvider,
  useOfflineInputCount,
} from "../../../test-utils/agent-provider";
import { checkChatCover } from "./chat-cover";
import { checkTaskChatScope } from "./task-chat-scope";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { createScenarioAssembly } from "../../../test-utils/assembly";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Service as ChatGrants } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/social-module/chat/grants";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import {
  RequestCustomerWorkChat,
  RequestSubjectIdOwner,
} from "@sps/rbac/models/subject/backend/app/middlewares";
import { createService as createWorker } from "@sps/rbac/models/execution/backend/app/api/src/lib/bootstrap";
import { Handler as SocialActions } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/action/find";
import { Handler as SocialMessageCreate } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/profile/find-by-id/chat/find-by-id/message/create";
import { Handler as AddMember } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/chat/find-by-id/profile/create";
import { Handler as RemoveMember } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/chat/find-by-id/profile/delete";
import { Handler as SearchMembers } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/social-module/chat/find-by-id/profile/search";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";

it("transfers an eligible task between a manager and an agent without losing conversation scope", async () => {
  const rollback = new Error("Rollback isolated CRM test data");
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const subject = createService(createScenarioAssembly());
        const { billing, crm, ecommerce, social } = subject.modules;
        social.message.configureDelivery({
          created: (messageId) => subject.messageDelivery.publish(messageId),
          linked: (messageId) => subject.messageDelivery.linked(messageId),
        });
        const owner = await subject.create({ data: {} });
        const buyer = await subject.create({ data: {} });
        const outsider = await subject.create({ data: {} });
        const otherManager = await subject.create({ data: {} });
        const ownerProfile = await social.profile.create({
          data: { title: { ru: "Менеджер магазина" } },
        });
        await subject.module.subjectsToSocialModuleProfiles.create({
          data: { subjectId: owner.id, socialModuleProfileId: ownerProfile.id },
        });
        const store = await ecommerce.store.create({ data: {} });
        const storeId = store.id;
        await subject.module.subjectsToEcommerceModuleStores.create({
          data: {
            subjectId: owner.id,
            ecommerceModuleStoreId: storeId,
            variant: "owner",
          },
        });
        const employee =
          await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
            owner.id,
            {
              storeId,
              name: "Консультант",
              operationKey: randomUUID(),
            },
          );
        if (employee.kind !== "create-employee")
          throw new Error("Missing consultation employee");
        const agent = employee.data;
        const {
          open: openAccount,
          usd,
          storeWallet,
        } = await workAccounts(subject, storeId, owner.id);
        await openAccount(agent.id);
        await billing.walletsToCurrencies.applyDelta(storeWallet, usd.id, "10");
        await subject.module.subjectsToEcommerceModuleStores.create({
          data: {
            subjectId: otherManager.id,
            ecommerceModuleStoreId: storeId,
            variant: "crm-manager",
          },
        });
        const product = await ecommerce.product.create({
          data: {
            adminTitle: "Consultation",
            kind: "service",
            type: "one_off",
          },
        });
        await subject.module.subjectsToEcommerceModuleProducts.create({
          data: {
            subjectId: owner.id,
            ecommerceModuleProductId: product.id,
            variant: "owner",
          },
        });
        await subject.module.subjectsToEcommerceModuleProducts.create({
          data: {
            subjectId: agent.id,
            ecommerceModuleProductId: product.id,
            variant: "store-expert",
          },
        });
        const offer = await ecommerce.storesToProducts.create({
          data: {
            storeId,
            productId: product.id,
            sku: randomUUID(),
            settings: { standalone: true },
          },
        });
        await subject.ecommerceCatalog.setAttribute({
          subjectId: owner.id,
          data: {
            owner: { type: "store", id: store.id },
            key: "work_request_reserve_usd",
            field: "number",
            number: "1",
          },
        });
        const funnel = await ecommerce.storesToCrmModuleFunnels.save({
          storeId,
          operationKey: randomUUID(),
          kind: "consultation",
          name: "CRM handoff",

          definition: {
            initialStageId: "answer",
            stages: [
              {
                id: "answer",
                name: "Answer",
                defaultAssigneeSubjectId: agent.id,
                actions: [],
              },
            ],
          },
        });
        async function open(customerId: string, title: string, legacy = false) {
          const task = await crm.task.open({
            storeId,
            funnelId: funnel.id,
            offerId: offer.id,
            productId: product.id,
            customerId,
            actorId: customerId,
            operationKey: legacy ? `store-test:${randomUUID()}` : randomUUID(),
          });
          const profile =
            customerId === owner.id
              ? ownerProfile
              : await social.profile.create({
                  data: { title: { ru: title } },
                });
          if (customerId !== owner.id) {
            await subject.module.subjectsToSocialModuleProfiles.create({
              data: {
                subjectId: customerId,
                socialModuleProfileId: profile.id,
              },
            });
          }
          const chat = await subject.chatOwnership.create(owner.id, {
            variant: "customer-work",
            title,
          });
          const thread = await social.thread.create({ data: { title } });
          await social.profilesToChats.create({
            data: { chatId: chat.id, profileId: profile.id },
          });
          if (profile.id !== ownerProfile.id) {
            await social.profilesToChats.create({
              data: { chatId: chat.id, profileId: ownerProfile.id },
            });
          }
          await social.chatsToThreads.create({
            data: { chatId: chat.id, threadId: thread.id },
          });
          await social.threadsToCrmModuleTasks.create({
            data: { threadId: thread.id, crmModuleTaskId: task.id },
          });
          const grants = new ChatGrants(subject);
          await grants.grantScoped(customerId, chat.id);
          await grants.grantScoped(owner.id, chat.id);
          const scope = {
            storeId,
            taskId: task.id,
            chatId: chat.id,
            threadId: thread.id,
          };
          const assigned = await crm.task.assign({
            ...scope,
            actorId: owner.id,
            assigneeId: agent.id,
            assigneeKind: "ai",
            expectedRevision: task.revision,
            operationKey: randomUUID(),
          });
          await subject.customerWork.ensureAssignedAgentInThread(assigned);
          return { ...scope, profileId: profile.id };
        }
        async function assign(
          scope: Awaited<ReturnType<typeof open>>,
          assigneeId: string,
        ) {
          const before = await crm.task.get(scope);
          return subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
            owner.id,
            {
              ...scope,
              assigneeId,
              expectedRevision: before.revision,
              operationKey: randomUUID(),
            },
          );
        }
        const scope = await open(buyer.id, "Имя покупателя");
        await checkChatCover(subject, {
          chatId: scope.chatId,
          ownerId: owner.id,
          buyerId: buyer.id,
          buyerProfileId: scope.profileId,
          outsiderId: outsider.id,
        });
        assert.deepEqual(
          new Set(
            (
              await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
                owner.id,
                scope,
              )
            ).assignmentCandidates?.map(({ id }) => id),
          ),
          new Set([agent.id, owner.id]),
        );
        await assert.rejects(assign(scope, otherManager.id));
        assert.equal(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
              owner.id,
              scope,
            )
          ).task.customerName,
          "Имя покупателя",
        );
        assert.equal(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
              owner.id,
              { storeId },
            )
          ).items[0]?.customerName,
          "Имя покупателя",
        );
        assert.equal(
          (await subject.customerWork.view(buyer.id, scope)).canRequestManager,
          true,
        );
        const handoff = {
          ...scope,
          operation: "handoff" as const,
          operationKey: randomUUID(),
        };
        const pending = await subject.customerWork.execute(buyer.id, handoff);
        assert.equal(pending.awaitingManager, true);
        assert.equal(
          (await subject.customerWork.execute(buyer.id, handoff))
            .awaitingManager,
          true,
        );
        assert.equal(
          await subject.customerWork.isAwaitingManager(
            await crm.task.get(scope),
          ),
          true,
        );
        assert.equal(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
              owner.id,
              scope,
            )
          ).awaitingManager,
          true,
        );
        await subject.customerWork.execute(buyer.id, {
          ...scope,
          operation: "message",
          operationKey: randomUUID(),
          text: "Buyer before a manager",
        });
        assert.equal((await crm.task.get(scope)).assigneeId, null);
        assert.deepEqual(
          await subject.customerWork.listPendingWork({ taskId: scope.taskId }),
          [],
        );
        await assert.rejects(
          subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
            outsider.id,
            scope,
          ),
          /Store CRM access/,
        );
        await assign(scope, owner.id);
        assert.equal(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
              owner.id,
              scope,
            )
          ).canSend,
          true,
        );
        assert.equal(
          (await subject.customerWork.view(buyer.id, scope)).awaitingManager,
          false,
        );
        const reply =
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
            owner.id,
            scope,
            {
              operationKey: randomUUID(),
              text: "Store staff reply",
            },
          );
        expect(reply.metadata?.customerWorkStaffSubjectId).toBe(owner.id);
        await subject.customerWork.execute(buyer.id, {
          ...scope,
          operation: "message",
          operationKey: randomUUID(),
          text: "Buyer under a manager",
        });
        const upload = await subject.customerWork.messageFromThread({
          customerId: buyer.id,
          chatId: scope.chatId,
          threadId: scope.threadId,
          profileId: scope.profileId,
          text: "",
          hasAttachments: true,
          attachments: [
            new File(
              [
                new Uint8Array(
                  await readFile("apps/host/styles/fonts/Primary/Regular.ttf"),
                ),
              ],
              "buyer-font.ttf",
              { type: "font/ttf" },
            ),
          ],
        });
        assert.ok(upload);
        assert.equal(
          await subject.customerWork.pendingForMessage({
            messageId: upload.id,
            threadId: scope.threadId,
          }),
          null,
        );
        const threadMessages = () =>
          social.threadsToMessages.find({
            params: {
              filters: {
                and: [
                  { column: "threadId", method: "eq", value: scope.threadId },
                ],
              },
            },
          });
        const beforeReturn = await threadMessages();
        assert.ok(
          beforeReturn.some(({ messageId }) => messageId === upload.id),
        );
        assert.deepEqual(
          await subject.customerWork.listPendingWork({ taskId: scope.taskId }),
          [],
        );
        const before = await crm.task.get(scope);
        const giveToAgent = {
          kind: "assign" as const,
          assignment: {
            storeId,
            taskId: scope.taskId,
            assigneeId: agent.id,
            expectedRevision: before.revision,
            operationKey: randomUUID(),
          },
        };
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
          owner.id,
          giveToAgent.assignment,
        );
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdAssigneeUpdate.execute(
          owner.id,
          giveToAgent.assignment,
        );
        assert.deepEqual(
          await subject.customerWork.workFunding(await crm.task.get(scope)),
          { payer: "store-owner", currencyId: usd.id, reserveUsd: "1" },
        );
        const work = await subject.customerWork.listPendingWork({
          taskId: scope.taskId,
        });
        assert.equal(work.length, 1);
        assert.equal(work[0].assigneeId, agent.id);
        const context = await subject.customerWork.contextForRun(work[0]);
        assert.ok(
          context.attachments.some(
            ({ messageId, name }) =>
              messageId === upload.id && name === "buyer-font.ttf",
          ),
        );
        assert.ok(
          context.messages.some(
            ({ role, content }) =>
              role === "user" && /buyer-font\.ttf/.test(content),
          ),
        );
        assert.match(
          context.messages.at(-1)?.content ?? "",
          /follow the current stage/i,
        );
        assert.deepEqual(
          new Set((await threadMessages()).map(({ messageId }) => messageId)),
          new Set(beforeReturn.map(({ messageId }) => messageId)),
        );
        assert.equal(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
              owner.id,
              scope,
            )
          ).canSend,
          true,
        );
        assert.equal(
          (await subject.customerWork.view(buyer.id, scope)).canRequestManager,
          true,
        );
        await assign(scope, owner.id);
        await assign(scope, agent.id);
        await subject.customerWork.ack(work[0]);
        const latestWork = await subject.customerWork.listPendingWork({
          taskId: scope.taskId,
        });
        assert.equal(latestWork.length, 1);
        assert.notEqual(latestWork[0].eventId, work[0].eventId);
        await assert.rejects(
          subject.customerWork.deliverReply({
            ...work[0],
            text: "Obsolete assignment",
          }),
        );
        const agentReply = {
          ...latestWork[0],
          text: "Font received.",
        };
        const firstReply = await subject.customerWork.deliverReply(agentReply);
        assert.deepEqual(
          await subject.customerWork.deliverReply(agentReply),
          firstReply,
        );
        const checkHandback = async (taskId = scope.taskId) => {
          const reviews = await subject.customerWork.listPendingWork({
            taskId,
          });
          assert.equal(reviews.length, 1);
          assert.equal(reviews[0].assigneeId, agent.id);
          assert.equal(reviews[0].messageId, undefined);
          const handback = await crm.tasksToStages.findByIdEvent({
            id: reviews[0].eventId,
          });
          assert.equal(handback?.kind, "customer-work-resumed");
          assert.equal(handback?.detail.messageId, undefined);
          await subject.customerWork.ack(reviews[0]);
        };
        await subject.customerWork.ack(latestWork[0]);
        await assign(scope, owner.id);
        await assign(scope, agent.id);
        await checkHandback();
        await assign(scope, owner.id);
        await subject.customerWork.execute(buyer.id, {
          ...scope,
          operation: "message",
          operationKey: randomUUID(),
          text: "Is the font ready?",
        });
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
          owner.id,
          scope,
          {
            operationKey: randomUUID(),
            text: "Yes, thank you.",
          },
        );
        await assign(scope, agent.id);
        await checkHandback();

        const thread = await social.thread.create({
          data: { title: "Доставка", variant: "custom" },
        });
        const customPlacement = await social.chatsToThreads.create({
          data: {
            chatId: scope.chatId,
            threadId: thread.id,
            variant: "custom",
            orderIndex: -1,
          },
        });
        await new ChatGrants(subject).newThread(
          scope.chatId,
          thread.id,
          customPlacement.id,
        );
        const memberRouter = new Hono();
        const chatPath =
          "/subjects/:id/social-module/chats/:socialModuleChatId";
        const authenticated = new RequestSubjectIdOwner().init({
          requireJwt: true,
          activeSubjectId: (token) =>
            subject.isAuthorizedService.getSubjectId(token),
        });
        const settingsAccess = new RequestCustomerWorkChat(
          subject.customerWork,
        );
        memberRouter.get(
          chatPath + "/profiles/search",
          authenticated,
          settingsAccess.init(false, "members"),
          (c, next) => new SearchMembers(subject).execute(c, next),
        );
        memberRouter.post(
          chatPath + "/profiles",
          authenticated,
          settingsAccess.init(true, "members"),
          (c, next) => new AddMember(subject).execute(c, next),
        );
        memberRouter.delete(
          chatPath + "/profiles/:socialModuleProfileId",
          authenticated,
          settingsAccess.init(true, "members"),
          (c, next) => new RemoveMember(subject).execute(c, next),
        );
        const changeMember = async (
          actorId: string,
          profileId: string,
          remove = false,
        ) => {
          const token = await signJwt(
            { subjectId: actorId, type: "access", lifetimeInSeconds: 600 },
            RBAC_JWT_SECRET!,
          );
          const body = new FormData();
          body.set(
            "data",
            JSON.stringify({ socialModuleProfileId: profileId }),
          );
          const path =
            "/subjects/" +
            actorId +
            "/social-module/chats/" +
            scope.chatId +
            "/profiles";
          return memberRouter.request(remove ? path + "/" + profileId : path, {
            method: remove ? "DELETE" : "POST",
            headers: { Authorization: "Bearer " + token },
            body: remove ? undefined : body,
          });
        };
        const authorize = (
          actorId: string,
          operation: TChatSettingsOperation | undefined,
          targetThread?: string,
        ) =>
          subject.customerWork.assertChatAccess({
            subjectId: actorId,
            chatId: scope.chatId,
            edit: true,
            threadId: targetThread,
            settingsOperation: operation,
          });
        const settings = subject.taskChatSettings;
        const managerSettings = await settings.presentation(
          owner.id,
          scope.chatId,
        );
        assert.equal(managerSettings.storeMembership?.variant, "owner");
        assert.equal(managerSettings.mainThreadId, scope.threadId);
        assert.ok(
          managerSettings.protectedProfileIds?.includes(scope.profileId),
        );
        const executor = await subject.storeEmployees.agentProfile(agent.id);
        assert.ok(
          executor && managerSettings.protectedProfileIds.includes(executor.id),
        );
        assert.equal(
          (await settings.presentation(buyer.id, scope.chatId)).storeMembership,
          undefined,
        );
        await authorize(owner.id, "update-chat");
        for (const operation of [
          "update-chat",
          "members",
          "create-thread",
          "update-thread",
          "delete-thread",
          "delete-chat",
        ] as const) {
          await assert.rejects(
            authorize(otherManager.id, operation, thread.id),
            /Not Found error. The customer conversation could not be found/,
          );
          await assert.rejects(
            authorize(buyer.id, operation, thread.id),
            /This task conversation must be preserved/,
          );
        }
        assert.equal(
          (await settings.presentation(otherManager.id, scope.chatId))
            .storeMembership,
          undefined,
        );
        await authorize(owner.id, "create-thread");
        await authorize(owner.id, "update-thread", thread.id);
        await authorize(owner.id, "delete-thread", thread.id);
        await assert.rejects(
          authorize(owner.id, "delete-thread", scope.threadId),
          /primary task discussion/,
        );
        await assert.rejects(authorize(owner.id, undefined), /Forbidden/);
        await assert.rejects(authorize(buyer.id, "update-chat"), /Forbidden/);
        await assert.rejects(
          authorize(outsider.id, "update-chat"),
          /Not Found/,
        );
        const eligible = await subject.create({ data: {} });
        const eligibleProfile = await subject.storeEmployees.ensureActorProfile(
          eligible.id,
        );
        const foreignProfile = await subject.storeEmployees.ensureActorProfile(
          outsider.id,
        );
        await subject.module.subjectsToEcommerceModuleStores.create({
          data: {
            subjectId: eligible.id,
            ecommerceModuleStoreId: storeId,
            variant: "crm-worker",
          },
        });
        for (const id of [eligibleProfile, foreignProfile]) {
          await social.profile.update({
            id,
            data: { adminTitle: "Chat roster fixture" },
          });
        }
        const searchToken = await signJwt(
          { subjectId: owner.id, type: "access", lifetimeInSeconds: 600 },
          RBAC_JWT_SECRET!,
        );
        const search = await memberRouter.request(
          "/subjects/" +
            owner.id +
            "/social-module/chats/" +
            scope.chatId +
            "/profiles/search?q=Chat%20roster%20fixture",
          { headers: { Authorization: "Bearer " + searchToken } },
        );
        assert.equal(search.status, 200, await search.clone().text());
        const candidates = (await search.json()).data;
        expect(candidates).toEqual([
          expect.objectContaining({ id: eligibleProfile }),
        ]);
        expect(candidates[0]).not.toHaveProperty("adminTitle");
        const added = await changeMember(owner.id, eligibleProfile);
        assert.equal(added.status, 200, await added.clone().text());
        assert.equal((await added.json()).data.variant, "participant");
        await assert.rejects(
          authorize(eligible.id, "update-chat"),
          /Forbidden/,
        );
        assert.equal(
          (await changeMember(owner.id, eligibleProfile)).status,
          200,
        );
        assert.ok(!(await changeMember(owner.id, foreignProfile)).ok);
        assert.ok(!(await changeMember(buyer.id, eligibleProfile)).ok);
        for (const id of managerSettings.protectedProfileIds ?? []) {
          assert.ok(!(await changeMember(owner.id, id, true)).ok);
        }
        assert.equal(
          (await changeMember(owner.id, eligibleProfile, true)).status,
          200,
        );
        await assert.rejects(
          subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
            eligible.id,
            scope,
          ),
        );
        const router = new Hono();
        router.get(
          "/subjects/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/actions",
          new RequestSubjectIdOwner().init({
            requireJwt: true,
            activeSubjectId: (token) =>
              subject.isAuthorizedService.getSubjectId(token),
          }),
          new RequestCustomerWorkChat(subject.customerWork).init(
            false,
            "actions",
          ),
          (context, next) => new SocialActions(subject).execute(context, next),
        );
        router.post(
          "/subjects/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/threads/:socialModuleThreadId/messages",
          new RequestSubjectIdOwner().init({
            requireJwt: true,
            activeSubjectId: (token) =>
              subject.isAuthorizedService.getSubjectId(token),
          }),
          new RequestCustomerWorkChat(subject.customerWork).init(false),
          (context, next) =>
            new SocialMessageCreate(subject).execute(context, next),
        );
        const post = async (
          subjectId: string,
          profileId: string,
          threadId: string,
          sourceSystemId: string,
        ) => {
          const token = await signJwt(
            { subjectId, type: "access", lifetimeInSeconds: 600 },
            RBAC_JWT_SECRET!,
          );
          const body = new FormData();
          body.set(
            "data",
            JSON.stringify({
              description: "Сообщение менеджера в чате задачи",
              sourceSystemId,
            }),
          );
          return router.request(
            `/subjects/${subjectId}/social-module/profiles/${profileId}/chats/${scope.chatId}/threads/${threadId}/messages`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              body,
            },
          );
        };
        for (const threadId of [scope.threadId, thread.id]) {
          const key = randomUUID();
          const response = await post(owner.id, ownerProfile.id, threadId, key);
          assert.equal(response.status, 200, await response.clone().text());
          const saved = (await response.json()).data;
          expect(saved.authorProfileIds).toEqual([ownerProfile.id]);
          assert.equal(
            (
              await (
                await post(owner.id, ownerProfile.id, threadId, key)
              ).json()
            ).data.id,
            saved.id,
          );
          const staffWork = await subject.customerWork.pendingForMessage({
            messageId: saved.id,
            threadId,
          });
          assert.ok(staffWork);
          const context = await subject.customerWork.contextForRun(staffWork);
          expect(context.messages.at(-1)).toEqual({
            role: "user",
            content: "[Store staff] Сообщение менеджера в чате задачи",
          });
          const answer = await subject.customerWork.deliverReply({
            ...staffWork,
            text: "Ответ на вопрос менеджера.",
          });
          const discussion =
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
              owner.id,
              {
                ...scope,
                threadId,
              },
            );
          assert.ok(
            discussion.messages.some(({ id }) => id === answer.messageId),
          );
          await subject.customerWork.ack(staffWork);
          const links = await social.threadsToMessages.find({
            params: {
              filters: {
                and: [{ column: "messageId", method: "eq", value: saved.id }],
              },
            },
          });
          expect(links.map(({ threadId }) => threadId)).toEqual([threadId]);
        }
        assert.equal((await crm.task.get(scope)).assigneeId, agent.id);
        assert.ok(
          !(await post(outsider.id, ownerProfile.id, thread.id, randomUUID()))
            .ok,
        );
        assert.ok(
          !(await post(owner.id, ownerProfile.id, randomUUID(), randomUUID()))
            .ok,
        );
        const interrupted = await post(
          owner.id,
          ownerProfile.id,
          thread.id,
          randomUUID(),
        );
        expect(interrupted.status).toBe(200);
        const interruptedWork = await subject.customerWork.pendingForMessage({
          messageId: (await interrupted.json()).data.id,
          threadId: thread.id,
        });
        assert.ok(interruptedWork);
        await assign(scope, owner.id);
        await assert.rejects(
          subject.customerWork.deliverReply({
            ...interruptedWork,
            text: "Запоздалый ответ",
          }),
        );
        for (const [subjectId, profileId] of [
          [buyer.id, scope.profileId],
          [owner.id, ownerProfile.id],
        ]) {
          const humanTurn = await post(
            subjectId,
            profileId,
            thread.id,
            randomUUID(),
          );
          expect(humanTurn.status).toBe(200);
          expect(
            await subject.customerWork.pendingForMessage({
              messageId: (await humanTurn.json()).data.id,
              threadId: thread.id,
            }),
          ).toBeNull();
        }
        expect(
          await subject.customerWork.listPendingWork({ taskId: scope.taskId }),
        ).toEqual([]);
        await assign(scope, agent.id);
        await checkHandback();
        const buyerManager =
          await subject.module.subjectsToEcommerceModuleStores.create({
            data: {
              subjectId: buyer.id,
              ecommerceModuleStoreId: storeId,
              variant: "crm-manager",
            },
          });
        const asManager = await post(
          buyer.id,
          scope.profileId,
          thread.id,
          randomUUID(),
        );
        assert.equal(asManager.status, 200, await asManager.clone().text());
        const buyerWork = await subject.customerWork.pendingForMessage({
          threadId: thread.id,
          messageId: (await asManager.json()).data.id,
        });
        assert.ok(buyerWork);
        expect(
          (await subject.customerWork.contextForRun(buyerWork)).messages.at(-1),
        ).toEqual({
          role: "user",
          content: "Сообщение менеджера в чате задачи",
        });
        await subject.customerWork.deliverReply({
          ...buyerWork,
          text: "The store has received your update.",
        });
        await subject.customerWork.ack(buyerWork);
        const buyerReply = await subject.customerWork.messageFromThread({
          customerId: buyer.id,
          profileId: scope.profileId,
          chatId: scope.chatId,
          threadId: thread.id,
          text: "Please confirm the shipping time.",
          hasAttachments: false,
          sourceSystemId: randomUUID(),
        });
        const pendingReply =
          buyerReply &&
          (await subject.customerWork.pendingForMessage({
            messageId: buyerReply.id,
            threadId: thread.id,
          }));
        assert.ok(pendingReply);
        await subject.customerWork.prepareReply(pendingReply);
        const buyerToken = await signJwt(
          { subjectId: buyer.id, type: "access", lifetimeInSeconds: 600 },
          RBAC_JWT_SECRET!,
        );
        async function replyActions(threadId: string, messageId: string) {
          const response = await router.request(
            `/subjects/${buyer.id}/social-module/profiles/${scope.profileId}/chats/${scope.chatId}/actions?socialModuleThreadId=${threadId}`,
            { headers: { Authorization: `Bearer ${buyerToken}` } },
          );
          expect(response.status).toBe(200);
          const { data } = await response.json();
          return data.filter(
            (action: {
              payload: { phase: string; triggerMessageId: string };
            }) =>
              action.payload.phase === "reply_generation" &&
              action.payload.triggerMessageId === messageId,
          );
        }
        expect(await replyActions(thread.id, buyerReply.id)).toMatchObject([
          { payload: { status: "running" } },
        ]);
        expect(await replyActions(scope.threadId, buyerReply.id)).toEqual([]);
        await assert.rejects(
          authorize(owner.id, "delete-thread", thread.id),
          /reply is pending/,
        );
        await subject.module.subjectsToEcommerceModuleStores.delete({
          id: buyerManager.id,
        });
        const threadContext =
          await subject.customerWork.contextForRun(pendingReply);
        assert.match(
          threadContext.messages.at(-1)?.content ?? "",
          /Please confirm the shipping time/,
        );
        const response = await subject.customerWork.deliverReply({
          ...pendingReply,
          text: "Delivery on Monday.",
        });
        const placement = await social.threadsToMessages.find({
          params: {
            filters: {
              and: [
                {
                  column: "messageId",
                  method: "eq",
                  value: response.messageId,
                },
              ],
            },
          },
        });
        expect(placement.map(({ threadId }) => threadId)).toEqual([thread.id]);
        const discussion = { ...scope, threadId: thread.id };
        const read =
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
            owner.id,
            discussion,
          );
        assert.equal(read.title, "Доставка");
        assert.ok(read.messages.some(({ id }) => id === response.messageId));
        await assert.rejects(
          subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
            outsider.id,
            discussion,
          ),
        );
        await subject.customerWork.ack(pendingReply);
        expect(await replyActions(thread.id, buyerReply.id)).toEqual([]);
        const question = {
          customerId: buyer.id,
          profileId: scope.profileId,
          chatId: scope.chatId,
          threadId: thread.id,
          text: "Please try this question",
          hasAttachments: false,
        };
        await connectAgentProvider(
          subject,
          owner.id,
          storeId,
          agent.id,
          "handoff-provider-fixture-key",
        );
        const unanswered = await subject.customerWork.messageFromThread({
          ...question,
          hasAttachments: true,
          attachments: [
            new File(["day,status\nMonday,available"], "delivery.csv", {
              type: "text/csv",
            }),
          ],
          sourceSystemId: randomUUID(),
        });
        assert.ok(unanswered);
        const queued = await subject.customerWork.pendingForMessage({
          messageId: unanswered.id,
          threadId: thread.id,
        });
        assert.ok(queued);
        await subject.customerWork.prepareReply(queued);
        const [waiting] = await replyActions(thread.id, unanswered.id);
        expect(waiting.payload.status).toBe("running");

        const history = async () =>
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
              owner.id,
              discussion,
            )
          ).messages;
        const beforeFailure = (await history()).map(({ id }) => id);
        const failureText =
          "I couldn’t prepare a reply. Please send your message again.";
        const providerFetch = jest
          .spyOn(globalThis, "fetch")
          .mockImplementation(async () =>
            Response.json({ error: "Unavailable" }, { status: 503 }),
          );
        try {
          for (let attempt = 0; attempt < 4; attempt++) {
            // Redeliver the published message to a fresh execution service.
            const worker = createWorker(createScenarioAssembly());
            useOfflineInputCount(worker);
            await worker.dispatchAssignedMessage(queued);
            expect(providerFetch).toHaveBeenCalledTimes(attempt + 1);
            expect(providerFetch).toHaveBeenLastCalledWith(
              "https://api.openai.com/v1/responses/input_tokens",
              expect.objectContaining({ method: "POST" }),
            );
            if (attempt < 3) {
              expect(
                await subject.customerWork.listPendingWork({
                  taskId: scope.taskId,
                }),
              ).toEqual([]);
              expect(
                await replyActions(thread.id, unanswered.id),
              ).toMatchObject([
                { id: waiting.id, payload: { status: "running" } },
              ]);
              expect((await history()).map(({ id }) => id)).toEqual(
                beforeFailure,
              );
            }
          }
          expect(await replyActions(thread.id, unanswered.id)).toEqual([]);
          const failedHistory = await history();
          expect(failedHistory.map(({ id }) => id)).toEqual(
            expect.arrayContaining(beforeFailure),
          );
          expect(
            failedHistory.filter(({ id }) => !beforeFailure.includes(id)),
          ).toMatchObject([
            {
              description: failureText,
              metadata: { customerWorkReplyFailure: "prepare" },
            },
          ]);
          const worker = createWorker(createScenarioAssembly());
          useOfflineInputCount(worker);
          await worker.dispatchAssignedMessage(queued);
          expect(providerFetch).toHaveBeenCalledTimes(4);
          expect((await history()).map(({ id }) => id)).toEqual(
            failedHistory.map(({ id }) => id),
          );
        } finally {
          providerFetch.mockRestore();
        }
        expect(await replyActions(thread.id, unanswered.id)).toEqual([]);
        expect(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
              owner.id,
              scope,
            )
          ).messages.filter(({ description }) => description === failureText),
        ).toEqual([]);
        expect(await replyActions(scope.threadId, unanswered.id)).toEqual([]);
        expect(
          await subject.customerWork.listPendingWork({ taskId: scope.taskId }),
        ).toEqual([]);
        const resent = await subject.customerWork.messageFromThread({
          ...question,
          sourceSystemId: randomUUID(),
        });
        assert.ok(resent);
        const pendingResend = await subject.customerWork.pendingForMessage({
          messageId: resent.id,
          threadId: thread.id,
        });
        assert.ok(pendingResend);
        await subject.customerWork.prepareReply(pendingResend);
        const [newAction] = await replyActions(thread.id, resent.id);
        expect(newAction.id).not.toBe(waiting.id);
        expect(newAction.payload.status).toBe("running");

        await subject.customerWork.deliverReply({
          ...pendingResend,
          text: "Delivery confirmed.",
        });
        await subject.customerWork.ack(pendingResend);
        expect(await replyActions(thread.id, resent.id)).toEqual([]);
        expect(await replyActions(thread.id, unanswered.id)).toEqual([]);
        const messages = (
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
            owner.id,
            discussion,
          )
        ).messages;
        expect(
          messages.filter(({ description }) => description === failureText),
        ).toHaveLength(1);
        expect(messages).toContainEqual(
          expect.objectContaining({ description: "Delivery confirmed." }),
        );
        const legacy = await open(owner.id, "Legacy shared account", true);
        assert.equal(
          (await settings.presentation(owner.id, legacy.chatId)).storeMembership
            ?.variant,
          "owner",
        );
        await subject.customerWork.assertChatAccess({
          subjectId: owner.id,
          chatId: legacy.chatId,
          edit: true,
          settingsOperation: "update-chat",
        });
        for (const foreign of [
          { ...scope, threadId: legacy.threadId },
          { ...scope, chatId: legacy.chatId, threadId: legacy.threadId },
        ]) {
          await assert.rejects(
            subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
              owner.id,
              foreign,
            ),
            /task conversation is unavailable/,
          );
        }
        await assign(legacy, owner.id);
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdMessageCreate.execute(
          owner.id,
          legacy,
          {
            operationKey: randomUUID(),
            text: "Staff from same account",
          },
        );
        const legacyMessages = (
          await subject.customerWork.view(owner.id, legacy)
        ).messages;
        assert.equal(
          legacyMessages.find(({ body }) => body === "Staff from same account")
            ?.kind,
          "operator",
        );
        await assign(legacy, agent.id);
        await checkHandback(legacy.taskId);
        assert.deepEqual(
          await subject.customerWork.listPendingWork({ taskId: legacy.taskId }),
          [],
        );
        assert.equal(
          (
            await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById.execute(
              owner.id,
              legacy,
            )
          ).canSend,
          true,
        );
        await crm.task.close({
          storeId,
          taskId: scope.taskId,
          actorId: owner.id,
          expectedRevision: (await crm.task.get(scope)).revision,
          operationKey: randomUUID(),
          reason: "Customer conversation completed",
        });
        const closed =
          await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFindById.execute(
            owner.id,
            scope,
          );
        assert.equal(closed.task.status, "closed");
        assert.deepEqual(
          new Set(closed.assignmentCandidates?.map(({ id }) => id)),
          new Set([agent.id, owner.id]),
        );
        await assert.rejects(assign(scope, owner.id), /task is closed/i);
        await checkTaskChatScope(subject, {
          storeId,
          funnelId: funnel.id,
          offerId: offer.id,
          productId: product.id,
          ownerId: owner.id,
          ownerProfileId: ownerProfile.id,
          buyerId: buyer.id,
          buyerProfileId: scope.profileId,
          otherProfileId: foreignProfile,
          otherSubjectId: outsider.id,
        });
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
  } finally {
    await getPostgresClient().end();
    resetPostgresClient();
    const kv = new KvProvider({ type: KV_PROVIDER }).client;
    if (kv.client && "disconnect" in kv.client) {
      kv.client.disconnect();
    }
  }
});
