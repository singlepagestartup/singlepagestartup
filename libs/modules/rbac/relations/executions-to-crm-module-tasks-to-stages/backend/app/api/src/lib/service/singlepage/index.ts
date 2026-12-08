import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/backend/repository/database";

import type {
  ITaskEventReferenceInput,
  ITaskEventReferenceValues,
} from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";
import { customerWorkCartSelectionSchema } from "@sps/rbac/models/subject/sdk/model";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;

  pendingStageEntries(input: Parameters<Repository["pendingStageEntries"]>[0]) {
    return this.repository.pendingStageEntries(input);
  }

  prepare(input: ITaskEventReferenceInput) {
    const { cartSelection, evidence } = input.detail;
    const proposalId = cartSelection?.proposalId;
    const resultId =
      input.evidenceReference === "execution" &&
      evidence?.kind === "model-result"
        ? evidence.resultId
        : undefined;
    const causeExecutionId =
      input.causeType === "task-event" && input.causeId
        ? (input.causeExecutionId ??
          (input.kind === "customer-cart-approved" ? proposalId : undefined))
        : undefined;
    if (!proposalId && !resultId && !causeExecutionId) {
      return { data: input };
    }
    const detail = { ...input.detail };
    if (cartSelection) {
      const { quoteVersion, amount } = cartSelection;
      detail.cartSelection = { quoteVersion, amount };
    }
    if (resultId) detail.evidence = { kind: "model-result" };
    return {
      data: { ...input, ...(causeExecutionId && { causeId: null }), detail },
      attach: async (id: string) => {
        if (proposalId && cartSelection) {
          const [proposal] = await this.repository.proposalSelections([
            proposalId,
          ]);
          const selection = customerWorkCartSelectionSchema.safeParse(
            proposal?.result?.cartSelection,
          );
          if (
            !selection.success ||
            selection.data.offerId !== cartSelection.offerId ||
            selection.data.currencyId !== cartSelection.currencyId ||
            selection.data.quantity !== cartSelection.quantity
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
        }
        if (resultId) {
          await this.create({
            data: {
              executionId: resultId,
              crmModuleTaskStageId: id,
              variant: "model-result",
            },
          });
        }
        if (
          causeExecutionId &&
          causeExecutionId !== resultId &&
          causeExecutionId !== proposalId
        ) {
          await this.create({
            data: {
              executionId: causeExecutionId,
              crmModuleTaskStageId: id,
              variant: "transition",
            },
          });
        }
        if (causeExecutionId) {
          const causes = await this.repository.eventCauses([id]);
          if (!causes.some(({ causeId }) => causeId === input.causeId)) {
            throw new Error(
              "Conflict error. The source event must belong to this execution and task",
            );
          }
        }
      },
    };
  }

  async read(eventIds: string[]) {
    const result = new Map<string, ITaskEventReferenceValues>();
    if (!eventIds.length) return result;
    const [links, causes] = await Promise.all([
      this.find({
        params: {
          filters: {
            and: [
              {
                column: "variant",
                method: "inArray",
                value: ["cart-proposal", "model-result"],
              },
              {
                column: "crmModuleTaskStageId",
                method: "inArray",
                value: eventIds,
              },
            ],
          },
        },
      }),
      this.repository.eventCauses(eventIds),
    ]);
    const proposals = await this.repository.proposalSelections(
      links
        .filter(({ variant }) => variant === "cart-proposal")
        .map(({ executionId }) => executionId),
    );
    const selections = new Map(
      proposals.map(({ executionId, result }) => [
        executionId,
        result?.cartSelection,
      ]),
    );
    for (const { crmModuleTaskStageId: id, variant, executionId } of links) {
      const row = result.get(id) ?? { detail: {} };
      if (variant === "cart-proposal") {
        const selection = customerWorkCartSelectionSchema.safeParse(
          selections.get(executionId),
        );
        if (selection.success) {
          row.detail = {
            ...row.detail,
            cartSelection: { proposalId: executionId, ...selection.data },
          };
        }
      } else
        row.detail = {
          ...row.detail,
          evidence: { kind: "model-result", resultId: executionId },
        };
      result.set(id, row);
    }
    for (const { id, causeId } of causes) {
      result.set(id, { ...result.get(id), causeId });
    }
    return result;
  }

  link(input: {
    executionId: string;
    crmModuleTaskStageId: string;
    crmModuleTaskStageEventId?: string;
    appliedRevision?: number;
  }) {
    return this.repository.withExecutionLock(input.executionId, async () => {
      const { executionId, crmModuleTaskStageId, crmModuleTaskStageEventId } =
        input;
      if (crmModuleTaskStageEventId && input.appliedRevision !== undefined) {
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
          row.variant !== "event" &&
          row.crmModuleTaskStageId === crmModuleTaskStageId,
      );
      if (!crmModuleTaskStageEventId && stage) {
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
      if (crmModuleTaskStageEventId) {
        if (
          (origin && origin.crmModuleTaskStageId !== crmModuleTaskStageId) ||
          (event && event.crmModuleTaskStageId !== crmModuleTaskStageEventId)
        ) {
          throw new Error(
            "Conflict error. The execution already has an originating task stage",
          );
        }
        if (origin && event) return origin;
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
      if (origin && crmModuleTaskStageEventId) return origin;
      return this.create({
        data: {
          executionId,
          crmModuleTaskStageId,
          variant: crmModuleTaskStageEventId ? "origin-stage" : "stage",
          appliedRevision: input.appliedRevision,
        },
      });
    });
  }
}
