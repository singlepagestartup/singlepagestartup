import "../../env";
import { clearHttpResponseCache } from "@sps/shared-backend-api";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";

const args = process.argv.slice(2);
const command = args[0];
const scoped = command === "chat" || command === "personal-file";

const apply = scoped ? args[1] === "--apply" : command === "--apply";
const ids = scoped ? args.slice(apply ? 2 : 1) : [];
if (scoped && (!ids.length || ids.some((id) => !UUID_VALUE_REGEX.test(id)))) {
  throw new Error(
    "Usage: bun src/db/record-permissions.ts chat|personal-file [--apply] ID [ID ...]",
  );
}
if (!scoped && (args.length > 1 || (args.length && !apply))) {
  throw new Error("Usage: bun src/db/record-permissions.ts [--apply]");
}
const { apiModules } = await import("../../app");

if (scoped) {
  const convert =
    command === "chat"
      ? (id: string) => apiModules.rbac.convertChatPermissions(id, apply)
      : (id: string) =>
          apiModules.rbac.convertPersonalFilePermissions(id, apply);
  const results: Awaited<ReturnType<typeof convert>>[] = [];
  try {
    for (const id of new Set(ids.map((value) => value.toLowerCase()))) {
      results.push(await convert(id));
    }
  } finally {
    if (apply && results.some(({ status }) => status === "converted")) {
      await clearHttpResponseCache();
    }
  }
  console.log(JSON.stringify({ apply, results }));
} else {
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
  if (apply && (result.masks || result.retired || result.addedLists)) {
    await clearHttpResponseCache();
  }
  console.log(JSON.stringify(result));
}
process.exit(0);
