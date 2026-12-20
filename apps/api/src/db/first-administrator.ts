import { readFileSync } from "node:fs";
import {
  assertApplicationDatabaseRole,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { createAppAssembly } from "@sps/shared-backend-api";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { FirstAdministratorError } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/authentication/first-administrator";

const [mode, ...extra] = process.argv.slice(2);
if (extra.length || (mode !== undefined && mode !== "--swarm")) {
  console.error("Usage: create_rbac_subject.sh [--swarm]");
  process.exit(1);
}

// The local generator writes literal KEY=value lines. Preserve #, $ and = in
// passwords instead of evaluating them through a shell or dotenv expansion.
function credentials() {
  const local =
    mode === "--swarm"
      ? undefined
      : readFileSync(".env", "utf8").split(/\r?\n/);
  const read = (key: string) => {
    if (!local) {
      return readFileSync("/run/secrets/" + key, "utf8");
    }
    const prefix = key + "=";
    const line = local.findLast((entry) => entry.startsWith(prefix));
    return line?.slice(prefix.length) ?? "";
  };
  return {
    email: read("RBAC_SUBJECT_IDENTITY_EMAIL"),
    password: read("RBAC_SUBJECT_IDENTITY_PASSWORD"),
  };
}

async function install() {
  const { email, password } = credentials();
  if (!email.trim()) {
    throw new FirstAdministratorError("Set RBAC_SUBJECT_IDENTITY_EMAIL.");
  }
  if (!password) {
    throw new FirstAdministratorError("Set RBAC_SUBJECT_IDENTITY_PASSWORD.");
  }

  const client = getPostgresClient();
  try {
    await assertApplicationDatabaseRole();
    const subject = configureSubjectRecordAccess(createAppAssembly());
    return await subject.createFirstAdministrator({ email, password });
  } finally {
    await client.end();
  }
}

try {
  const result = await install();
  console.log(result);
} catch (error) {
  // Driver errors can include SQL parameters. Only show installation errors.
  if (error instanceof FirstAdministratorError) {
    console.error(error.message);
  } else {
    console.error(
      "First administrator setup failed. Check the credential files, database connection and application role.",
    );
  }
  process.exit(1);
}
process.exit(0);
