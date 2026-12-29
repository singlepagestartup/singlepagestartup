import { Service as AssignmentCandidates } from "../../../../../../../../startup/crm/task/assignment-candidates";
import type { Service as Subject } from "../../../../../../../index";
import type { IStoreAssignInput } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly subject: Subject) {}
  async execute(actorId: string, assignment: IStoreAssignInput) {
    const crm = this.subject.modules.crm;

    await this.subject.storeAccess.access(actorId, assignment.storeId);
    const work = this.subject.customerWork;
    const { task, resumed } = await crm.task.withTask(
      assignment,
      async (current) => {
        await this.subject.storeAccess.access(actorId, current.storeId);
        this.subject.storeTaskAccess.assertBusinessTask(current);
        if (current.status === "closed") {
          throw new Error("Conflict error. The task is closed");
        }
        const funnel = await crm.task.getFunnel(assignment);
        const channel = await work.workspaceChannel(current);
        const candidates =
          await this.subject.storeTaskAssignment.assignmentCandidates(
            actorId,
            current,
            channel,
            funnel.kind,
          );
        const participant = candidates.find(
          (person) => person.id === assignment.assigneeId,
        );
        if (!participant) {
          throw new Error(
            "Permission error. The assignee must be available for this task",
          );
        }
        if (
          funnel.kind === "individual-service" &&
          assignment.assigneeId === current.assigneeId &&
          assignment.expectedRevision === current.revision
        ) {
          return { task: current, resumed: false };
        }
        const assigneeKind = participant.kind;
        const stage = funnel.definition.stages.find(
          ({ id }) => id === current.stageId,
        );
        const resumeStage =
          current.assigneeKind === "human" &&
          current.assigneeId !== assignment.assigneeId &&
          (funnel.kind === "individual-service"
            ? current.assignedAgentId
            : stage?.defaultAssigneeSubjectId) === assignment.assigneeId;
        const assigned = await crm.task.assign(
          {
            ...assignment,
            actorId,
            assigneeKind,
          },
          "manager",
          resumeStage ? "stage" : undefined,
        );
        if (channel && assigneeKind === "human") {
          const profileId =
            participant.profileId ??
            (await this.subject.storeEmployees.ensureActorProfile(
              participant.id,
            ));
          await new AssignmentCandidates(this.subject).attach(
            channel.chatId,
            profileId,
            participant.id,
          );
        }
        await work.ensureAssignedAgentInThread(assigned);
        return this.subject.storeTaskAssignment.resumeAfterAssignment(
          current,
          assigned,
          actorId,
        );
      },
    );
    if (resumed) {
      work.wakePendingWork(task.id);
    }
    const [data] = await this.subject.storeTaskRows.taskRows([task]);
    return { kind: "assign" as const, data };
  }
}
