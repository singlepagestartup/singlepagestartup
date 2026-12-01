import { MigrateConfig } from "@sps/shared-backend-database-config";
import path from "node:path";
import * as pair from "./pair";
import * as schedule from "./schedule";
import * as observation from "./observation";

// Preserve the journals and migration hashes from before the storage was consolidated.
const tables = { pair, schedule, observation };
const name = process.env.BILLING_RATE_TABLE ?? "pair";
if (!(name === "pair" || name === "schedule" || name === "observation")) {
  throw new Error(`Unknown Billing rate table: ${name}`);
}
const schema = tables[name];
const folder = path.join(__dirname, "migrations", name);
export const migrate = new MigrateConfig({
  schemaPaths: [path.join(__dirname, name + ".ts")],
  migrationsFolder: folder,
  migrationsTable: `${schema.moduleName}_${schema.table}`,
  schema,
});
migrate.out = path.relative(process.cwd(), folder);
export const config = migrate.config();
export default config;
