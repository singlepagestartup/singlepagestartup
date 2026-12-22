import { count, eq } from "drizzle-orm";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { Table as EcommerceProductTable } from "@sps/ecommerce/models/product/backend/repository/database";

export async function getProductCountFromDb() {
  const [result] = await getDrizzle({})
    .select({
      count: count(),
    })
    .from(EcommerceProductTable);

  return Number(result?.count ?? 0);
}

export async function getProductCountByVariantFromDb(variant: string) {
  const [result] = await getDrizzle({})
    .select({
      count: count(),
    })
    .from(EcommerceProductTable)
    .where(eq(EcommerceProductTable.variant, variant));

  return Number(result?.count ?? 0);
}
