import { randomUUID } from "node:crypto";
import { signJwt } from "@sps/backend-utils";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { API_SERVICE_URL, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { cleanAccount, cleanPurchase, cleanWallet } from "./browser-cleanup";

type SubjectService = ReturnType<typeof configureSubjectRecordAccess>;

interface IFixtureAccount {
  id: string;
  identityId: string;
}

function by(column: string, value: string) {
  return {
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  };
}

export async function makeAccount(
  subjects: SubjectService,
  email: string,
  roleId: string,
): Promise<IFixtureAccount> {
  const account = await subjects.create({ data: { name: email } });
  const { identity, subjectsToIdentities, subjectsToRoles } = subjects.module;
  const credentials = await identity.preparePasswordRegistration({
    password: randomUUID(),
  });
  const created = await identity.createVerifiedPasswordIdentity({
    email,
    ...credentials,
  });
  await subjectsToIdentities.create({
    data: { subjectId: account.id, identityId: created.id },
  });
  await subjectsToRoles.create({ data: { subjectId: account.id, roleId } });
  return { id: account.id, identityId: created.id };
}

export async function createDepositFixture() {
  const api = new URL(API_SERVICE_URL);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(api.hostname)) {
    throw new Error("Wallet deposit fixtures require a local API");
  }
  const signingSecret = RBAC_JWT_SECRET;
  if (!signingSecret) {
    throw new Error("Wallet deposit fixtures require RBAC_JWT_SECRET");
  }

  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const { billing, ecommerce } = subjects.modules;
  const suffix = randomUUID();
  const buyerEmail = `deposit-buyer-${suffix}@example.test`;
  const adminEmail = `deposit-admin-${suffix}@example.test`;
  const walletTitle = "Тестовый рублёвый кошелёк";
  const storeTitle = "Демо-банк обложек";
  const {
    buyer,
    admin,
    buyerJwt,
    adminJwt,
    walletId,
    otherWalletId,
    productTitle,
  } = await withConsistencyTransaction(database, async () => {
    const [currency] = await billing.currency.find(by("slug", "rub"));
    const stores = await ecommerce.store.find({});
    const [bank, duplicate] = stores.filter(
      (row) => row.title?.ru === storeTitle,
    );
    const [userRole] = await subjects.module.role.find(by("slug", "user"));
    const [adminRole] = await subjects.module.role.find(by("slug", "admin"));
    if (!currency || !bank || duplicate || !userRole || !adminRole) {
      throw new Error(
        "The demo bank, RUB currency and account roles are required",
      );
    }
    const offers = await ecommerce.storesToProducts.find(
      by("storeId", bank.id),
    );
    let productTitle: string | undefined;
    for (const offer of offers) {
      const product = await ecommerce.product.findById({ id: offer.productId });
      if (product?.kind !== "deposit") continue;
      const quote = await ecommerce.storesToProducts.quote({
        offerId: offer.id,
        quantity: 100,
        currencyId: currency.id,
      });
      if (quote.productKind === "deposit" && quote.amount !== null) {
        productTitle = product.title?.ru;
        break;
      }
    }
    if (!productTitle) {
      throw new Error("The demo bank has no RUB deposit offer");
    }

    const buyer = await makeAccount(subjects, buyerEmail, userRole.id);
    const admin = await makeAccount(subjects, adminEmail, adminRole.id);
    await subjects.socialModuleProfileOwnershipEnsure({
      subjectId: buyer.id,
    });
    const buyerJwt = await signJwt(
      { subjectId: buyer.id, type: "access", lifetimeInSeconds: 1800 },
      signingSecret,
    );
    const adminJwt = await signJwt(
      { subjectId: admin.id, type: "access", lifetimeInSeconds: 1800 },
      signingSecret,
    );
    async function createWallet(title: string) {
      const wallet = await subjects.billingModuleWalletCreate.execute(
        buyer.id,
        {
          title,
          currencyIds: [currency.id],
        },
      );
      if (!wallet || !("id" in wallet) || typeof wallet.id !== "string") {
        throw new Error("The buyer's RUB wallet was not created");
      }
      await subjects.billingModuleWalletIdServicingStart.execute(buyer.id, {
        walletId: wallet.id,
        bankId: bank.id,
      });
      return wallet.id;
    }
    const otherWalletId = await createWallet("Запасной кошелёк");
    const walletId = await createWallet(walletTitle);
    return {
      productTitle,
      buyer,
      admin,
      buyerJwt,
      adminJwt,
      walletId,
      otherWalletId,
    };
  });

  return {
    otherWalletId,
    productTitle,
    buyerEmail,
    buyerJwt,
    adminJwt,
    adminEmail,
    walletId,
    walletTitle,
    storeTitle,
    async cleanup() {
      await withConsistencyTransaction(database, async () => {
        await cleanPurchase(subjects, buyer.id);
        await cleanWallet(walletId);
        await cleanWallet(otherWalletId);
        await cleanAccount(subjects, buyer);
        await cleanAccount(subjects, admin);
      });
    },
  };
}
