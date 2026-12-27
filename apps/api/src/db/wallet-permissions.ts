import "../../env";
import { createAppAssembly } from "@sps/shared-backend-api";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Service as WalletPermissionsMigration } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/billing/wallet-permissions-migration";

const apply = process.argv[2] === "--apply";
if (process.argv.length > 3 || (!apply && process.argv.length > 2)) {
  throw new Error("Usage: bun src/db/wallet-permissions.ts [--apply]");
}
const migration = new WalletPermissionsMigration(
  createService(createAppAssembly()),
);
console.log(JSON.stringify(await migration.execute(apply)));
process.exit(0);
