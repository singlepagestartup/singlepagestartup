import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;

  link(input: {
    executionId: string;
    crmModuleTaskStageId: string;
    crmModuleTaskStageEventId?: string;
  }) {
    return this.repository.withExecutionLock(input.executionId, async () => {
      const [existing] = await this.find({
        params: {
          filters: {
            and: [
              {
                column: "executionId",
                method: "eq",
                value: input.executionId,
              },
              {
                column: "crmModuleTaskStageId",
                method: "eq",
                value: input.crmModuleTaskStageId,
              },
            ],
          },
        },
      });
      if (existing) {
        if (
          existing.crmModuleTaskStageEventId !==
          (input.crmModuleTaskStageEventId ?? null)
        ) {
          throw new Error(
            "Conflict error. A different event already owns this execution stage link",
          );
        }
        return existing;
      }
      await this.repository.validateTaskStage(
        input.crmModuleTaskStageId,
        input.crmModuleTaskStageEventId,
      );
      return this.create({ data: input });
    });
  }
}
