import "../../env";
import { clearHttpResponseCache } from "@sps/shared-backend-api";
import { apiModules } from "../../app";

const apply = process.argv[2] === "--apply";
if (process.argv.length > 3 || (!apply && process.argv.length > 2)) {
  throw new Error("Usage: bun src/db/record-permissions.ts [--apply]");
}

const collections = Object.values(apiModules).flatMap((module) =>
  module.apps.apps.map(({ app }) => ({
    service: app.controller?.service,
    legacyPublicLists:
      "legacyPublicLists" in module && module.legacyPublicLists,
  })),
);
const result = await apiModules.rbac.migrateRecordPermissions(
  collections,
  apply,
);
if (
  apply &&
  (result.masks ||
    result.retired ||
    result.fileContentGrants ||
    result.addedLists ||
    result.widgetOwners.assigned > 0)
) {
  await clearHttpResponseCache();
}
console.log(JSON.stringify(result));
process.exit(0);
