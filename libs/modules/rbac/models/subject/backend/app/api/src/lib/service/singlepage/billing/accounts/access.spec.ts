import { walletCommandSchema } from "@sps/rbac/models/subject/sdk/model";
import { WalletAccess, type AccountServices } from "./access";

it("allows only platform administrators and owners of the selected store to read its wallets", async () => {
  const find = jest.fn().mockImplementation(({ params }) => {
    const values = params.filters.and.map(
      ({ value }: { value: string }) => value,
    );
    return Promise.resolve(
      values.join(":") === "store-owner:store:owner" ? [{}] : [],
    );
  });
  const access = new WalletAccess({
    isAdmin: async (id: string) => id === "admin",
    module: { subjectsToEcommerceModuleStores: { find } },
  } as unknown as AccountServices);

  await expect(access.storeWallets("admin", "store")).resolves.toBeUndefined();
  await expect(
    access.storeWallets("store-owner", "store"),
  ).resolves.toBeUndefined();
  await expect(
    access.storeWallets("store-owner", "other-store"),
  ).rejects.toThrow("Store ownership required");
  for (const actor of ["customer", "catalog-manager", "finance-manager"]) {
    await expect(access.storeWallets(actor, "store")).rejects.toThrow(
      "Store ownership required",
    );
  }
  await expect(access.store("admin", "store")).rejects.toThrow(
    "Store ownership required",
  );
});

it("only lets the owner act for a wallet, including rows from the draft delegate format", async () => {
  const row = { subjectId: "owner", delegateIds: ["relative"] };
  const access = new WalletAccess({
    module: { subjectsToBillingModuleWallets: { forWallet: async () => row } },
  } as unknown as AccountServices);
  await expect(access.wallet("owner", "wallet")).resolves.toBe(row);
  await expect(access.wallet("relative", "wallet")).rejects.toThrow(
    "Permission",
  );
  await expect(access.wallet("recipient", "wallet")).rejects.toThrow(
    "Permission",
  );
  expect(
    walletCommandSchema.safeParse({
      operation: "delegate",
      walletId: "22a9303f-188a-4325-b019-ee52858bd1a2",
      subjectId: "ef9efa05-c6a0-4fe8-af97-af5cb317bb27",
      granted: true,
    }).success,
  ).toBe(false);
});

it("protects a subject's operation key across their wallets and permits other subjects to reuse it", async () => {
  const receipts: { walletPosting: { senderWalletId: string } }[] = [];
  const access = new WalletAccess({
    modules: {
      billing: { transaction: { findReceipt: async () => receipts } },
    },
    module: {
      subjectsToBillingModuleWallets: {
        accessible: async () => [
          { billingModuleWalletId: "primary" },
          { billingModuleWalletId: "secondary" },
        ],
      },
    },
  } as unknown as AccountServices);
  const verify = () =>
    access.verifyOperationKey("owner", "primary", "transfer", "retry");
  receipts.push({ walletPosting: { senderWalletId: "unrelated" } });
  await expect(verify()).resolves.toBeUndefined();
  receipts.push({ walletPosting: { senderWalletId: "primary" } });
  await expect(verify()).resolves.toBeUndefined();
  receipts.push({ walletPosting: { senderWalletId: "secondary" } });
  await expect(verify()).rejects.toThrow("another wallet");
});
