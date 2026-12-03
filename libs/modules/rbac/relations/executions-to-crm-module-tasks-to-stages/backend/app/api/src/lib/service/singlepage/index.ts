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
      const links = await this.find({
        params: {
          filters: {
            and: [
              { column: "executionId", method: "eq", value: input.executionId },
              { column: "variant", method: "eq", value: "stage" },
            ],
          },
        },
      });
      const existing = links.find(
        (row) =>
          row.crmModuleTaskStageId === input.crmModuleTaskStageId &&
          (!input.crmModuleTaskStageEventId ||
            row.crmModuleTaskStageEventId === input.crmModuleTaskStageEventId),
      );
      if (existing) {
        return existing;
      }
      if (
        input.crmModuleTaskStageEventId &&
        links.some((row) => row.crmModuleTaskStageEventId)
      ) {
        throw new Error(
          "Conflict error. The execution already has an originating task stage",
        );
      }
      await this.repository.validateTaskStage(
        input.crmModuleTaskStageId,
        input.crmModuleTaskStageEventId,
      );
      return this.create({ data: { ...input, variant: "stage" } });
    });
  }
}
