import type { Service as Subject } from "../../../../../../../index";
import type { IStoreTransitionInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, transition: IStoreTransitionInput) {
    const crm = this.subject.modules.crm;

    const { reason, evidence, ...input } = transition;
    await this.subject.storeAccess.access(actorId, input.storeId);
    const work = this.subject.customerWork;
    const { task, resumed } = await crm.task.withTask(
      input,
      async (current) => {
        await this.subject.storeAccess.access(actorId, current.storeId);
        this.subject.storeTaskAccess.assertBusinessTask(current);
        const funnel = await crm.task.getFunnel(input);
        if (
          funnel.kind === "individual-service" &&
          (current.assigneeKind !== "human" ||
            current.assigneeId !== actorId ||
            !(await this.subject.taskChat.serviceChatManager(actorId, current)))
        ) {
          throw new Error(
            "Permission error. Take over the task chat before changing its stage",
          );
        }
        if (current.revision === input.expectedRevision) {
          if (current.expectedEvent && current.expectedEvent !== "message") {
            throw new Error(
              "Forbidden error. This stage requires evidence from the owning domain",
            );
          }
          const stage = funnel.definition.stages.find(
            (candidate) => candidate.id === current.stageId,
          );
          if (stage?.evidenceInstruction && !evidence) {
            throw new Error("Validation error. Stage evidence is required");
          }
        }
        const transitioned = await crm.task.transition({
          ...input,
          actorId,
          actorKind: "manager",
          evidence: {
            kind: "manual",
            reason: [reason, evidence].filter(Boolean).join("\n"),
          },
        });
        if (
          funnel.kind === "individual-service" ||
          transitioned.stageId === current.stageId
        ) {
          return { task: transitioned, resumed: false };
        }
        const nextStage = funnel.definition.stages.find(
          ({ id }) => id === transitioned.stageId,
        );
        let assigned = transitioned;
        if (nextStage) {
          assigned = await work.assignStageEmployee(transitioned, nextStage);
          if (assigned.orderId) {
            const queued = await work.queueStageEntry(assigned);
            return { task: queued ?? assigned, resumed: Boolean(queued) };
          }
        }
        return this.subject.storeTaskAssignment.resumeAfterAssignment(
          transitioned,
          assigned,
          actorId,
        );
      },
    );
    if (resumed) {
      work.wakePendingWork(task.id);
    }
    const [data] = await this.subject.storeTaskRows.taskRows([task]);
    return { kind: "transition" as const, data };
  }
}
