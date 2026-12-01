import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

import { Repository } from "../../repository";
@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;
  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
  byKey(storeId: string, key: string) {
    return this.repository.byKey(storeId, key);
  }
  history(storeId: string, before?: string, taskId?: string) {
    return this.repository.history(storeId, before, taskId);
  }
  byTransactionIds(storeId: string, transactionIds: string[]) {
    return this.repository.byTransactionIds(storeId, transactionIds);
  }
  forTasks(
    storeId: string,
    taskIds: string[],
    filters?: { senderId?: string; settledOnly?: boolean },
  ) {
    return this.repository.forTasks(storeId, taskIds, filters);
  }
  budgetCommitted(
    storeId: string,
    taskId: string,
    currencyId: string,
    eventId?: string,
    stageId?: string,
  ) {
    return this.repository.budgetCommitted(
      storeId,
      taskId,
      currencyId,
      eventId,
      stageId,
    );
  }
  pendingReconciliations(limit: number, storeId?: string) {
    return this.repository.pendingReconciliations(limit, storeId);
  }
}
