import { getPostgresClient } from "@sps/shared-backend-database-config";
import { getTableName } from "drizzle-orm";
import { migrate } from "./config";
import { assertNoConditionalGrants } from "./legacy-conditions";
import { Table } from "./schema";

await assertNoConditionalGrants(getPostgresClient(), getTableName(Table));
await migrate.migrate();
