import "reflect-metadata";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { signJwt } from "@sps/backend-utils";
import {
  defaultAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { createServices } from "@sps/rbac/backend/app/api/src/lib/services";

const root = path.resolve("../../.nx/issue-448-local");
const output = path.join(root, "precision-user.json");
const services = createServices(defaultAppAssembly);
const subject = services.subject;
const { ecommerce, billing } = subject.modules;
type Actor = { id: string; token: string };
const filter = (column: string, value: string) => ({
  params: { filters: { and: [{ column, method: "eq" as const, value }] } },
});
async function seed() {
  const base: { operator: Actor; usdId: string; rubId: string } = JSON.parse(
    await fs.readFile(path.join(root, "browser-user.json"), "utf8"),
  );
  const [user] = await services.role.find(filter("slug", "user"));
  assert(user);
  async function actor(label: string): Promise<Actor> {
    const row = await subject.create({ data: { variant: "default" } });
    const identity = await services.identity.create({
      data: {
        provider: "email",
        email: label + "-" + row.id + "@example.invalid",
      },
    });
    await subject.module.subjectsToIdentities.create({
      data: { subjectId: row.id, identityId: identity.id },
    });
    await subject.module.subjectsToRoles.create({
      data: { roleId: user.id, subjectId: row.id },
    });
    return {
      id: row.id,
      token: await signJwt(
        { subjectId: row.id, type: "access", lifetimeInSeconds: 86400 },
        process.env.RBAC_JWT_SECRET!,
      ),
    };
  }
  const customer = await actor("precision-buyer");
  const payee = await actor("precision-recipient");
  const store = await ecommerce.store.create({
    data: {
      slug: "precision-bank-448",
      title: { ru: "Банк точных переводов", en: "Precision bank" },
    },
  });
  await subject.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: base.operator.id,
      ecommerceModuleStoreId: store.id,
      variant: "owner",
    },
  });
  const precision = await billing.currency.create({
    data: {
      slug: "t18",
      symbol: "T18",
      title: "Precision currency",
      minorUnitDigits: 18,
    },
  });
  const instrument = await ecommerce.product.create({
    data: { kind: "service", type: "one_off", slug: "precision-transfer-448" },
  });
  for (const [code, currencyId] of [
    ["t18", precision.id],
    ["usd", base.usdId],
  ]) {
    const row = await ecommerce.storesToProducts.create({
      data: {
        storeId: store.id,
        productId: instrument.id,
        sku: "precision-" + code,
        settings: { standalone: true },
      },
    });
    await subject.walletAccounts.execute(
      base.operator.id,
      base.operator.token,
      {
        operation: "publish",
        storeId: store.id,
        offerId: row.id,
        currencyId,
        fees: [],
        quoteSeconds: 1800,
      },
    );
  }
  async function wallet(
    owner: Actor,
    title: string,
    mode: "single" | "multi",
    currencyIds: string[],
  ) {
    const row = (await subject.walletAccounts.execute(owner.id, owner.token, {
      operation: "create",
      title,
      mode,
      currencyIds,
    })) as { id: string };
    await subject.walletAccounts.execute(owner.id, owner.token, {
      operation: "assign",
      storeId: store.id,
      walletId: row.id,
      role: "servicing",
    });
    return row.id;
  }
  const title = "Точный счёт";
  const sender = await wallet(customer, title, "multi", [
    precision.id,
    base.usdId,
  ]);
  const tinyRecipient = await wallet(payee, "Получатель T18", "single", [
    precision.id,
  ]);
  const rubRecipient = await wallet(payee, "Получатель RUB", "single", [
    base.rubId,
  ]);
  await billing.walletsToCurrencies.applyDelta(
    sender,
    precision.id,
    "0.000000000000000002",
  );
  await billing.walletsToCurrencies.applyDelta(sender, base.usdId, "5");
  return {
    ...customer,
    title,
    sender,
    tinyRecipient,
    rubRecipient,
    precisionId: precision.id,
    usdId: base.usdId,
    rubId: base.rubId,
  };
}
try {
  if (!(await Bun.file(output).exists())) {
    const f = await withConsistencyTransaction(getDrizzle({}), seed);
    await fs.writeFile(output, JSON.stringify(f), { mode: 0o600 });
    console.log("Created isolated T18/USD and RUB-only wallet fixtures");
  }
} finally {
  await getPostgresClient().end();
}
process.exit(0);
