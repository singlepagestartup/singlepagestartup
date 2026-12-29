/**
 * BDD Suite: choosing a chat assistant
 * Given different types of profiles, owners and chat memberships
 * When a participant opens the assistant selector
 * Then only eligible AI profiles in this chat are available in title order.
 */
import { Hono } from "hono";
import { signJwt } from "@sps/backend-utils";
import { RequestSubjectCanManageChatAgentProfile } from "@sps/rbac/models/subject/backend/app/middlewares";
import { Handler } from "./index";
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
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("offers only this chat's AI agents and excludes employees managed by a store", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { social, ecommerce } = subject.modules;
  const rollback = new Error("Discard selector data");
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const chat = await social.chat.create({ data: {} });
        const manager = await subject.create({ data: { variant: "default" } });
        const other = await social.chat.create({ data: {} });
        await subject.module.subjectsToSocialModuleChats.create({
          data: {
            subjectId: manager.id,
            socialModuleChatId: chat.id,
            variant: "owner",
          },
        });
        const store = await ecommerce.store.create({ data: {} });
        async function participant(
          title: string,
          options: {
            person?: boolean;
            ordinary?: boolean;
            outside?: boolean;
            employee?: boolean;
            foreign?: boolean;
          } = {},
        ) {
          const actor = await subject.create({
            data: { variant: options.person ? "default" : "agent" },
          });
          const profile = await social.profile.create({
            data: {
              variant: options.ordinary ? "default" : "artificial-intelligence",
              adminTitle: title,
            },
          });
          await subject.module.subjectsToSocialModuleProfiles.create({
            data: { subjectId: actor.id, socialModuleProfileId: profile.id },
          });
          if (!options.foreign)
            await subject.module.subjectsToSocialModuleProfiles.create({
              data: {
                subjectId: manager.id,
                socialModuleProfileId: profile.id,
                variant: "assistant",
              },
            });
          await social.profilesToChats.create({
            data: {
              profileId: profile.id,
              chatId: options.outside ? other.id : chat.id,
            },
          });
          if (options.employee)
            await subject.module.subjectsToEcommerceModuleStores.create({
              data: {
                subjectId: actor.id,
                ecommerceModuleStoreId: store.id,
                variant: "crm-agent",
              },
            });
          return { id: profile.id, adminTitle: title };
        }
        const last = await participant("Zulu");
        await participant("Person", { person: true });
        await participant("Ordinary", { ordinary: true });
        await participant("Elsewhere", { outside: true });
        await participant("Employee", { employee: true });
        const foreign = await participant("Another author's assistant", {
          foreign: true,
        });
        const first = await participant("Alpha");
        const handler = new Handler(subject);
        const response = await new Hono()
          .get("/:id/:socialModuleChatId", (c) => handler.execute(c))
          .request("/" + manager.id + "/" + chat.id);
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toMatchObject({
          data: [first, last],
        });
        const userProfile = await social.profile.create({
          data: { variant: "default" },
        });
        const subjects = subject.module.subjectsToSocialModuleProfiles;
        await subjects.create({
          data: {
            subjectId: manager.id,
            socialModuleProfileId: userProfile.id,
            variant: "default",
          },
        });
        await social.profilesToChats.create({
          data: { profileId: userProfile.id, chatId: chat.id },
        });
        const token = await signJwt(
          { subjectId: manager.id, type: "access", lifetimeInSeconds: 120 },
          RBAC_JWT_SECRET!,
        );
        const guard = new RequestSubjectCanManageChatAgentProfile(subject);
        const api = new Hono().patch(
          "/api/rbac/subjects/:id/social-module/profiles/:socialModuleProfileId/chats/:socialModuleChatId/profiles/:targetSocialModuleProfileId",
          guard.init(),
          async (c) => {
            const profile = await social.profile.update({
              id: c.req.param("targetSocialModuleProfileId")!,
              data: { adminTitle: "Edited" },
            });
            if (!profile) return c.notFound();
            return c.json({ id: profile.id });
          },
        );
        const edit = async (target: string) => {
          const route = `/api/rbac/subjects/${manager.id}/social-module/profiles/${userProfile.id}/chats/${chat.id}/profiles/${target}`;
          await subject.isAuthorizedService.execute({
            permission: { type: "HTTP", route, method: "PATCH" },
            authorization: { value: token },
          });
          return api.request(route, {
            method: "PATCH",
            headers: { authorization: `Bearer ${token}` },
          });
        };
        expect((await edit(foreign.id)).status).toBe(404);
        expect(
          (await social.profile.findById({ id: foreign.id }))?.adminTitle,
        ).toBe(foreign.adminTitle);
        const allowed = await edit(first.id);
        expect(allowed.status).toBe(200);
        expect(
          (await social.profile.findById({ id: first.id }))?.adminTitle,
        ).toBe("Edited");
        const assignments = await subjects.find({
          params: {
            filters: {
              and: [
                { column: "subjectId", method: "eq", value: manager.id },
                {
                  column: "socialModuleProfileId",
                  method: "eq",
                  value: first.id,
                },
              ],
            },
          },
        });
        expect(assignments).toHaveLength(1);
        await subjects.delete({ id: assignments[0].id });
        expect((await edit(first.id)).status).toBe(404);
        expect((await edit(last.id)).status).toBe(200);
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
});
