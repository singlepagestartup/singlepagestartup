import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import { customerWorkCartSelectionSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  hasReadCompletedWork(
    ...args: Parameters<Repository["hasReadCompletedWork"]>
  ) {
    return this.repository.hasReadCompletedWork(...args);
  }

  acceptedWork(...args: Parameters<Repository["acceptedWork"]>) {
    return this.repository.acceptedWork(...args);
  }

  declare repository: Repository;

  hasTerminalMessageWork(eventId: string) {
    return this.repository.hasTerminalMessageWork(eventId);
  }

  pendingStageEntries(input: Parameters<Repository["pendingStageEntries"]>[0]) {
    return this.repository.pendingStageEntries(input);
  }

  prepare(input: ITaskEventReferenceInput) {
    const selection = input.detail.cartSelection;
    const proposalId = selection?.proposalId;
    if (!selection || !proposalId) {
      return { data: input };
    }
    const { quoteVersion, amount } = selection;
    return {
      data: {
        ...input,
        detail: { ...input.detail, cartSelection: { quoteVersion, amount } },
      },
      attach: async (id: string) => {
        const [proposal] = await this.repository.proposalSelections(
          [proposalId],
          id,
        );
        const proposed = customerWorkCartSelectionSchema.safeParse(
          proposal?.result?.cartSelection,
        );
        if (
          !proposed.success ||
          proposed.data.offerId !== selection.offerId ||
          proposed.data.currencyId !== selection.currencyId ||
          proposed.data.quantity !== selection.quantity
        ) {
          throw new Error(
            "Conflict error. The cart selection does not match the delivered proposal",
          );
        }
        await this.create({
          data: {
            executionId: proposalId,
            crmModuleTaskStageId: id,
            variant: "cart-proposal",
          },
        });
      },
    };
  }

  async read(eventIds: string[]) {
    const result = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) {
      return result;
    }
    const links = await this.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "eq", value: "cart-proposal" },
            {
              column: "crmModuleTaskStageId",
              method: "inArray",
              value: eventIds,
            },
          ],
        },
      },
    });
    const proposals = await this.repository.proposalSelections(
      links.map(({ executionId }) => executionId),
    );
    const selections = new Map(
      proposals.map(({ executionId, result }) => [
        executionId,
        result?.cartSelection,
      ]),
    );
    for (const { crmModuleTaskStageId, executionId } of links) {
      const selection = customerWorkCartSelectionSchema.safeParse(
        selections.get(executionId),
      );
      if (selection.success) {
        result.set(crmModuleTaskStageId, {
          detail: {
            cartSelection: { proposalId: executionId, ...selection.data },
          },
        });
      }
    }
    return result;
  }

  link(input: {
    executionId: string;
    crmModuleTaskStageId: string;
    crmModuleTaskStageEventId?: string;
    originStage?: boolean;
    appliedRevision?: number;
  }) {
    return this.repository.withExecutionLock(input.executionId, async () => {
      const { executionId, crmModuleTaskStageId, crmModuleTaskStageEventId } =
        input;
      const isOrigin = input.originStage || Boolean(crmModuleTaskStageEventId);
      if (isOrigin && input.appliedRevision !== undefined) {
        throw new Error(
          "Validation error. Only a destination stage can record the applied revision",
        );
      }
      const links = await this.find({
        params: {
          filters: {
            and: [
              { column: "executionId", method: "eq", value: executionId },
              {
                column: "variant",
                method: "inArray",
                value: ["stage", "origin-stage", "event"],
              },
            ],
          },
        },
      });
      const stage = links.find(
        (row) =>
          row.variant === (isOrigin ? "origin-stage" : "stage") &&
          row.crmModuleTaskStageId === crmModuleTaskStageId,
      );
      if (!isOrigin && stage) {
        if (
          input.appliedRevision !== undefined &&
          stage.appliedRevision !== input.appliedRevision
        ) {
          throw new Error(
            "Conflict error. The execution was applied at another stage revision",
          );
        }
        return stage;
      }
      const origin = links.find((row) => row.variant === "origin-stage");
      const event = links.find((row) => row.variant === "event");
      if (isOrigin) {
        if (
          (origin && origin.crmModuleTaskStageId !== crmModuleTaskStageId) ||
          (event && event.crmModuleTaskStageId !== crmModuleTaskStageEventId)
        ) {
          throw new Error(
            "Conflict error. The execution already has an originating task stage",
          );
        }
        if (origin && (!crmModuleTaskStageEventId || event)) return origin;
      }
      await this.repository.validateTaskStage(
        crmModuleTaskStageId,
        crmModuleTaskStageEventId,
        input.appliedRevision,
      );
      if (crmModuleTaskStageEventId && !event) {
        await this.create({
          data: {
            executionId,
            crmModuleTaskStageId: crmModuleTaskStageEventId,
            variant: "event",
          },
        });
      }
      if (origin && isOrigin) return origin;
      return this.create({
        data: {
          executionId,
          crmModuleTaskStageId,
          variant: isOrigin ? "origin-stage" : "stage",
          appliedRevision: input.appliedRevision,
        },
      });
    });
  }
}
