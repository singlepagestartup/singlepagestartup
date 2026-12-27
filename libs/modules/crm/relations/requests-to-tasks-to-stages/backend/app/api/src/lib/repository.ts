import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { and, asc, inArray } from "drizzle-orm";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/requests-to-tasks-to-stages/backend/repository/database";
import { Table as FormRequest } from "@sps/crm/relations/forms-to-requests/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async submissionForms(requestIds: string[]) {
    const forms = new Map<string, string>();
    if (!requestIds.length) {
      return forms;
    }
    await trackRepositoryRead(FormRequest, this.db);
    const submissions = await this.db
      .select({ requestId: FormRequest.requestId, formId: FormRequest.formId })
      .from(FormRequest)
      .where(
        and(
          activeRecord(FormRequest),
          inArray(FormRequest.requestId, requestIds),
        ),
      )
      .orderBy(asc(FormRequest.createdAt), asc(FormRequest.id));
    for (const { requestId, formId } of submissions) {
      if (!forms.has(requestId)) {
        forms.set(requestId, formId);
      }
    }
    return forms;
  }
}
