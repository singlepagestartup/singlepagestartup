/**
 * BDD Scenario: posting expenses on a customer's account.
 * Given an owner with 100 USD and two operators with separate grants
 * When they enable accounting debt and post 130 USD twice with the same key
 * Then the owner sees one debit, keeps the debt after opt-out and can repay it.
 */
import { randomUUID } from "node:crypto";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import type {
  IAccountWallet,
  IWalletResults,
} from "@sps/rbac/models/subject/sdk/model";
import { Service as UpdatePolicy } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/billing-module/wallet/id/negative-balance-policy/update";
import { walletSessions } from "../../../test-utils/wallet-session";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("separates the two private grants, preserves balances on denial and checks retries after revocation", async () => {
  const { api, subject, session } = await walletSessions();
  const { role, subjectsToRoles } = subject.module;
  const { permission, rolesToPermissions } = role.module;
  const { billing } = subject.modules;
  const rollback = new Error("Discard accounting scenario");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await session();
      const settings = await session(null);
      const bookkeeper = await session(null);
      const admin = await session("admin");
      const [usd] = await billing.currency.find({
        params: {
          filters: { and: [{ column: "slug", method: "eq", value: "usd" }] },
        },
      });
      const { id } = await owner.read<{ id: string }>(owner.wallets, "POST", {
        title: "Books",
        currencyIds: [usd.id],
      });
      const recipient = await billing.wallet.createWithCurrencies([usd.id]);
      await billing.walletsToCurrencies.applyDelta(id, usd.id, "100");
      const account = owner.wallets + "/" + id;
      const balance = async () =>
        (await owner.read<IAccountWallet>(account)).balances[0];
      const policy = (actor: typeof owner) =>
        actor.wallets + "/" + id + "/negative-balance-policy";
      const transfers = (actor: typeof owner) =>
        actor.wallets + "/" + id + "/accounting-transfers";
      const enable = { allowNegativeBalance: true };
      const entry = {
        recipientWalletId: recipient.id,
        currencyId: usd.id,
        amount: "130",
        purpose: "Stock adjustment",
        operationKey: randomUUID(),
      };
      async function delegate(
        actor: typeof owner,
        method: string,
        route: string,
      ) {
        const resolved = await permission.resolveByRoute({
          permission: { type: "HTTP", route, method },
        });
        if (!resolved.permission)
          throw new Error("Seed the accounting permissions");
        const action = await role.create({
          data: { title: randomUUID(), slug: randomUUID() },
        });
        await rolesToPermissions.create({
          data: { roleId: action.id, permissionId: resolved.permission.id },
        });
        const membership = await subjectsToRoles.create({
          data: { subjectId: actor.id, roleId: action.id },
        });
        await role.update({ id: action.id, data: { slug: randomUUID() } });
        return membership;
      }
      await delegate(settings, "PATCH", policy(settings));
      const membership = await delegate(
        bookkeeper,
        "POST",
        transfers(bookkeeper),
      );
      expect((await api.request(policy(owner), { method: "PATCH" })).ok).toBe(
        false,
      );
      for (const actor of [owner, bookkeeper]) {
        expect(
          (await actor.request(policy(actor), "PATCH", enable)).status,
        ).toBe(403);
      }
      for (const actor of [owner, settings]) {
        expect(
          (await actor.request(transfers(actor), "POST", entry)).status,
        ).toBe(403);
      }
      expect(
        (await settings.request(policy(owner), "PATCH", enable)).status,
      ).toBe(401);
      expect(
        (await billing.wallet.findById({ id }))?.allowNegativeBalance,
      ).toBe(false);
      const post = () =>
        bookkeeper.request(transfers(bookkeeper), "POST", entry);
      expect((await post()).status).toBe(402);
      expect((await balance()).available).toBe("100");
      expect(
        await billing.walletsToCurrencies.total(recipient.id, usd.id),
      ).toBe("0");
      const update = await settings.request(policy(settings), "PATCH", enable);
      expect(update.status).toBe(200);
      expect(update.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await update.json()).toEqual({ data: { id, ...enable } });
      for (const extra of [
        enable,
        { walletId: recipient.id },
        { operationType: "checkout" },
        { invoiceId: randomUUID() },
        { movements: [] },
      ]) {
        expect(
          (
            await bookkeeper.request(transfers(bookkeeper), "POST", {
              ...entry,
              ...extra,
            })
          ).status,
        ).toBe(400);
      }
      const policyOverride = jest
        .spyOn(UpdatePolicy.prototype, "execute")
        .mockRejectedValue(
          new Error("Conflict error. Policy frozen by project"),
        );
      let receipt: IWalletResults["accountingTransfer"];
      try {
        expect(
          (
            await settings.request(policy(settings), "PATCH", {
              allowNegativeBalance: false,
            })
          ).status,
        ).toBe(409);
        receipt = await bookkeeper.read<IWalletResults["accountingTransfer"]>(
          transfers(bookkeeper),
          "POST",
          entry,
        );
      } finally {
        policyOverride.mockRestore();
      }
      expect(await balance()).toMatchObject({
        total: "-30",
        available: "-30",
        held: "0",
      });
      await admin.read(policy(admin), "PATCH", { allowNegativeBalance: false });
      expect(
        await bookkeeper.read(transfers(bookkeeper), "POST", entry),
      ).toEqual(receipt);
      expect(
        (
          await bookkeeper.request(transfers(bookkeeper), "POST", {
            ...entry,
            amount: "131",
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await bookkeeper.request(transfers(bookkeeper), "POST", {
            ...entry,
            operationKey: randomUUID(),
          })
        ).status,
      ).toBe(402);
      expect(
        (await admin.request(transfers(admin), "POST", entry)).status,
      ).toBe(409);
      await subjectsToRoles.delete({ id: membership.id });
      expect((await post()).status).toBe(403);
      expect((await balance()).total).toBe("-30");
      expect(
        await billing.walletsToCurrencies.total(recipient.id, usd.id),
      ).toBe("130");
      const history = await owner.read<IWalletResults["history"]>(
        account + "/history",
      );
      expect(history.items).toMatchObject([
        {
          id: receipt.receiptId,
          kind: "accounting",
          initiatorId: bookkeeper.id,
          totals: [{ walletId: id, net: "-130" }],
        },
      ]);
      await billing.transaction.creditExternal({
        walletId: id,
        currencyId: usd.id,
        amount: "50",
        operationKey: randomUUID(),
        purpose: "Deposit",
      });
      expect((await balance()).available).toBe("20");
      const archived = await billing.wallet.createWithCurrencies([usd.id]);
      await billing.wallet.delete({ id: archived.id });
      expect(
        (
          await admin.request(
            policy(admin).replace(id, archived.id),
            "PATCH",
            enable,
          )
        ).status,
      ).toBe(404);
      // The gateway treats role-less Permissions as public. Neither action may accept that decision.
      for (const [method, route, body] of [
        ["PATCH", policy(owner), enable],
        ["POST", transfers(owner), entry],
      ] as const) {
        const { permission: grant } = await permission.resolveByRoute({
          permission: { type: "HTTP", route, method },
        });
        if (!grant) throw new Error("Missing wallet Permission");
        const assignments = await rolesToPermissions.find({
          params: {
            filters: {
              and: [{ column: "permissionId", method: "eq", value: grant.id }],
            },
          },
        });
        for (const row of assignments)
          await rolesToPermissions.delete({ id: row.id });
        expect((await owner.request(route, method, body)).status).toBe(403);
      }
      expect(
        (await billing.wallet.findById({ id }))?.allowNegativeBalance,
      ).toBe(false);
      expect((await balance()).available).toBe("20");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);
