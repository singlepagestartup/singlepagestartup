import {
  type IFunnelStage,
  type IFunnelDefinition,
  type TActorKind,
} from "@sps/crm/models/funnel/sdk/model";
import type {
  ITaskWorkflow as ITask,
  TTaskEvidence,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";

import type { TTaskStageState } from "@sps/crm/relations/tasks-to-stages/sdk/model/src/lib/workflow";

export function nextServiceStage(
  definition: IFunnelDefinition,
  stageId: string,
  states: Readonly<Record<string, TTaskStageState>>,
) {
  const current = definition.stages.findIndex(({ id }) => id === stageId);
  if (current < 0) {
    throw new Error(
      "Conflict error. The current stage is missing from the funnel",
    );
  }
  return definition.stages.find(
    ({ id, archived }, index) =>
      index > current &&
      !archived &&
      (states[id] === "pending" || states[id] === "required"),
  );
}

export function trainEmployeeStage(id: string): IFunnelStage {
  return {
    id,
    name: "Employee training",
    output: "chat",
    instruction:
      "This is a private conversation with store staff. Answer their questions about the employee's work and discuss proposed instructions. Only the explicit save command can change stored knowledge. Never claim to have saved a note or taken an action.",
    actions: [],
  };
}

export function assertOpen(task: ITask) {
  if (task.status === "closed") {
    throw new Error("Conflict error. The task is closed");
  }
}

export function assertAssignment(
  task: ITask,
  actorId: string,
  assignmentRevision: number | undefined,
  now: Date,
) {
  if (
    task.assigneeId !== actorId ||
    task.assignmentRevision !== assignmentRevision
  ) {
    throw new Error("Conflict error. The task assignment has changed");
  }
  if (task.assignmentExpiresAt && task.assignmentExpiresAt <= now) {
    throw new Error("Conflict error. The task assignment has expired");
  }
}

export function assertEvidence(
  task: ITask,
  actorId: string,
  actorKind: TActorKind,
  assignmentRevision: number | undefined,
  evidence: TTaskEvidence,
  now: Date,
) {
  if (actorKind === "human" || actorKind === "ai") {
    assertAssignment(task, actorId, assignmentRevision, now);
    if (task.assigneeKind !== actorKind) {
      throw new Error(
        "Forbidden error. Actor kind differs from the assignment",
      );
    }
  }

  if (
    evidence.kind === "manual" &&
    actorKind !== "manager" &&
    actorKind !== "human"
  ) {
    throw new Error("Forbidden error. Manual evidence requires a human actor");
  }

  if (evidence.kind === "external-event" && actorKind !== "system") {
    throw new Error(
      "Forbidden error. External evidence requires a system actor",
    );
  }

  if (
    "orderId" in evidence &&
    (actorKind !== "system" ||
      (evidence.kind !== "order-created" &&
        !task.orderIds.includes(evidence.orderId)))
  ) {
    throw new Error(
      "Forbidden error. Commerce evidence must come from the system for this task's order",
    );
  }
}

export {
  clearWaiting,
  closeTask,
  enterStage,
  getStage,
  nextTimer,
  operationDigest,
} from "@sps/crm/models/task/backend/app/api/src/lib/service/singlepage/utils";
