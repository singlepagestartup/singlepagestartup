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
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { ProviderConnections } from "../../startup/provider-connections";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { eq, isNull } from "drizzle-orm";

it("keeps outbound provider assignments out of sign-in and scopes resolution to the assigned store and assistant", async () => {
  const db = getDrizzle({});
  const rollback = new Error("rollback provider fixtures");
  await expect(
    db.transaction(async (tx) =>
      withConsistencyDatabase(tx, async () => {
        const subject = configureSubjectRecordAccess(createAppAssembly());
        const owner = await subject.create({ data: {} });
        const assistant = await subject.create({ data: { variant: "agent" } });
        const store = await subject.modules.ecommerce.store.create({
          data: {},
        });
        const storeLinks = subject.module.subjectsToEcommerceModuleStores;
        await storeLinks.create({
          data: {
            variant: "owner",
            subjectId: owner.id,
            ecommerceModuleStoreId: store.id,
          },
        });
        await storeLinks.create({
          data: {
            variant: "crm-agent",
            subjectId: assistant.id,
            ecommerceModuleStoreId: store.id,
          },
        });
        const providers = new ProviderConnections(subject);
        const connect = {
          storeId: store.id,
          subjectId: assistant.id,
          provider: "openai",
          label: "Employee account",
          externalAccount: "synthetic",
          secret: "synthetic-secret",
        } as const;
        await expect(providers.connect(assistant.id, connect)).rejects.toThrow(
          "ownership",
        );
        await expect(
          providers.connect(owner.id, { ...connect, storeId: undefined }),
        ).rejects.toThrow("Administrator");
        const admin = await subject.create({ data: {} });
        const [adminRole] = await subject.module.role.find({
          params: {
            filters: {
              and: [{ column: "slug", method: "eq", value: "admin" }],
            },
            limit: 1,
          },
        });
        if (!adminRole) throw new Error("The admin role is required");
        await subject.module.subjectsToRoles.create({
          data: { subjectId: admin.id, roleId: adminRole.id },
        });
        const standalone = await subject.create({ data: { variant: "agent" } });
        const standaloneKey = await providers.connect(admin.id, {
          ...connect,
          storeId: undefined,
          subjectId: standalone.id,
        });
        const standaloneSettings = await providers.associations(
          admin.id,
          undefined,
          standalone.id,
        );
        expect(standaloneSettings.connections[0]).toMatchObject({
          id: standaloneKey.id,
          subjectId: standalone.id,
          maskedKey: "sy••••••••et",
        });
        expect(
          JSON.stringify(standaloneSettings).includes(connect.secret),
        ).toBe(false);
        await expect(
          providers.connect(admin.id, {
            ...connect,
            storeId: undefined,
            subjectId: owner.id,
          }),
        ).rejects.toThrow("Select an agent Subject");
        const created = await providers.connect(owner.id, connect);
        const links = subject.module.subjectsToIdentities;
        const connection = await links.providerConnection(assistant.id);
        if (!connection) throw new Error("Missing Subject connection");
        expect(connection.id).toBe(created.id);
        expect(connection.subjectId).toBe(assistant.id);
        await expect(providers.connect(owner.id, connect)).rejects.toThrow(
          "already has",
        );
        const colleague = await subject.create({ data: { variant: "agent" } });
        await storeLinks.create({
          data: {
            variant: "crm-agent",
            subjectId: colleague.id,
            ecommerceModuleStoreId: store.id,
          },
        });
        await providers.connect(owner.id, {
          ...connect,
          subjectId: colleague.id,
        });
        const colleagueIdentity = await links.providerConnection(colleague.id);
        expect(colleagueIdentity?.identityId).not.toBe(connection.identityId);
        const identities = subject.module.identity;
        await expect(
          identities.findById({ id: connection.identityId }),
        ).resolves.toBeFalsy();
        await expect(
          identities.find({
            params: {
              filters: {
                and: [
                  { column: "id", method: "eq", value: connection.identityId },
                ],
              },
            },
          }),
        ).resolves.toEqual([]);
        await expect(
          identities.update({
            id: connection.identityId,
            data: { email: "test@example.com" } as Parameters<
              typeof identities.update
            >[0]["data"],
          }),
        ).resolves.toBeNull();
        await expect(
          identities.update({
            id: connection.identityId,
            data: {
              usage: "inbound",
              provider: "email_and_password",
            } as Parameters<typeof identities.update>[0]["data"],
          }),
        ).resolves.toBeNull();
        await identities.delete({ id: connection.identityId });
        await expect(
          links.find({
            params: {
              filters: {
                and: [
                  {
                    column: "identityId",
                    method: "eq",
                    value: connection.identityId,
                  },
                ],
              },
            },
          }),
        ).resolves.toEqual([]);
        await expect(
          links.update({ id: connection.id, data: { variant: "default" } }),
        ).resolves.toBeNull();
        await expect(
          links.create({
            data: {
              identityId: connection.identityId,
              subjectId: assistant.id,
            },
          }),
        ).rejects.toThrow("inbound");
        const resolve = (subjectId: string, storeId = store.id) =>
          providers.resolveWork(storeId, subjectId, "text", {
            payer: "store-owner",
          });
        await expect(resolve(assistant.id, randomUUID())).rejects.toThrow(
          "does not belong",
        );
        const pinned = await resolve(assistant.id);
        const dispatch = (binding: typeof pinned) =>
          providers.credential(store.id, assistant.id, binding);
        await expect(dispatch(pinned)).resolves.toBe(connect.secret);
        await expect(
          providers.credential(store.id, colleague.id, pinned),
        ).rejects.toThrow("credential changed");
        await expect(
          providers.revoke(owner.id, {
            subjectId: colleague.id,
            storeId: store.id,
            connectionId: connection.id,
            expectedVersion: pinned.version,
          }),
        ).rejects.toThrow("connection changed");
        const replacement = await providers.rotate(owner.id, {
          subjectId: assistant.id,
          storeId: store.id,
          connectionId: connection.id,
          expectedVersion: pinned.version,
          secret: "synthetic-replacement",
        });
        expect(JSON.stringify(replacement)).not.toContain(
          "synthetic-replacement",
        );
        const employeeKey = async () =>
          (await providers.associations(owner.id, store.id, assistant.id))
            .connections[0];
        expect(await employeeKey()).toMatchObject({
          maskedKey: "sy••••••••nt",
        });
        expect(
          JSON.stringify(await providers.associations(owner.id, store.id)),
        ).not.toContain("maskedKey");
        const rotated = await resolve(assistant.id);
        expect(rotated.version).not.toBe(pinned.version);
        await expect(dispatch(pinned)).rejects.toThrow("credential changed");
        await expect(dispatch(rotated)).resolves.toBe("synthetic-replacement");
        await expect(
          providers.rotate(owner.id, {
            subjectId: assistant.id,
            storeId: store.id,
            connectionId: connection.id,
            expectedVersion: pinned.version,
            secret: "stale-rotation",
          }),
        ).rejects.toThrow("connection changed");
        await expect(dispatch(rotated)).resolves.toBe("synthetic-replacement");
        await providers.revoke(owner.id, {
          subjectId: assistant.id,
          storeId: store.id,
          connectionId: connection.id,
          expectedVersion: rotated.version,
        });
        await expect(dispatch(rotated)).rejects.toThrow("credential changed");
        expect(await employeeKey()).not.toHaveProperty("maskedKey");
        await expect(resolve(assistant.id)).rejects.toThrow("this agent");
        const other = await resolve(colleague.id);
        await expect(
          providers.credential(store.id, colleague.id, other),
        ).resolves.toBe(connect.secret);
        const reissued = await providers.connect(owner.id, {
          ...connect,
          secret: "short-key",
        });
        expect(await employeeKey()).not.toHaveProperty("maskedKey");
        expect(reissued.id).not.toBe(created.id);
        await expect(dispatch(rotated)).rejects.toThrow("credential changed");
        await expect(
          links.historicalProviderConnection(created.id),
        ).resolves.toMatchObject({
          subjectId: assistant.id,
          identityId: connection.identityId,
        });
        const [revoked] = await tx
          .select({ cleared: isNull(Identity.password) })
          .from(Identity)
          .where(eq(Identity.id, connection.identityId));
        expect(revoked.cleared).toBe(true);
        const initial = await employeeKey();
        const switchProvider = {
          subjectId: assistant.id,
          storeId: store.id,
          connectionId: reissued.id,
          expectedVersion: initial.version,
          secret: "new-provider-credential",
          label: "New team",
          externalAccount: "New account",
          provider: "openrouter" as const,
        };
        await expect(
          providers.rotate(owner.id, switchProvider),
        ).rejects.toThrow("OpenRouter");
        expect(await employeeKey()).toEqual(initial);
        const binding = await resolve(assistant.id);
        await expect(dispatch(binding)).resolves.toBe("short-key");
        const models = [
          {
            capability: "text" as const,
            model: "test/small",
            terms: {
              maxInputTokens: 1000,
              maxOutputTokens: 250,
              maxCostUsd: "1",
              inputUsdPerMillion: "2",
              outputUsdPerMillion: "3",
              settlementCurrency: "usd" as const,
              workMultiplier: "1",
              version: "v1",
            },
          },
        ];
        await providers.rotate(owner.id, { ...switchProvider, models });
        const changed = await employeeKey();
        expect(changed).toMatchObject({
          provider: "openrouter",
          label: "New team",
          externalAccount: "New account",
          models,
        });
        await expect(dispatch(binding)).rejects.toThrow("credential changed");
        const next = await providers.resolve(store.id, assistant.id, "text");
        expect(next).toMatchObject({
          provider: "openrouter",
          model: "test/small",
          externalAccount: "New account",
        });
        await expect(
          providers.credential(store.id, assistant.id, next),
        ).resolves.toBe(switchProvider.secret);
        await providers.rotate(owner.id, {
          ...switchProvider,
          expectedVersion: changed.version,
          secret: "rotated-provider-credential",
        });
        const sameProvider = await employeeKey();
        expect(sameProvider.models).toEqual(models);
        await providers.rotate(owner.id, {
          ...switchProvider,
          expectedVersion: sameProvider.version,
          provider: "openai",
          secret: "restored-credential",
        });
        expect(await employeeKey()).toMatchObject({
          provider: "openai",
          models: [],
        });
        const shared = await links.providerConnection(assistant.id);
        if (!shared) throw Error("Missing shared provider assignment");
        const otherStore = await subject.modules.ecommerce.store.create({
          data: {},
        });
        await storeLinks.create({
          data: {
            subjectId: assistant.id,
            ecommerceModuleStoreId: otherStore.id,
            variant: "crm-agent",
          },
        });
        await expect(
          providers.revoke(owner.id, {
            storeId: store.id,
            subjectId: assistant.id,
            connectionId: shared.id,
            expectedVersion: shared.version,
          }),
        ).rejects.toThrow("dedicated store agent");
        expect(
          (await providers.list(owner.id, store.id)).connections.map(
            (row) => row.id,
          ),
        ).not.toContain(shared.id);
        expect((await links.providerConnection(assistant.id))?.version).toBe(
          shared.version,
        );
        throw rollback;
      }),
    ),
  ).rejects.toBe(rollback);
});

it("creates employees without a key and uses their manually assigned Identity for both funding paths and all capabilities", async () => {
  const secret = "employee-test-" + randomUUID();
  const previous = process.env.OPEN_AI_API_KEY;
  process.env.OPEN_AI_API_KEY = secret;
  const rollback = new Error("rollback employee Identity fixtures");
  try {
    await expect(
      getDrizzle({}).transaction(async (tx) =>
        withConsistencyDatabase(tx, async () => {
          const subject = configureSubjectRecordAccess(createAppAssembly());
          const owner = await subject.create({ data: {} });
          const store = await subject.modules.ecommerce.store.create({
            data: {},
          });
          await subject.module.subjectsToEcommerceModuleStores.create({
            data: {
              variant: "owner",
              subjectId: owner.id,
              ecommerceModuleStoreId: store.id,
            },
          });
          const command = {
            kind: "create-employee",
            employee: {
              storeId: store.id,
              name: "Service employee",
              operationKey: randomUUID(),
            },
          } as const;
          const created =
            await subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
              owner.id,
              command.employee,
            );
          if (created.kind !== "create-employee")
            throw new Error("Expected an employee");
          const employeeId = created.data.id;

          await expect(
            subject.ecommerceModuleStoreFindByIdEmployeeCreate.execute(
              owner.id,
              command.employee,
            ),
          ).resolves.toMatchObject({ data: { id: employeeId } });
          const links = subject.module.subjectsToIdentities;
          const providers = subject.providerConnections;
          expect(await links.providerConnection(employeeId)).toBeUndefined();
          await expect(
            providers.resolveWork(store.id, employeeId, "text", {
              payer: "store-owner",
            }),
          ).rejects.toThrow("this agent");
          expect(await links.providerConnection(employeeId)).toBeUndefined();
          await providers.connect(owner.id, {
            storeId: store.id,
            subjectId: employeeId,
            provider: "openai",
            secret: "synthetic-manually-assigned",
            externalAccount: "fixture",
            label: "Employee key",
          });
          const identity = await links.providerConnection(employeeId);
          if (!identity)
            throw new Error("Expected the manually linked Identity");
          const [existingUsd] = await subject.modules.billing.currency.find({
            params: {
              filters: {
                and: [{ column: "slug", method: "eq", value: "usd" }],
              },
              limit: 1,
            },
          });
          const usd =
            existingUsd ??
            (await subject.modules.billing.currency.create({
              data: { slug: "usd" },
            }));
          const tariff = {
            currencyId: usd.id,
            settlementCurrency: "usd" as const,
            formula: "provider_usd * 2",
            inputs: {},
            formulaVersion: "1",
          };
          const task = { customerId: randomUUID(), orderId: randomUUID() };
          for (const funding of [
            { payer: "customer", currencyId: usd.id, workTariff: tariff },
            { payer: "store-owner", currencyId: usd.id },
          ] as const) {
            const scope = providers.workScope(
              task,
              { output: "chat" },
              funding,
            );
            for (const capability of [
              "text",
              "decision",
              "embedding",
              "compression",
              "vision",
              "image",
              "transcription",
            ] as const) {
              const binding = await providers.resolveWork(
                store.id,
                employeeId,
                capability,
                scope,
              );
              expect(binding).toMatchObject({
                mode: "identity",
                identityId: identity.identityId,
                version: identity.version,
                ownerId: owner.id,
                terms: {
                  settlementPolicy: "actual-usd",
                  ...(funding.payer === "customer" && {
                    workTariff: JSON.stringify(tariff),
                  }),
                },
              });
              await expect(
                providers.credential(store.id, employeeId, binding),
              ).resolves.toBe("synthetic-manually-assigned");
            }
          }
          throw rollback;
        }),
      ),
    ).rejects.toBe(rollback);
  } finally {
    if (previous === undefined) delete process.env.OPEN_AI_API_KEY;
    else process.env.OPEN_AI_API_KEY = previous;
  }
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});
