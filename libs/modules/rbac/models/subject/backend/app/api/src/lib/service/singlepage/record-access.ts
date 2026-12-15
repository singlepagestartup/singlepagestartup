import { authorization } from "@sps/backend-utils";
import type { IRecordAccess } from "@sps/shared-backend-api";
import { RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import type { Context } from "hono";
import type { SubjectServiceDependencies } from "./index";

export class Service implements IRecordAccess {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "repository" | "isAuthorizedService"
    >,
  ) {}

  async create(route: string, record: Record<string, unknown>) {
    if (typeof record.id !== "string") {
      throw new Error("Missing record identifier");
    }
    if (!this.subject.module.role.module.permission.startsPublic(record)) {
      return;
    }
    await this.subject.repository.issueRecordPermissions([
      `${route}/${record.id}`,
    ]);
  }

  remove(path: string) {
    return this.subject.repository.removeRecordPermissions([path]);
  }

  async visibility(c: Context | undefined) {
    if (c?.get(RBAC_PRIVILEGED_CONTEXT_KEY)) {
      return () => undefined;
    }
    const token = c && authorization(c);
    let subjectId: string | undefined;
    if (token) {
      subjectId = await this.subject.isAuthorizedService.getSubjectId(token);
    }
    return this.subject.repository.recordVisibility(subjectId);
  }
}
