import {
  canInvoiceApprovedResult,
  systemEvidence,
  serviceFunnelAssignee,
  type IFunnelDefinition,
  type TFunnelKind,
} from "@sps/crm/models/funnel/sdk/model";

export function validateFunnelMetadata(
  definition: Pick<IFunnelDefinition, "maintenanceSourceId">,
  kind: TFunnelKind,
) {
  if (definition.maintenanceSourceId && kind !== "consultation") {
    throw new Error(
      "Validation error. Index maintenance requires a consultation funnel",
    );
  }
}

export function validateFunnelDefinition(
  definition: IFunnelDefinition,
  kind: TFunnelKind,
) {
  validateFunnelMetadata(definition, kind);
  const stageIds = new Set(definition.stages.map((stage) => stage.id));
  if (stageIds.size !== definition.stages.length) {
    throw new Error("Validation error. Funnel stage IDs must be unique");
  }
  const stages = definition.stages.filter((stage) => !stage.archived);
  const activeStageIds = new Set(stages.map((stage) => stage.id));
  if (!activeStageIds.has(definition.initialStageId)) {
    throw new Error(
      "Validation error. The initial stage must be in the funnel",
    );
  }
  if (kind === "individual-service" && !serviceFunnelAssignee(definition)) {
    throw new Error(
      "Validation error. Select one store AI employee for the entire service funnel",
    );
  }
  for (const [index, stage] of stages.entries()) {
    if (
      stage.ongoingChat &&
      (kind !== "individual-service" ||
        stages.length !== 1 ||
        (stage.output ?? "chat") !== "chat" ||
        stage.behavior ||
        stage.invoiceAfterResult ||
        stage.evidenceInstruction?.trim() ||
        stage.waiting ||
        stage.actions.length)
    ) {
      throw new Error(
        "Validation error. Ongoing chat requires a single service chat stage without transitions, deadlines or invoicing",
      );
    }
    if (
      stage.invoiceAfterResult &&
      stage.output === "chat" &&
      (kind !== "individual-service" ||
        stage.behavior ||
        !canInvoiceApprovedResult(stages[index - 1]))
    ) {
      throw new Error(
        "Validation error. Invoice an approved file immediately after a file stage without an invoice",
      );
    }
    if (stage.operations?.length && definition.maintenanceSourceId) {
      throw new Error(
        "Validation error. Reply operations require a customer workflow",
      );
    }
    if (
      stage.output &&
      stage.output !== "chat" &&
      kind !== "individual-service"
    ) {
      throw new Error(
        "Validation error. File output requires an individual-service funnel",
      );
    }
    const actionIds = new Set<string>();
    for (const action of stage.actions) {
      if (
        action.deliveryStage &&
        (kind !== "physical-order" || !action.evidence.includes("delivery"))
      ) {
        throw new Error(
          "Validation error. A fulfillment milestone requires physical delivery evidence",
        );
      }
      if (actionIds.has(action.id)) {
        throw new Error(
          "Validation error. Action IDs must be unique within a stage",
        );
      }
      actionIds.add(action.id);
      if (Boolean(action.nextStageId) === Boolean(action.outcome)) {
        throw new Error(
          "Validation error. An action must have a destination stage or an outcome",
        );
      }
      if (action.nextStageId && !activeStageIds.has(action.nextStageId)) {
        throw new Error(
          "Validation error. An action refers to an unknown stage",
        );
      }
      if (
        action.evidence.some((kind) => systemEvidence.has(kind)) &&
        !action.actors.includes("system")
      ) {
        throw new Error(
          "Validation error. System evidence requires a system action",
        );
      }
    }

    const waiting = stage.waiting;
    if (waiting) {
      let previousSeconds = 0;
      for (const seconds of waiting.reminderSeconds) {
        if (
          waiting.deadlineSeconds === undefined ||
          seconds <= previousSeconds ||
          seconds >= waiting.deadlineSeconds
        ) {
          throw new Error(
            "Validation error. Reminder times must increase and fall before the deadline",
          );
        }
        previousSeconds = seconds;
      }
      if (
        !(
          kind === "individual-service" && waiting.expectedEvent === "message"
        ) &&
        !stage.actions.some((action) =>
          action.evidence.includes(waiting.expectedEvent),
        )
      ) {
        throw new Error(
          "Validation error. A waiting stage must handle its expected event",
        );
      }
    }
  }
}

export function restoreOccupiedStages(
  definition: IFunnelDefinition,
  occupied: { stageId: string; definition: IFunnelDefinition }[],
): IFunnelDefinition {
  const stages = new Map(definition.stages.map((stage) => [stage.id, stage]));
  for (const entry of occupied) {
    const previous = new Map(
      entry.definition.stages.map((stage) => [stage.id, stage]),
    );
    const missing = [entry.stageId];
    for (const id of missing) {
      const current = stages.get(id);
      if (current && !current.archived) {
        continue;
      }
      const stage = previous.get(id);
      if (!stage || stage.archived) {
        continue;
      }
      stages.set(id, stage);
      for (const action of stage.actions) {
        if (action.nextStageId) {
          missing.push(action.nextStageId);
        }
      }
    }
  }
  return { ...definition, stages: [...stages.values()] };
}
