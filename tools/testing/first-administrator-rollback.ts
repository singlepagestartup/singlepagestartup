import { expect, spyOn } from "bun:test";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { Table as SubjectIdentity } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as SubjectRole } from "@sps/rbac/relations/subjects-to-roles/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as RolePermission } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import type { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";

// Exercise the real transaction. Only the operation that fails is replaced.
export async function checkInstallationRollback(
  subjects: ReturnType<typeof configureSubjectRecordAccess>,
  credentials: { email: string; password: string },
) {
  const db = getDrizzle({});
  const counts = () =>
    Promise.all([
      db.$count(Subject),
      db.$count(Identity),
      db.$count(SubjectIdentity),
      db.$count(Profile),
      db.$count(SubjectProfile),
      db.$count(SubjectRole),
      db.$count(Role),
      db.$count(Permission),
      db.$count(RolePermission),
      db.$count(Action),
    ]);
  const before = await counts();
  const { identity, subjectsToIdentities, subjectsToRoles } = subjects.module;
  for (const injectFailure of [
    () => spyOn(identity, "createVerifiedPasswordIdentity"),
    () => spyOn(subjectsToRoles, "create"),
    () => spyOn(subjects, "socialModuleProfileOwnershipEnsure"),
    () => spyOn(subjectsToIdentities, "create"),
  ]) {
    const fault = injectFailure();
    try {
      fault.mockRejectedValueOnce(new Error("Installation interrupted"));
      await expect(
        subjects.createFirstAdministrator(credentials),
      ).rejects.toThrow("Installation interrupted");
    } finally {
      fault.mockRestore();
    }
    expect(await counts()).toEqual(before);
  }
}
