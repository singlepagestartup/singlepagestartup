import type { IFunnelConfiguration as IFunnel } from "@sps/crm/models/funnel/sdk/model";
import type { IStoreTaskOptions } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async lockFunnelAccess(actorId: string, storeId: string) {
    await this.subject.module.subjectsToEcommerceModuleStores.lockMemberships(
      actorId,
      [storeId],
    );
    await this.subject.storeAccess.assertOwner(actorId, storeId);
  }

  validateFunnelStages(
    definition: IFunnel["definition"],
    current: IFunnel | undefined,
    options: IStoreTaskOptions,
    kind: IFunnel["kind"],
    stageId?: string,
  ) {
    for (const stage of definition.stages) {
      if (stageId && stage.id !== stageId) {
        continue;
      }
      const existing = current?.definition.stages.find(
        ({ id }) => id === stage.id,
      );
      if (
        !stage.archived &&
        !stage.behavior &&
        !stage.defaultAssigneeSubjectId &&
        (!existing || existing.archived || existing.defaultAssigneeSubjectId)
      ) {
        throw new Error(
          "Validation error. Select a store employee for the stage",
        );
      }
      if (
        !stage.archived &&
        stage.defaultAssigneeSubjectId &&
        !options.participants.some(
          (person) =>
            person.id === stage.defaultAssigneeSubjectId &&
            (kind !== "individual-service" || person.kind === "ai"),
        )
      ) {
        throw new Error(
          "Validation error. The assignee must be linked to this store",
        );
      }
      const models =
        options.stageModelsByAssignee?.[stage.defaultAssigneeSubjectId ?? ""];
      if (
        !stage.archived &&
        kind === "individual-service" &&
        stage.provider &&
        !models?.[stage.output === "image" ? "image" : "text"].includes(
          stage.provider.modelId,
        )
      ) {
        throw new Error(
          "Validation error. The work model must be available to the assigned store agent",
        );
      }
      if (
        !stage.archived &&
        stage.decisionModelId &&
        !models?.decision.includes(stage.decisionModelId)
      ) {
        throw new Error(
          "Validation error. The Decision model must be available to the assigned store agent",
        );
      }
    }
  }

  async storeFunnel(storeId: string, funnelId: string) {
    return this.subject.modules.ecommerce.storesToCrmModuleFunnels.get(
      storeId,
      funnelId,
    );
  }
  async assertStage(storeId: string, funnelId: string, stageId: string) {
    const funnel = await this.storeFunnel(storeId, funnelId);
    if (!funnel.definition.stages.some((stage) => stage.id === stageId)) {
      throw new Error(
        "Not Found error. The stage does not belong to this funnel",
      );
    }
  }
}
