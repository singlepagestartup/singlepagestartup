import { createHash } from "node:crypto";
import {
  type IFunnelDefinition,
  type IFunnelStage,
  type TTaskOutcome,
} from "@sps/crm/models/funnel/sdk/model";

export function operationDigest(kind: string, data: object) {
  return createHash("sha256")
    .update(JSON.stringify({ kind, data }))
    .digest("hex");
}

export function getStage(definition: IFunnelDefinition, stageId: string) {
  const stage = definition.stages.find((entry) => entry.id === stageId);
  if (!stage || stage.archived) {
    throw new Error("Validation error. Stage does not exist in the funnel");
  }
  return stage;
}

export function clearWaiting() {
  return {
    expectedEvent: null,
    waitingRevision: null,
    waitingSince: null,
    deadlineAt: null,
    nextActionAt: null,
    timer: null,
  };
}

export function closeTask(outcome: TTaskOutcome) {
  return {
    ...clearWaiting(),
    status: "closed" as const,
    outcome,
  };
}

export function nextTimer(
  taskId: string,
  stage: IFunnelStage,
  waitingSince: Date,
  waitingRevision: number,
  assignmentRevision: number,
  remindersSent: number,
  now: Date,
  justReminded = false,
) {
  const waiting = stage.waiting;
  if (!waiting) {
    throw new Error("Internal error. The waiting stage has no timer policy");
  }

  const deadline = waiting.deadlineSeconds;
  if (deadline === undefined) {
    return { deadlineAt: null, nextActionAt: null, timer: null };
  }
  const previousOffset = waiting.reminderSeconds[remindersSent - 1] ?? 0;
  const start = justReminded
    ? Math.max(waitingSince.getTime(), now.getTime() - previousOffset * 1000)
    : waitingSince.getTime();
  const deadlineAt = new Date(start + deadline * 1000);
  const reminderAfter = waiting.reminderSeconds[remindersSent];
  if (reminderAfter !== undefined) {
    const number = remindersSent + 1;
    const key = `${taskId}:${stage.id}:${waitingRevision}:${assignmentRevision}:reminder:${number}`;
    return {
      deadlineAt,
      nextActionAt: new Date(start + reminderAfter * 1000),
      timer: { key, number, kind: "reminder" as const },
    };
  }

  return {
    deadlineAt,
    nextActionAt: deadlineAt,
    timer: {
      key: `${taskId}:${stage.id}:${waitingRevision}:${assignmentRevision}:deadline`,
      number: 0,
      kind: "deadline" as const,
    },
  };
}

export function enterStage(
  taskId: string,
  stage: IFunnelStage,
  revision: number,
  assignmentRevision: number,
  now: Date,
  wait = true,
) {
  if (!wait || !stage.waiting) {
    return {
      ...clearWaiting(),
      stageId: stage.id,
      status: "active" as const,
      outcome: null,
    };
  }

  return {
    ...nextTimer(taskId, stage, now, revision, assignmentRevision, 0, now),
    stageId: stage.id,
    status: "waiting" as const,
    expectedEvent: stage.waiting.expectedEvent,
    waitingRevision: revision,
    waitingSince: now,
    outcome: null,
  };
}
