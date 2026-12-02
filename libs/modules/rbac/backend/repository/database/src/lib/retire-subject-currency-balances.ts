import { getPostgresClient } from "@sps/shared-backend-database-config";
import { retireSubjectCurrencyBalances } from "./subject-currency-balance-retirement";

const db = getPostgresClient();
try {
  await retireSubjectCurrencyBalances(db);
} finally {
  await db.end();
}
