import { randomUUID } from "node:crypto";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { createService } from "../../bootstrap";

const service = createService(createAppAssembly());

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

async function inRollback(test: () => Promise<void>) {
  const rollback = new Error("Rollback Action fixture");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      await test();
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}

describe("Given an internal Action operation", () => {
  it("reuses its UUID and keeps the operation outside ordinary Action CRUD", async () => {
    await inRollback(async () => {
      const id = randomUUID();
      const payload = { type: "test-operation", key: randomUUID() };
      const [created, replay] = await Promise.all([
        service.createOperation({ id, payload }),
        service.createOperation({ id, payload }),
      ]);
      expect(created).toMatchObject({ id, payload, expiresAt: null });
      expect(replay).toEqual(created);
      await expect(
        service.findOperations<typeof payload>({
          type: payload.type,
          payload: { key: payload.key },
        }),
      ).resolves.toEqual([created]);
      await expect(
        service.findOperation({ id, type: "unrelated" }),
      ).resolves.toBeUndefined();

      const selection = {
        params: {
          filters: {
            and: [{ column: "id", method: "eq" as const, value: id }],
          },
        },
      };
      await expect(service.find(selection)).resolves.toEqual([]);
      await expect(service.count(selection)).resolves.toBe(0);
      expect(await service.findById({ id })).toBeFalsy();
      expect(await service.update({ id, data: { payload: {} } })).toBeFalsy();
      expect(
        await service.consume({ id, data: { consumedAt: new Date() } }),
      ).toBeFalsy();
      expect(await service.delete({ id })).toBeFalsy();
      await expect(
        service.findOperation({ id, type: payload.type }),
      ).resolves.toEqual(created);
    });
  });

  it("keeps ordinary Action expiry and rejects input for the reserved variant", async () => {
    await inRollback(async () => {
      const action = await service.create({ data: {} });
      expect(action.expiresAt.getTime()).toBeGreaterThan(
        Date.now() + 5 * 60 * 60 * 1000,
      );
      await expect(
        service.create({ data: { expiresAt: null } }),
      ).rejects.toThrow();
      await expect(
        service.create({ data: { variant: "operation" } }),
      ).rejects.toThrow("Reserved action variant");
      await expect(
        service.update({
          id: action.id,
          data: { variant: "operation" },
        }),
      ).rejects.toThrow("Reserved action variant");
      await expect(
        service.consume({
          id: action.id,
          data: { expiresAt: null },
        }),
      ).rejects.toThrow();
    });
  });

  it("retains a retired operation until expiry and frees the key after cleanup", async () => {
    await inRollback(async () => {
      const activeId = randomUUID();
      const retainedId = randomUUID();
      const expiredId = randomUUID();
      const payload = { type: randomUUID() };
      await service.createOperation({ id: activeId, payload });
      const retained = await service.createOperation({
        id: retainedId,
        payload,
      });
      await service.createOperation({ id: expiredId, payload });

      const retention = new Date(Date.now() + 60_000);
      const updated = await service.updateOperation({
        id: retainedId,
        payload,
        expiresAt: retention,
      });
      expect(updated).toMatchObject({ id: retainedId, expiresAt: retention });
      await expect(
        service.createOperation({ id: retainedId, payload }),
      ).resolves.toEqual(updated);
      await expect(
        service.updateOperation({
          id: retained.id,
          payload,
        }),
      ).resolves.toBeUndefined();

      const cutoff = new Date(0);
      const ordinary = await service.create({ data: { expiresAt: cutoff } });
      const retire = () =>
        service.retireOperation({
          id: expiredId,
          type: payload.type,
          expiresAt: cutoff,
        });
      expect(await Promise.all([retire(), retire()])).toEqual(
        expect.arrayContaining([true, false]),
      );
      await expect(
        service.findOperations({
          type: payload.type,
          activeOnly: true,
        }),
      ).resolves.toEqual([expect.objectContaining({ id: activeId })]);
      await expect(
        service.createOperation({ id: expiredId, payload }),
      ).rejects.toThrow("Operation key is unavailable");

      await service.purgeExpired({ now: cutoff });

      expect(await service.findById({ id: ordinary.id })).toBeFalsy();
      await expect(
        service.createOperation({ id: expiredId, payload }),
      ).resolves.toMatchObject({
        id: expiredId,
        expiresAt: null,
      });
      await expect(
        service.findOperation({ id: retainedId, type: payload.type }),
      ).resolves.toEqual(updated);
      await expect(
        service.findOperation({ id: activeId, type: payload.type }),
      ).resolves.toMatchObject({
        id: activeId,
        expiresAt: null,
      });
    });
  });
});
