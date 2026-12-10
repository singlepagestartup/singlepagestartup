import { z } from "zod";
import {
  readStageDecision,
  type TStageDecision,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/utils";
import type { IDispatch, IExecution, Service } from "./index";
import type { IWorkPlan, IWorkStep } from "./operations";

interface IStageDecisionResult {
  outcome: TStageDecision | "legacy_advance";
  legacyRefusalMessageId?: string;
}

const legacyStageDecision = z.union([
  z.strictObject({ complete: z.literal(true) }),
  z.strictObject({
    complete: z.literal(false),
    response: z.enum(["reply", "revise"]).optional(),
  }),
  z.strictObject({ refusalMessageId: z.uuid() }),
]);

interface IStageRoute {
  input: IDispatch;
  stageResponse?: IWorkPlan["stageResponse"];
  result?: { id: string; state: IExecution["state"] };
}

export class StageDecisions {
  constructor(private readonly service: Service) {}

  async route(
    input: IDispatch,
    executeStep: (input: IDispatch, step: IWorkStep) => Promise<IExecution>,
    markStale: (id: string) => Promise<unknown>,
    onContinuation?: (input: IDispatch) => void,
  ): Promise<IStageRoute> {
    const customerWork = this.service.modules.rbac.subject.customerWork;
    let stageResponse: IWorkPlan["stageResponse"];
    const messageStageCheck =
      input.purpose === "stage-check"
        ? "check-only"
        : !input.stageEntry &&
          (await customerWork.shouldCheckMessageStage(input));
    if (messageStageCheck) {
      const decision = { ...input, purpose: "stage-check" as const };
      const check = await executeStep(decision, {
        operation: "stage-check",
        input: { capability: "decision", messages: [] },
      });
      // An uncertain provider result must be reconciled before the agent replies.
      if (check.state !== "delivered") {
        return { input, result: { id: check.id, state: check.state } };
      }
      const selected = this.outcome(check);
      const outcome = selected?.outcome;
      const stay = outcome === "stay_reply" || outcome === "stay_result";
      const configurationDigest = check.requestDigest?.match(
        /^stage-check:v1:[a-f0-9]{64}:([a-f0-9]{64})$/,
      )?.[1];
      const changed = await customerWork.completeStageCheck(
        decision,
        check.id,
        {
          stageId: check.stageId,
          publicationId: check.publicationId,
          outcome: outcome ?? "stay",
          ...(configurationDigest && { configurationDigest }),
          ...(selected?.legacyRefusalMessageId && {
            legacyRefusalMessageId: selected.legacyRefusalMessageId,
          }),
        },
      );
      if (changed === "configuration-changed") {
        await markStale(check.id);
        return { input, result: { id: check.id, state: "stale" } };
      }
      if (changed === "stale") {
        return { input, result: { id: check.id, state: "stale" } };
      }
      if (changed) {
        const continuation = await customerWork.stageEntryContinuation(
          input.eventId,
        );
        if (!continuation) {
          return { input, result: { id: check.id, state: check.state } };
        }
        input = continuation;
        onContinuation?.(continuation);
      } else if (messageStageCheck === "check-only" || outcome === "stay") {
        return { input, result: { id: check.id, state: check.state } };
      } else {
        stageResponse = {
          stageId: check.stageId,
          publicationId: check.publicationId,
          verdict: stay ? "stay" : "not-applied",
          action: outcome === "stay_result" ? "result" : "reply",
        };
      }
    }
    return { input, stageResponse };
  }

  async entryResponse(input: IDispatch) {
    const entry =
      await this.service.modules.rbac.subject.customerWork.stageEntryDecision(
        input,
      );
    if (!entry) {
      return;
    }
    const decision = await this.service.findExecution(entry.executionId);
    if (
      !decision ||
      decision.state !== "delivered" ||
      decision.taskId !== input.taskId ||
      decision.storeId !== input.storeId ||
      decision.publicationId !== entry.publicationId ||
      decision.stageId === entry.stageId ||
      (input.stageEntry &&
        (decision.eventId !== input.eventId ||
          decision.executorId !== input.assigneeId ||
          decision.assignmentRevision !== input.assignmentRevision))
    ) {
      throw new Error(
        "Conflict error. The stage entry decision no longer applies",
      );
    }
    const outcome = this.outcome(decision)?.outcome;
    if (outcome === "legacy_advance" || outcome === "advance_entry") {
      return;
    }
    if (outcome !== "advance_reply" && outcome !== "advance_result") {
      throw new Error(
        "Conflict error. The decision did not select stage entry work",
      );
    }
    const response: IWorkPlan["stageResponse"] = {
      stageId: entry.stageId,
      publicationId: entry.publicationId,
      verdict: "advance",
      action: outcome === "advance_result" ? "result" : "reply",
    };
    return response;
  }

  private outcome(execution: IExecution): IStageDecisionResult | undefined {
    const { result } = execution;
    const text = result?.text;
    const providerAnswer = result?.decisionAnswer;
    if (providerAnswer?.type === "refusal") {
      return;
    }
    const outcome = readStageDecision(text);
    if (outcome) {
      if (
        providerAnswer &&
        (providerAnswer.name !== "stage_progress" ||
          providerAnswer.choice !== outcome)
      ) {
        return;
      }
      return { outcome };
    }
    if (!text) {
      return;
    }
    let legacy: z.infer<typeof legacyStageDecision> | undefined;
    try {
      legacy = legacyStageDecision.safeParse(JSON.parse(text)).data;
    } catch {
      return;
    }
    if (!legacy) {
      return;
    }
    let legacyChoice: string;
    let selected: IStageDecisionResult;
    if ("refusalMessageId" in legacy) {
      legacyChoice = "cancel";
      selected = {
        outcome: "cancel",
        legacyRefusalMessageId: legacy.refusalMessageId,
      };
    } else if (legacy.complete) {
      legacyChoice = "advance";
      selected = { outcome: "legacy_advance" };
    } else if (legacy.response === "revise") {
      legacyChoice = "revise";
      selected = { outcome: "stay_result" };
    } else {
      legacyChoice = "stay";
      selected = { outcome: "stay_reply" };
    }
    if (
      providerAnswer &&
      (providerAnswer.name !== "stage_progress" ||
        providerAnswer.choice !== legacyChoice)
    ) {
      return;
    }
    return selected;
  }
}
