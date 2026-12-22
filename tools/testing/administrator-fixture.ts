import { randomUUID } from "node:crypto";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { cleanAccount } from "./browser-cleanup";

// A real logout revokes other sessions. Never use the operator's account.
export async function createAdministrator() {
  if (!["127.0.0.1", "localhost"].includes(process.env.DATABASE_HOST ?? "")) {
    throw new Error(
      "Administrator fixtures require the local development database",
    );
  }
  const email = `bdd-admin-${randomUUID()}@example.test`;
  const password = randomUUID() + "Aa3!";
  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const { identity, role, subjectsToIdentities, subjectsToRoles } =
    subjects.module;
  const account = await withConsistencyTransaction(database, async () => {
    const [adminRole] = await role.find({
      params: {
        filters: { and: [{ column: "slug", method: "eq", value: "admin" }] },
      },
    });
    if (!adminRole) throw new Error("The demo administrator role is required");
    const subject = await subjects.create({
      data: { name: email },
    });
    const credentials = await identity.preparePasswordRegistration({
      password,
    });
    const signIn = await identity.createVerifiedPasswordIdentity({
      email,
      ...credentials,
    });
    await subjectsToIdentities.create({
      data: { subjectId: subject.id, identityId: signIn.id },
    });
    const assignment = await subjectsToRoles.create({
      data: { subjectId: subject.id, roleId: adminRole.id },
    });
    return {
      id: subject.id,
      identityId: signIn.id,
      roleId: adminRole.id,
      assignmentId: assignment.id,
    };
  });
  return {
    id: account.id,
    roleId: account.roleId,
    assignmentId: account.assignmentId,
    credentials: { email, password },
    async cleanup() {
      await withConsistencyTransaction(database, () =>
        cleanAccount(subjects, account),
      );
      if (
        (await subjects.findById({ id: account.id })) ||
        (await identity.findById({ id: account.identityId }))
      ) {
        throw new Error("Test administrator or identity remains");
      }
    },
  };
}
