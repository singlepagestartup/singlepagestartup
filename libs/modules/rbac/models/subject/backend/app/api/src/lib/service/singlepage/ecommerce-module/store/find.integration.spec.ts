import { Service as CreateStore } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/store/create";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { eq } from "drizzle-orm";
import { Table as Intent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { randomUUID } from "node:crypto";
import {
  createAppAssembly,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Table as SubjectTask } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as TaskOrder } from "@sps/ecommerce/relations/orders-to-crm-module-tasks/backend/repository/database";
import { Table as StoreOrder } from "@sps/ecommerce/relations/stores-to-orders/backend/repository/database";
import { configureSubjectRecordAccess } from "../../../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("counts the directory and overview records visible in each granted store", async () => {
  const rollback = new Error("Rollback workspace counts fixture");
  const test = getDrizzle({}).transaction((tx) =>
    withConsistencyDatabase(tx, async () => {
      const subject = configureSubjectRecordAccess(createAppAssembly());
      const counts = async (actorId: string, storeId: string) => {
        const [products, orders, tasks] = await Promise.all([
          subject.ecommerceModuleStoreFindByIdProductCount.execute(
            actorId,
            storeId,
          ),
          subject.ecommerceModuleStoreFindByIdOrderCount.execute(
            actorId,
            storeId,
          ),
          subject.ecommerceModuleStoreFindByIdCrmModuleTaskCount.execute(
            actorId,
            storeId,
          ),
        ]);
        return {
          productCount: products.count,
          orderCount: orders.count,
          taskCount: tasks.count,
        };
      };
      const ecommerce = subject.modules.ecommerce;
      const store = await ecommerce.store.create({ data: {} });
      const owner = await subject.create({ data: {} });
      expect(await subject.ecommerceModuleStoreFind.execute(owner.id)).toEqual(
        [],
      );
      const empty = await new CreateStore(subject).execute({
        subjectId: owner.id,
        data: { title: { ru: "Новый магазин" }, adminTitle: "Новый магазин" },
      });
      expect(empty.slug).toEqual(expect.any(String));
      expect(empty.slug).not.toBe("");
      expect(await subject.ecommerceModuleStoreFind.execute(owner.id)).toEqual([
        expect.objectContaining({
          id: empty.id,
          slug: empty.slug,
          title: "Новый магазин",
          variants: ["owner"],
          productCount: 0,
          employeeCount: 0,
        }),
      ]);
      await expect(counts(owner.id, empty.id)).resolves.toEqual({
        productCount: 0,
        orderCount: 0,
        taskCount: 0,
      });
      const manager = await subject.create({ data: {} });
      const agent = await subject.create({ data: { variant: "agent" } });
      const assistant = await subject.create({ data: { variant: "agent" } });
      const wrongKind = await subject.create({ data: {} });
      const grants = subject.module.subjectsToEcommerceModuleStores;
      for (const [subjectId, variant] of [
        [owner.id, "owner"],
        [manager.id, "crm-manager"],
        [manager.id, "crm-worker"],
        [agent.id, "crm-agent"],
        [assistant.id, "crm-agent"],
        [wrongKind.id, "crm-worker"],
        [wrongKind.id, "crm-agent"],
      ]) {
        await grants.create({
          data: { subjectId, ecommerceModuleStoreId: store.id, variant },
        });
      }
      const ownerGrants = await grants.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: owner.id },
              {
                column: "ecommerceModuleStoreId",
                method: "eq",
                value: empty.id,
              },
            ],
          },
        },
      });
      expect(ownerGrants.map(({ variant }) => variant)).toEqual(["owner"]);
      const assistantGrant = await grants.bindAssistant({
        subjectId: assistant.id,
        customerSubjectId: owner.id,
        ecommerceModuleStoreId: empty.id,
      });
      const otherStoreGrant = await grants.bindAssistant({
        subjectId: assistant.id,
        customerSubjectId: manager.id,
        ecommerceModuleStoreId: store.id,
      });
      expect(otherStoreGrant.id).not.toBe(assistantGrant.id);
      expect(await grants.forCustomer(manager.id, store.id)).toMatchObject([
        { subjectId: assistant.id },
      ]);
      expect(await grants.forCustomer(owner.id, empty.id)).toMatchObject([
        { subjectId: assistant.id },
      ]);
      expect(await grants.forCustomer(manager.id, empty.id)).toEqual([]);
      const persistedGrant = await grants.findById({ id: assistantGrant.id });
      expect(persistedGrant).not.toHaveProperty("customerSubjectId");
      expect(
        await grants.findWithCustomers({
          params: {
            filters: {
              and: [{ column: "id", method: "eq", value: assistantGrant.id }],
            },
          },
        }),
      ).toEqual([{ ...persistedGrant, customerSubjectId: owner.id }]);

      for (const variants of [
        ["default", "hidden"],
        ["provider"],
        ["archived"],
      ]) {
        const product = await ecommerce.product.create({
          data: { title: { ru: "Тариф SKU_%", de: "Sonderangebot" } },
        });
        for (const variant of variants) {
          await ecommerce.storesToProducts.create({
            data: {
              storeId: store.id,
              productId: product.id,
              sku: randomUUID(),
              variant,
            },
          });
        }
      }
      const [first, second, foreign] = await tx
        .insert(Funnel)
        .values(
          [store.id, store.id, empty.id].map((storeId) => ({
            name: "Store workflow",
            kind: "consultation" as const,
            definition: { initialStageId: "intake" },
            bindings: { formIds: [] },
          })),
        )
        .returning();
      const [firstOwner, , foreignOwner] = await tx
        .insert(StoreFunnel)
        .values(
          [first, second, foreign].map(({ id }, index) => ({
            funnelId: id,
            storeId: index === 2 ? empty.id : store.id,
            slug: randomUUID(),
          })),
        )
        .returning();
      const funnelQuery = { storeId: store.id, search: "STORE work", limit: 1 };
      const funnelPage =
        await subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.execute(
          owner.id,
          funnelQuery,
        );
      expect(funnelPage).toMatchObject({ total: 2, nextOffset: 1 });
      expect(funnelPage.items).toHaveLength(1);
      const lastFunnel =
        await subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.execute(
          owner.id,
          {
            ...funnelQuery,
            offset: 1,
          },
        );
      expect(lastFunnel.total).toBe(2);
      expect(lastFunnel.nextOffset).toBeUndefined();
      expect(lastFunnel.nextCursor).toBeNull();
      expect([funnelPage.items[0].id, lastFunnel.items[0].id].sort()).toEqual(
        [first.id, second.id].sort(),
      );
      const cursorPage =
        await subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.execute(
          owner.id,
          {
            ...funnelQuery,
            cursor: funnelPage.nextCursor!,
          },
        );
      expect(cursorPage.items).toEqual(lastFunnel.items);
      expect(cursorPage.total).toBe(2);
      await expect(
        subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.execute(
          owner.id,
          {
            ...funnelQuery,
            offset: 12,
          },
        ),
      ).resolves.toMatchObject({ total: 2, items: [] });
      await expect(
        subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.execute(
          owner.id,
          {
            ...funnelQuery,
            search: firstOwner.slug.toUpperCase(),
          },
        ),
      ).resolves.toMatchObject({ total: 1, items: [{ id: first.id }] });
      await expect(
        subject.ecommerceModuleStoreFindByIdCrmModuleFunnelFind.execute(
          owner.id,
          {
            ...funnelQuery,
            search: foreignOwner.slug,
          },
        ),
      ).resolves.toMatchObject({ total: 0, items: [] });

      const employeeQuery = { storeId: store.id, offset: 0, limit: 1 };
      await expect(
        subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(manager.id, {
          ...employeeQuery,
          storeId: empty.id,
          search: "Irina",
        }),
      ).rejects.toThrow("Permission error");
      const staffPage =
        await subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(
          owner.id,
          employeeQuery,
        );
      expect(staffPage).toMatchObject({ total: 2, nextOffset: 1 });
      const lastEmployee =
        await subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(
          owner.id,
          {
            ...employeeQuery,
            offset: 1,
          },
        );
      expect(lastEmployee.total).toBe(2);
      expect(lastEmployee.nextOffset).toBeUndefined();
      expect([staffPage.items[0].id, lastEmployee.items[0].id].sort()).toEqual(
        [manager.id, agent.id].sort(),
      );
      expect([...staffPage.items, ...lastEmployee.items]).toContainEqual({
        id: manager.id,
        name: manager.slug,
        kind: "human",
      });
      for (const [employee, profileVariant, kind] of [
        [manager, "telegram", "human"],
        [agent, "artificial-intelligence", "ai"],
      ] as const) {
        const fields = {
          title: { ru: "Ирина", en: "Irina", de: "Mitarbeiter" },
          subtitle: { en: "Store team" },
          variant: profileVariant,
          slug: randomUUID(),
        };
        const profile = await subject.modules.social.profile.create({
          data: { ...fields, description: { en: "Internal" } },
        });
        await subject.module.subjectsToSocialModuleProfiles.create({
          data: {
            subjectId: employee.id,
            socialModuleProfileId: profile.id,
            variant: "default",
          },
        });
        await expect(
          subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(owner.id, {
            ...employeeQuery,
            search: fields.slug.toUpperCase(),
          }),
        ).resolves.toEqual({
          items: [{ id: employee.id, name: "Ирина", kind, profile: fields }],
          total: 1,
        });
      }
      await subject.providerConnections.connect(owner.id, {
        storeId: store.id,
        subjectId: agent.id,
        provider: "openai",
        label: "Workspace fixture",
        externalAccount: agent.id,
        secret: "offline-workspace-fixture",
      });
      const serviceStage = {
        id: "work",
        name: "Work",
        instruction: "Prepare the deliverable.",
        actions: [],
        evidenceInstruction: "The buyer approves.",
        defaultAssigneeSubjectId: agent.id,
        provider: { modelId: "gpt-6.2-astra" },
        decisionModelId: "gpt-6.2-sol",
      };
      const serviceFunnel = {
        name: "Agent service",
        kind: "individual-service" as const,
        storeId: store.id,
        operationKey: randomUUID(),
        definition: { initialStageId: serviceStage.id, stages: [serviceStage] },
      };
      const saved =
        await subject.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate.execute(
          owner.id,
          serviceFunnel,
        );
      expect(saved).toMatchObject({
        kind: "save",
        data: {
          definition: {
            stages: [
              expect.objectContaining({
                defaultAssigneeSubjectId: agent.id,
                provider: serviceStage.provider,
                decisionModelId: serviceStage.decisionModelId,
              }),
            ],
          },
        },
      });
      await expect(
        subject.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate.execute(
          owner.id,
          {
            ...serviceFunnel,
            operationKey: randomUUID(),
            definition: {
              initialStageId: serviceStage.id,
              stages: [{ ...serviceStage, decisionModelId: "unassigned" }],
            },
          },
        ),
      ).rejects.toThrow("Decision model must be available");
      await expect(
        subject.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate.execute(
          owner.id,
          {
            ...serviceFunnel,
            operationKey: randomUUID(),
            definition: {
              initialStageId: serviceStage.id,
              stages: [
                { ...serviceStage, provider: { modelId: "unassigned" } },
              ],
            },
          },
        ),
      ).rejects.toThrow("work model must be available");
      for (const [storeId, defaultAssigneeSubjectId] of [
        [store.id, manager.id],
        [empty.id, agent.id],
      ]) {
        await expect(
          subject.ecommerceModuleStoreFindByIdCrmModuleFunnelCreate.execute(
            owner.id,
            {
              storeId,
              name: "Service",
              kind: "individual-service",
              operationKey: randomUUID(),
              definition: {
                initialStageId: "work",
                stages: [
                  {
                    id: "work",
                    name: "Work",
                    instruction: "",
                    actions: [],
                    defaultAssigneeSubjectId,
                  },
                ],
              },
            },
          ),
        ).rejects.toThrow("assignee must be linked to this store");
      }
      await expect(
        subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(owner.id, {
          ...employeeQuery,
          offset: 4,
          search: "MITARBEITER",
        }),
      ).resolves.toMatchObject({ items: [], total: 2 });
      await expect(
        subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(owner.id, {
          ...employeeQuery,
          search: assistant.slug,
        }),
      ).resolves.toMatchObject({ total: 0, items: [] });
      await expect(
        subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(owner.id, {
          ...employeeQuery,
          storeId: empty.id,
          search: "MITARBEITER",
        }),
      ).resolves.toMatchObject({ total: 0, items: [] });

      const tasks = await tx
        .insert(Task)
        .values(
          Array.from({ length: 104 }, (_, index) => ({
            stageId: "intake",
            status: index % 2 === 0 ? ("active" as const) : ("closed" as const),
            openingKey:
              index === 103
                ? STORE_EMPLOYEE_TRAINING_KEY_PREFIX + randomUUID()
                : randomUUID(),
            openingDigest: randomUUID(),
          })),
        )
        .returning({ id: Task.id });
      await tx.insert(SubjectTask).values(
        tasks.map(({ id }) => ({
          subjectId: owner.id,
          crmModuleTaskId: id,
          variant: "customer",
        })),
      );
      await tx.insert(FunnelTask).values(
        tasks.map((task, index) => ({
          taskId: task.id,
          funnelId:
            index === 102 ? foreign.id : [first.id, second.id][index % 2],
        })),
      );
      await tx.insert(FunnelTask).values([
        { taskId: tasks[0].id, funnelId: second.id, variant: "related" },
        { taskId: tasks[102].id, funnelId: first.id, variant: "related" },
      ]);

      const orderPrefix = randomUUID().slice(0, -3);
      const orders = await tx
        .insert(Order)
        .values(
          Array.from({ length: 103 }, (_, index) => ({
            id:
              index === 0 || index >= 100
                ? orderPrefix + index.toString(16).padStart(3, "0")
                : randomUUID(),
            status: index === 102 ? "new" : "paid",
          })),
        )
        .returning({
          id: Order.id,
          status: Order.status,
          createdAt: Order.createdAt,
        });
      await tx.insert(StoreOrder).values(
        orders.map(({ id }, index) => ({
          storeId: index === 101 ? empty.id : store.id,
          orderId: id,
        })),
      );
      await tx
        .insert(StoreOrder)
        .values({ storeId: store.id, orderId: orders[0].id });
      await expect(counts(manager.id, empty.id)).rejects.toThrow(
        "Permission error",
      );
      await expect(counts(wrongKind.id, store.id)).rejects.toThrow(
        "Permission error",
      );
      await expect(counts(owner.id, empty.id)).resolves.toEqual({
        productCount: 0,
        orderCount: 1,
        taskCount: 1,
      });
      const taskPage =
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
          owner.id,
          {
            storeId: store.id,
            limit: 100,
          },
        );
      expect(taskPage.items).toHaveLength(100);
      const remainingTasks =
        await subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.execute(
          owner.id,
          {
            storeId: store.id,
            cursor: taskPage.nextCursor!,
            limit: 100,
          },
        );
      expect(remainingTasks.items).toHaveLength(2);
      const orderScope = { storeId: store.id, orderId: orders[0].id };
      await subject.module.subjectsToEcommerceModuleOrders.create({
        data: {
          subjectId: owner.id,
          ecommerceModuleOrderId: orderScope.orderId,
        },
      });
      await tx.insert(TaskOrder).values(
        [tasks[0], tasks[1], tasks[102], tasks[103]].map((task) => ({
          taskId: task.id,
          orderId: orderScope.orderId,
        })),
      );
      const detail =
        await subject.ecommerceModuleStoreFindByIdOrderFindById.execute(
          manager.id,
          orderScope,
        );
      expect(detail.customers.map((customer) => customer.subjectId)).toEqual([
        owner.id,
      ]);
      expect(detail.tasks.map((task) => task.id).sort()).toEqual(
        [tasks[0].id, tasks[1].id].sort(),
      );
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFindById.execute(manager.id, {
          ...orderScope,
          orderId: orders[101].id,
        }),
      ).rejects.toThrow("Not Found");
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFindById.execute(manager.id, {
          ...orderScope,
          orderId: orders[102].id,
        }),
      ).rejects.toThrow("Not Found");
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFindById.execute(
          wrongKind.id,
          orderScope,
        ),
      ).rejects.toThrow("Permission error");
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFindById.execute(owner.id, {
          ...orderScope,
          orderId: orders[1].id,
        }),
      ).resolves.toMatchObject({ tasks: [], customers: [] });
      const buyer = { storeId: store.id, customerId: owner.id };
      const directory = { storeId: store.id, offset: 0, limit: 10 };
      await expect(
        subject.ecommerceModuleStoreFindByIdCustomerFind.execute(
          manager.id,
          directory,
        ),
      ).resolves.toMatchObject({
        items: [{ subjectId: owner.id, orderCount: 1 }],
        total: 1,
      });
      await expect(
        subject.ecommerceModuleStoreFindByIdCustomerFindById.execute(
          manager.id,
          buyer,
        ),
      ).resolves.toMatchObject({
        subjectId: owner.id,
        orderCount: 1,
      });
      await expect(
        subject.ecommerceModuleStoreFindByIdCustomerFind.execute(manager.id, {
          ...directory,
          search: owner.slug.toUpperCase(),
        }),
      ).resolves.toMatchObject({ total: 1 });
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFind.execute(manager.id, {
          ...directory,
          customerId: owner.id,
        }),
      ).resolves.toMatchObject({
        items: [{ id: orderScope.orderId }],
        total: 1,
      });
      await expect(
        subject.ecommerceModuleStoreFindByIdCustomerFindById.execute(
          manager.id,
          {
            ...buyer,
            customerId: agent.id,
          },
        ),
      ).rejects.toThrow("Not Found");
      await expect(
        subject.ecommerceModuleStoreFindByIdCustomerFind.execute(
          wrongKind.id,
          directory,
        ),
      ).rejects.toThrow("Permission error");
      const orderPage =
        await subject.ecommerceModuleStoreFindByIdOrderFind.execute(owner.id, {
          storeId: store.id,
          offset: 100,
          limit: 100,
        });
      expect(orderPage.items).toHaveLength(1);
      expect(orderPage.total).toBe(101);
      const orderSearch = {
        storeId: store.id,
        limit: 1,
        search: orderPrefix.toUpperCase(),
      };
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFind.execute(wrongKind.id, {
          ...orderSearch,
          offset: 0,
        }),
      ).rejects.toThrow("Permission error");
      const firstOrder =
        await subject.ecommerceModuleStoreFindByIdOrderFind.execute(
          manager.id,
          {
            ...orderSearch,
            offset: 0,
          },
        );
      const secondOrder =
        await subject.ecommerceModuleStoreFindByIdOrderFind.execute(
          manager.id,
          {
            ...orderSearch,
            offset: 1,
          },
        );
      expect(firstOrder).toMatchObject({ total: 2, nextOffset: 1 });
      for (const row of [...firstOrder.items, ...secondOrder.items]) {
        const original = orders.find((order) => order.id === row.id);
        expect(row).toMatchObject({
          status: original!.status,
          createdAt: original!.createdAt.toISOString(),
        });
      }
      expect(secondOrder).toMatchObject({ total: 2, nextOffset: undefined });
      expect(
        [...firstOrder.items, ...secondOrder.items].map(({ id }) => id).sort(),
      ).toEqual([orders[0].id, orders[100].id].sort());
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFind.execute(manager.id, {
          ...orderSearch,
          offset: 2,
        }),
      ).resolves.toMatchObject({ total: 2, items: [] });
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFind.execute(manager.id, {
          ...orderSearch,
          offset: 0,
          search: "%",
        }),
      ).resolves.toMatchObject({ total: 0, items: [] });
      await expect(
        subject.ecommerceModuleStoreFindByIdOrderFind.execute(manager.id, {
          ...orderSearch,
          offset: 0,
          storeId: empty.id,
        }),
      ).rejects.toThrow("Permission error");
      const firstProduct = await subject.storeProducts.list(
        owner.id,
        store.id,
        0,
        1,
        "sku_%",
      );
      const secondProduct = await subject.storeProducts.list(
        owner.id,
        store.id,
        1,
        1,
        "sku_%",
      );
      expect(firstProduct).toMatchObject({ total: 2, nextOffset: 1 });
      expect(secondProduct).toMatchObject({ total: 2, nextOffset: undefined });
      expect(
        new Set([
          firstProduct.items[0].product.id,
          secondProduct.items[0].product.id,
        ]).size,
      ).toBe(2);
      await expect(
        subject.storeProducts.list(manager.id, store.id, 1, 1, "sonDerAngebot"),
      ).resolves.toMatchObject({ total: 1, items: [] });
      await expect(
        subject.storeProducts.list(owner.id, store.id, 0, 1, "sku__"),
      ).resolves.toMatchObject({ total: 0, items: [] });
      await expect(
        subject.storeProducts.list(manager.id, empty.id, 0, 1, "sku_%"),
      ).rejects.toThrow("Permission error");
      for (const [actor, expectedProducts] of [
        [owner, 2],
        [manager, 1],
      ] as const) {
        const stores = await subject.ecommerceModuleStoreFind.execute(actor.id);
        const products = await subject.storeProducts.list(
          actor.id,
          store.id,
          0,
        );
        const employees =
          await subject.ecommerceModuleStoreFindByIdEmployeeFind.execute(
            actor.id,
            {
              storeId: store.id,
              offset: 0,
              limit: 100,
            },
          );
        expect(products.items).toHaveLength(expectedProducts);
        expect(products.total).toBe(expectedProducts);
        await expect(counts(actor.id, store.id)).resolves.toEqual({
          productCount: expectedProducts,
          orderCount: 101,
          taskCount: 102,
        });
        expect(employees.items.map(({ id }) => id).sort()).toEqual(
          [manager.id, agent.id].sort(),
        );
        expect(stores.find(({ id }) => id === store.id)).toMatchObject({
          productCount: products.items.length,
          employeeCount: employees.items.length,
        });
        if (actor.id === owner.id) {
          expect(stores.find(({ id }) => id === empty.id)).toMatchObject({
            productCount: 0,
            employeeCount: 0,
          });
        } else {
          expect(stores.map(({ id }) => id)).toEqual([store.id]);
        }
      }
      throw rollback;
    }),
  );
  await expect(test).rejects.toBe(rollback);
});

it("isolates physical items, delivery and each store's share of a paid invoice", async () => {
  const rollback = new Error("Rollback physical order fixture");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const subject = configureSubjectRecordAccess(createAppAssembly());
        const { ecommerce, billing } = subject.modules;
        const [merchant, manager] = await Promise.all([
          subject.create({ data: {} }),
          subject.create({ data: {} }),
        ]);
        const ownStore = await ecommerce.store.create({ data: {} });
        const otherStore = await ecommerce.store.create({ data: {} });
        for (const [subjectId, variant] of [
          [merchant.id, "owner"],
          [manager.id, "crm-manager"],
        ]) {
          await subject.module.subjectsToEcommerceModuleStores.create({
            data: { subjectId, ecommerceModuleStoreId: ownStore.id, variant },
          });
        }
        const order = await ecommerce.order.create({
          data: { status: "paid", comment: "Notes for both shipments" },
        });
        const currency = await billing.currency.create({
          data: { slug: randomUUID(), title: "Test currency", symbol: "TC" },
        });
        const [paymentIntent] = await tx
          .insert(Intent)
          .values({
            status: "processing",
            amount: 90,
            checkoutCurrencyId: currency.id,
          })
          .returning();
        await billing.paymentIntentsToCurrencies.create({
          data: { paymentIntentId: paymentIntent.id, currencyId: currency.id },
        });
        const invoice = await billing.invoice.create({
          data: { status: "paid", amount: 90, provider: "dummy" },
        });
        await billing.paymentIntentsToInvoices.create({
          data: { invoiceId: invoice.id, paymentIntentId: paymentIntent.id },
        });
        for (const [store, amount, address, quantity] of [
          [ownStore, "16.75", "Gate A", 2],
          [otherStore, "73.25", "Gate B", 3],
        ] as const) {
          await ecommerce.storesToOrders.create({
            data: { storeId: store.id, orderId: order.id },
          });
          const product = await ecommerce.product.create({
            data: { kind: "physical", title: { en: address } },
          });
          const offer = await ecommerce.storesToProducts.create({
            data: {
              storeId: store.id,
              productId: product.id,
              sku: randomUUID(),
            },
          });
          const line = await ecommerce.ordersToProducts.createSelection({
            data: {
              orderId: order.id,
              offerId: offer.id,
              productId: product.id,
              quantity,
              destination: { address },
            },
          });
          await ecommerce.order.ordersToBillingModulePaymentIntents.createSelection(
            {
              data: {
                orderId: order.id,
                billingModulePaymentIntentId: paymentIntent.id,
                orderLineId: line.id,
                offerId: offer.id,
                purchaseSnapshot: {
                  version: 1,
                  currencyId: currency.id,
                  amount,
                  orderAmount: "90",
                  purchaseType: "one_off",
                  parentLineId: null,
                  quoteVersion: "checkout",
                  quoteExpiresAt: "2030-01-01T00:00:00.000Z",
                  destination: { address },
                  charge: {
                    storeId: store.id,
                    providerStoreId: store.id,
                    offerId: offer.id,
                    productId: product.id,
                    role: "product",
                    recurrence: "first",
                    quantity,
                    stockQuantity: null,
                    amount,
                    formula: "fixed",
                    formulaVersion: "1",
                    inputs: {},
                  },
                },
              },
            },
          );
        }
        const buyer = await subject.create({ data: {} });
        await subject.module.subjectsToEcommerceModuleOrders.create({
          data: { subjectId: buyer.id, ecommerceModuleOrderId: order.id },
        });
        const page = {
          storeId: ownStore.id,
          customerId: buyer.id,
          offset: 0,
          limit: 10,
        };
        const ownerOrders =
          await subject.ecommerceModuleStoreFindByIdOrderFind.execute(
            merchant.id,
            page,
          );
        expect(ownerOrders.items).toMatchObject([
          {
            id: order.id,
            items: [{ product: { title: { en: "Gate A" } }, quantity: 2 }],
            total: { amount: 16.75, symbol: "TC" },
          },
        ]);
        const managerOrders =
          await subject.ecommerceModuleStoreFindByIdOrderFind.execute(
            manager.id,
            page,
          );
        expect(managerOrders.items[0].items).toEqual(
          ownerOrders.items[0].items,
        );
        expect(managerOrders.items[0]).not.toHaveProperty("total");
        const scope = { storeId: ownStore.id, orderId: order.id };
        const before =
          await subject.ecommerceModuleStoreFindByIdOrderFindById.execute(
            merchant.id,
            scope,
          );
        expect(before.lines).toMatchObject([
          { quantity: 2, destination: { address: "Gate A" } },
        ]);
        expect(before.comment).toBeNull();
        expect(before.payments).toMatchObject([
          {
            id: paymentIntent.id,
            amount: 16.75,
            paid: null,
            currency: "TC",
            invoices: [{ id: invoice.id, status: "paid" }],
          },
        ]);
        const limited =
          await subject.ecommerceModuleStoreFindByIdOrderFindById.execute(
            manager.id,
            scope,
          );
        expect(limited.payments).toBeUndefined();
        await tx
          .update(Intent)
          .set({ status: "succeeded" })
          .where(eq(Intent.id, paymentIntent.id));
        const confirmed =
          await subject.ecommerceModuleStoreFindByIdOrderFindById.execute(
            merchant.id,
            scope,
          );
        expect(confirmed.payments).toMatchObject([
          { status: "succeeded", paid: 16.75 },
        ]);
        const otherCurrency = await billing.currency.create({
          data: { slug: randomUUID(), title: "Another currency", symbol: "AC" },
        });
        await tx
          .update(Intent)
          .set({ checkoutCurrencyId: otherCurrency.id })
          .where(eq(Intent.id, paymentIntent.id));
        const conflictingCurrency =
          await subject.ecommerceModuleStoreFindByIdOrderFindById.execute(
            merchant.id,
            scope,
          );
        expect(conflictingCurrency.payments).toMatchObject([
          { amount: null, currency: null, paid: null },
        ]);
        await tx
          .update(Intent)
          .set({ checkoutCurrencyId: currency.id })
          .where(eq(Intent.id, paymentIntent.id));
        await tx
          .update(Invoice)
          .set({ amount: 89 })
          .where(eq(Invoice.id, invoice.id));
        const inconsistent =
          await subject.ecommerceModuleStoreFindByIdOrderFindById.execute(
            merchant.id,
            scope,
          );
        expect(inconsistent.payments).toMatchObject([
          { amount: 16.75, paid: null },
        ]);
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});

it("assigns the store product's funnel to every open SKU and keeps other stores independent", async () => {
  const rollback = new Error("Rollback store workflow selection");
  await expect(
    getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const subject = configureSubjectRecordAccess(createAppAssembly());
        const { ecommerce, crm } = subject.modules;
        const store = await ecommerce.store.create({ data: {} });
        const other = await ecommerce.store.create({ data: {} });
        const agent = await subject.create({ data: { variant: "agent" } });
        const product = await ecommerce.product.create({
          data: { kind: "service", type: "one_off", slug: randomUUID() },
        });
        const otherProduct = await ecommerce.product.create({
          data: { kind: "service", type: "one_off", slug: randomUUID() },
        });
        async function offer(storeId: string, productId = product.id) {
          return ecommerce.storesToProducts.create({
            data: { storeId, productId, sku: randomUUID() },
          });
        }
        const first = await offer(store.id);
        const second = await offer(store.id);
        const foreign = await offer(other.id, otherProduct.id);
        const createFunnel = (storeId: string) =>
          ecommerce.storesToCrmModuleFunnels.save({
            storeId,
            name: randomUUID(),
            kind: "individual-service",
            operationKey: randomUUID(),
            definition: {
              initialStageId: "work",
              stages: [
                {
                  id: "work",
                  name: "Work",
                  instruction: "Answer the buyer",
                  defaultAssigneeSubjectId: agent.id,
                  actions: [],
                },
              ],
            },
          });
        const funnel = await createFunnel(store.id);
        const replacement = await createFunnel(store.id);
        const foreignFunnel = await createFunnel(other.id);
        const links = ecommerce.storesToProductsToCrmModuleFunnels;
        const scope = { storeId: store.id, productId: product.id };
        await expect(links.forProduct(scope)).resolves.toBeNull();
        await expect(
          links.assign({ ...scope, funnelId: foreignFunnel.id }),
        ).rejects.toThrow("this store");
        await links.assign({
          ...scope,
          funnelId: funnel.id,
          expectedFunnelId: null,
        });
        const list = () =>
          links.find({
            params: {
              filters: {
                and: [
                  {
                    column: "offerId",
                    method: "inArray",
                    value: [first.id, second.id, foreign.id],
                  },
                ],
              },
            },
          });
        const saved = await list();
        expect(saved.map((row) => row.offerId).sort()).toEqual(
          [first.id, second.id].sort(),
        );
        await links.assign({
          ...scope,
          funnelId: funnel.id,
          expectedFunnelId: null,
        });
        expect(await list()).toEqual(saved);
        await links.assign({
          ...scope,
          funnelId: replacement.id,
          expectedFunnelId: funnel.id,
        });
        for (const offerId of [first.id, second.id]) {
          await expect(
            links.resolve({ ...scope, offerId, kind: "individual-service" }),
          ).resolves.toMatchObject({ id: replacement.id });
        }
        await expect(
          links.forProduct({ ...scope, storeId: other.id }),
        ).resolves.toBeNull();
        await expect(
          links.resolve({
            ...scope,
            offerId: foreign.id,
            kind: "individual-service",
          }),
        ).rejects.toThrow("does not match");
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});
