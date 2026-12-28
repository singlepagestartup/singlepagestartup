import { Service as AssignmentCandidates } from "../../../startup/crm/workspace/assignment-candidates";
import type { Service as Workspace } from "./index";
import type { ICrmWorkspaceInputs } from "@sps/rbac/models/subject/sdk/model";
export class Service {
  constructor(protected readonly workspace: Workspace) {}
  async execute(actorId: string, assignment: ICrmWorkspaceInputs["assign"]) {
    const crm = this.workspace.subject.modules.crm;

    await this.workspace.access(actorId, assignment.storeId);
    const work = this.workspace.subject.customerWork;
    const { task, resumed } = await crm.task.withTask(
      assignment,
      async (current) => {
        await this.workspace.access(actorId, current.storeId);
        this.workspace.assertWorkspaceTask(current);
        if (current.status === "closed") {
          throw new Error("Conflict error. The task is closed");
        }
        const funnel = await crm.task.getFunnel(assignment);
        const channel = await work.workspaceChannel(current);
        const candidates = await this.workspace.assignmentCandidates(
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
            (await this.workspace.employees.ensureActorProfile(participant.id));
          await new AssignmentCandidates(this.workspace.subject).attach(
            channel.chatId,
            profileId,
            participant.id,
          );
        }
        await work.ensureAssignedAgentInThread(assigned);
        return this.workspace.resumeAfterAssignment(current, assigned, actorId);
      },
    );
    if (resumed) {
      work.wakePendingWork(task.id);
    }
    const [data] = await this.workspace.taskRows([task]);
    return { kind: "assign" as const, data };
  }
}
