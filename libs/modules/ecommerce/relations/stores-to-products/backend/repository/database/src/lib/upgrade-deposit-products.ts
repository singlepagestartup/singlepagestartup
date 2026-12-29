import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import type { getDrizzle } from "@sps/shared-backend-database-config";
import { inArray, sql } from "drizzle-orm";
import { Table as Offer } from "./schema";

// Released offers stored the deposit flag per SKU. All SKUs of one product
// must agree before the product can determine fulfillment for every order.
export async function upgradeDepositProducts(
  tx: Pick<ReturnType<typeof getDrizzle>, "select" | "update">,
) {
  const deposit = sql<boolean>`${Offer.settings} @> '{"walletDeposit":true}'::jsonb`;
  const candidates = tx
    .select({ id: Offer.productId })
    .from(Offer)
    .where(deposit);
  const rows = await tx
    .select({ productId: Offer.productId, deposit })
    .from(Offer)
    .where(inArray(Offer.productId, candidates))
    .for("update");
  if (!rows.length) return;
  const mixed = rows.find((row) => !row.deposit);
  if (mixed) {
    throw new Error(
      "Product " +
        mixed.productId +
        " has both deposit and ordinary offers. Separate the products before migrating.",
    );
  }
  const ids = [...new Set(rows.map(({ productId }) => productId))];
  const updatedAt = new Date();
  await tx
    .update(Product)
    .set({ kind: "deposit", updatedAt })
    .where(inArray(Product.id, ids));
  await tx
    .update(Offer)
    .set({ settings: sql`${Offer.settings} - 'walletDeposit'`, updatedAt })
    .where(inArray(Offer.productId, ids));
}
