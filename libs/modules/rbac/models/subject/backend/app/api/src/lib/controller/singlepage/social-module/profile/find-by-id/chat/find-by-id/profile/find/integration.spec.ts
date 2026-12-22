/**
 * BDD Suite: choosing a chat assistant
 * Given different types of profiles, owners and chat memberships
 * When a participant opens the assistant selector
 * Then only eligible AI profiles in this chat are available in title order.
 */
import { Hono } from "hono";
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
import { KV_PROVIDER } from "@sps/shared-utils";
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
        const other = await social.chat.create({ data: {} });
        const store = await ecommerce.store.create({ data: {} });
        async function participant(
          title: string,
          options: {
            person?: boolean;
            ordinary?: boolean;
            outside?: boolean;
            employee?: boolean;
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
        const first = await participant("Alpha");
        const handler = new Handler(subject);
        const response = await new Hono()
          .get("/:socialModuleChatId", (c) => handler.execute(c))
          .request("/" + chat.id);
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toMatchObject({
          data: [first, last],
        });
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
});
