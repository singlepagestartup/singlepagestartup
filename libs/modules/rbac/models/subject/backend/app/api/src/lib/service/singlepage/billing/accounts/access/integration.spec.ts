/**
 * BDD Suite: wallet transfer retries
 * Given two senders, one with two wallets
 * When they reuse the same transfer key
 * Then a retry returns one receipt per sender and cannot debit the sender's other wallet.
 */
import { randomUUID } from "node:crypto";
import { Table as Balance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { Service as WalletOperationKey } from "../../../../startup/billing/accounts/orders/wallet-operation-key";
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

it("permits a transfer retry on the same wallet and independent use of the key by another owner", async () => {
  const subject = configureSubjectRecordAccess(createAppAssembly());
  const { billing } = subject.modules;
  const access = new WalletOperationKey(subject);
  const rollback = new Error("Discard transfers");
  try {
    await getDrizzle({}).transaction((tx) =>
      withConsistencyDatabase(tx, async () => {
        const owner = await subject.create({ data: {} });
        const other = await subject.create({ data: {} });
        const currency = await billing.currency.create({
          data: {
            slug: randomUUID(),
            title: "test",
            symbol: "T",
            minorUnitDigits: 2,
          },
        });
        const currencyId = currency.id;
        async function account(subjectId: string, variant = "default") {
          const { id } = await billing.wallet.create({
            data: { currencyMode: "single", allowedCurrencyIds: [currencyId] },
          });
          await subject.module.subjectsToBillingModuleWallets.create({
            data: { subjectId, billingModuleWalletId: id, variant },
          });
          await tx
            .insert(Balance)
            .values({ walletId: id, currencyId, amount: "10" });
          return id;
        }
        const first = await account(owner.id);
        const second = await account(owner.id, "secondary");
        const independent = await account(other.id);
        const recipientWalletId = await account(other.id, "secondary");
        const operationKey = randomUUID();
        async function transfer(
          subjectId: string,
          senderWalletId: string,
          key = operationKey,
        ) {
          await access.verifyOperationKey(
            subjectId,
            senderWalletId,
            "transfer",
            key,
          );
          return billing.transaction.postWalletOperation({
            senderWalletId,
            recipientWalletId,
            currencyId,
            amount: "5",
            operationType: "transfer",
            operationKey: key,
            purpose: "transfer",
            movements: [
              {
                fromWalletId: senderWalletId,
                toWalletId: recipientWalletId,
                currencyId,
                amount: "5",
              },
            ],
            charges: [],
          });
        }
        const receipt = await transfer(owner.id, first);
        await expect(transfer(owner.id, first)).resolves.toMatchObject({
          id: receipt.id,
        });
        await expect(transfer(owner.id, second)).rejects.toThrow(
          "another wallet",
        );
        const independentReceipt = await transfer(other.id, independent);
        expect(independentReceipt.id).not.toBe(receipt.id);
        const balance = async (id: string) =>
          (await billing.transaction.availableBalance(id, currencyId))
            .available;
        await expect(balance(first)).resolves.toBe("5");
        await expect(balance(second)).resolves.toBe("10");
        await expect(balance(independent)).resolves.toBe("5");
        await expect(balance(recipientWalletId)).resolves.toBe("20");
        await transfer(owner.id, second, randomUUID());
        await expect(balance(second)).resolves.toBe("5");
        throw rollback;
      }),
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
});
