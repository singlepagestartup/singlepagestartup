import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/relations/tasks-to-stages-to-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  prepare(input: ITaskEventReferenceInput) {
    const { workRequestEventId, previousStageId, ...detail } = input.detail;
    const cause = input.causeType === "task-event" ? input.causeId : null;
    if (!workRequestEventId && !cause && !previousStageId)
      return { data: input };
    return {
      data: { ...input, ...(cause && { causeId: null }), detail },
      attach: async (id: string) => {
        const links = [
          ...(cause ? [{ targetTaskToStageId: cause, variant: "cause" }] : []),
          ...(workRequestEventId
            ? [
                {
                  targetTaskToStageId: workRequestEventId,
                  variant: "work-request",
                },
              ]
            : []),
        ];
        const owner = this.repository as Repository;
        if (previousStageId) {
          const state = await owner.previousStage(
            input.taskId,
            previousStageId,
          );
          if (!state)
            throw new Error(
              "Conflict error. The previous stage must belong to this task",
            );
          links.push({
            targetTaskToStageId: state.id,
            variant: "previous-stage",
          });
        }
        await owner.validateTargets(
          input.taskId,
          links.map((link) => link.targetTaskToStageId),
        );
        for (const link of links)
          await this.create({ data: { sourceTaskToStageId: id, ...link } });
      },
    };
  }

  async read(eventIds: string[]) {
    const result = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return result;
    const links = await (this.repository as Repository).targetStages(eventIds);
    for (const {
      variant,
      sourceTaskToStageId: id,
      targetTaskToStageId: target,
      key,
    } of links) {
      const row = result.get(id) ?? {};
      if (variant === "cause") row.causeId = target;
      if (variant === "work-request")
        row.detail = { ...row.detail, workRequestEventId: target };
      if (variant === "previous-stage")
        row.detail = { ...row.detail, previousStageId: key };
      result.set(id, row);
    }
    return result;
  }
}
