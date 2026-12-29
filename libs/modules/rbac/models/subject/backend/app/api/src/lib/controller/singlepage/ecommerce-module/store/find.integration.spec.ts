/**
 * BDD Suite: finding accessible stores and their employees
 * Given different grants for the same caller in two stores
 * When a signed-in user opens the directory or a profile
 * Then each response uses the exact store, task participation and role.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { createService as createStoreFunnels } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/app/api/src/lib/bootstrap";
import { Handler as FindStores } from "./find";
import { Handler as FindEmployee } from "./id/employee/find-by-id";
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

type Subject = ReturnType<typeof configureSubjectRecordAccess>;
function directory(subject: Subject, actorId: string) {
  const app = new Hono<{ Variables: { signedInSubjectId: string } }>();
  app.use(async (context, next) => {
    context.set("signedInSubjectId", actorId);
    await next();
  });
  const stores = new FindStores(subject.ecommerceModuleStoreFind);
  const employee = new FindEmployee(
    subject.ecommerceModuleStoreFindByIdEmployeeFindById,
  );
  app.get("/:id/ecommerce-module/stores", (c) => stores.execute(c));
  app.get("/:id/ecommerce-module/stores/:storeId/employees/:subjectId", (c) =>
    employee.execute(c),
  );
  return {
    employee: async (storeId: string, subjectId: string) =>
      app.request(
        `/${actorId}/ecommerce-module/stores/${storeId}/employees/${subjectId}`,
      ),
    stores: async (storeSlug?: string) => {
      const response = await app.request(
        `/${actorId}/ecommerce-module/stores` +
          (storeSlug ? "?" + new URLSearchParams({ storeSlug }) : ""),
      );
      expect(response.status).toBe(200);
      const { data } = (await response.json()) as {
        data: { id: string; slug: string }[];
      };
      return data;
    },
  };
}

async function scenario(
  run: (
    subject: Subject,
    assembly: ReturnType<typeof createAppAssembly>,
  ) => Promise<void>,
) {
  const rollback = new Error("Discard CRM fixtures");
  const assembly = createAppAssembly();
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        await run(configureSubjectRecordAccess(assembly), assembly);
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    jest.restoreAllMocks();
  }
}

it("lists stores granted to an administrator and opens a linked store beyond the first page", () =>
  scenario(async (subject) => {
    const admin = await subject.create({ data: {} });
    jest
      .spyOn(subject, "isAdmin")
      .mockImplementation(async (id) => id === admin.id);
    const stores = await subject.repository.db
      .insert(Store)
      .values(
        Array.from({ length: 101 }, (_, index) => ({
          slug: "store-" + randomUUID(),
          adminTitle: "Store " + index,
        })),
      )
      .returning();
    const client = directory(subject, admin.id);
    expect(await client.stores()).toEqual([]);
    expect(await client.stores(stores[0].slug)).toEqual([]);
    const hidden = stores[100];
    const links = subject.module.subjectsToEcommerceModuleStores;
    await links.create({
      data: {
        subjectId: admin.id,
        ecommerceModuleStoreId: hidden.id,
        variant: "owner",
      },
    });
    expect(await client.stores()).toEqual([
      expect.objectContaining({
        id: hidden.id,
        productCount: expect.any(Number),
        employeeCount: expect.any(Number),
      }),
    ]);
    expect(await client.stores(stores[0].slug)).toEqual([]);
    await expect(client.stores(hidden.slug)).resolves.toMatchObject([
      {
        id: hidden.id,
        slug: hidden.slug,
        title: hidden.adminTitle,
        variants: ["owner"],
      },
    ]);
  }));

it("keeps worker, finance and owner rights scoped to the requested store and caller", () =>
  scenario(async (subject) => {
    const worker = await subject.create({ data: {} });
    const finance = await subject.create({ data: {} });
    const first = await subject.modules.ecommerce.store.create({ data: {} });
    const second = await subject.modules.ecommerce.store.create({ data: {} });
    const grants = subject.module.subjectsToEcommerceModuleStores;
    for (const [actor, store, variant] of [
      [worker, first, "crm-worker"],
      [finance, first, "crm-manager-finance"],
      [worker, second, "owner"],
    ] as const) {
      await grants.create({
        data: {
          subjectId: actor.id,
          ecommerceModuleStoreId: store.id,
          variant,
        },
      });
    }
    const client = directory(subject, worker.id);
    await expect(client.stores(first.slug)).resolves.toEqual([]);
    await expect(
      directory(subject, finance.id).stores(first.slug),
    ).resolves.toMatchObject([
      {
        id: first.id,
        slug: first.slug,
        variants: ["crm-manager-finance"],
      },
    ]);
    await expect(client.stores(second.slug)).resolves.toMatchObject([
      {
        id: second.id,
        variants: ["owner"],
      },
    ]);
    await expect(client.stores(first.slug + "-missing")).resolves.toEqual([]);
  }));

it("separates reading an employee, training them and seeing a customer's personal assistant", () =>
  scenario(async (subject, assembly) => {
    const { ecommerce, social, crm } = subject.modules;
    const store = await ecommerce.store.create({ data: {} });
    const other = await ecommerce.store.create({ data: {} });
    const create = (variant = "default") =>
      subject.create({ data: { variant } });
    const owner = await create(),
      manager = await create(),
      worker = await create(),
      customer = await create();
    const agent = await create("agent"),
      foreign = await create("agent"),
      assistant = await create("agent");
    const grants = subject.module.subjectsToEcommerceModuleStores;
    for (const [actor, shop, variant] of [
      [owner, store, "owner"],
      [manager, store, "crm-manager"],
      [worker, store, "crm-worker"],
      [agent, store, "crm-agent"],
      [foreign, other, "crm-agent"],
    ] as const) {
      await grants.create({
        data: { subjectId: actor.id, ecommerceModuleStoreId: shop.id, variant },
      });
    }
    for (const actor of [agent, foreign]) {
      const profile = await social.profile.create({
        data: { variant: "artificial-intelligence", title: { ru: "Редактор" } },
      });
      await subject.module.subjectsToSocialModuleProfiles.create({
        data: {
          subjectId: actor.id,
          socialModuleProfileId: profile.id,
          variant: "default",
        },
      });
    }
    const read = async (actor: string, person: string, status = 200) => {
      const response = await directory(subject, actor).employee(
        store.id,
        person,
      );
      expect(response.status).toBe(status);
      if (status === 200)
        return ((await response.json()) as { data: unknown }).data;
      expect(await response.text()).not.toContain("Редактор");
      return undefined;
    };
    await expect(read(owner.id, agent.id)).resolves.toMatchObject({
      id: agent.id,
      kind: "ai",
      name: "Редактор",
      canTrain: true,
    });
    await expect(read(manager.id, agent.id)).resolves.toMatchObject({
      id: agent.id,
      canTrain: false,
    });
    await read(manager.id, foreign.id, 404);
    await expect(read(worker.id, worker.id)).resolves.toMatchObject({
      id: worker.id,
      name: worker.slug,
      kind: "human",
      canTrain: false,
    });
    await read(worker.id, agent.id, 403);
    await grants.bindAssistant({
      subjectId: assistant.id,
      customerSubjectId: customer.id,
      ecommerceModuleStoreId: store.id,
    });
    await read(manager.id, assistant.id, 404);
    const funnel = await createStoreFunnels(assembly).save({
      storeId: store.id,
      kind: "consultation",
      name: "Questions",
      operationKey: randomUUID(),
      definition: {
        initialStageId: "work",
        stages: [
          {
            id: "work",
            name: "Work",
            actions: [],
            defaultAssigneeSubjectId: assistant.id,
          },
        ],
      },
    });
    const open = async (customerId: string) => {
      const task = await crm.task.open({
        storeId: store.id,
        funnelId: funnel.id,
        actorId: customerId,
        customerId,
        operationKey: randomUUID(),
      });
      const assigned = await crm.task.assign({
        storeId: store.id,
        taskId: task.id,
        actorId: manager.id,
        assigneeId: assistant.id,
        assigneeKind: "ai",
        expectedRevision: task.revision,
        operationKey: randomUUID(),
      });
      expect(assigned).toMatchObject({ customerId, assigneeId: assistant.id });
    };
    await open(worker.id);
    await read(manager.id, assistant.id, 404);
    await open(customer.id);
    await expect(read(manager.id, assistant.id)).resolves.toMatchObject({
      id: assistant.id,
      name: "Личный ассистент",
      kind: "ai",
      canTrain: false,
    });
  }));
