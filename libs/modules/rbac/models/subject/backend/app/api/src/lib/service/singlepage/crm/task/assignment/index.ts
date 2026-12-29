import type { IFunnelConfiguration as IFunnel } from "@sps/crm/models/funnel/sdk/model";
import { type ITaskWorkflow as ITask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { IStoreParticipant } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../index";
import { criteria } from "../../../ecommerce/customer-work/utils";
import { Service as AssignmentCandidates } from "../../../../startup/crm/task/assignment-candidates";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async assignmentCandidates(
    actorId: string,
    task: ITask,
    channel: Awaited<ReturnType<Subject["customerWork"]["workspaceChannel"]>>,
    kind: IFunnel["kind"],
  ) {
    if (kind === "individual-service") {
      if (
        !(await this.subject.taskChat.serviceChatManager(actorId, task)) ||
        (task.assigneeKind === "human" && task.assigneeId !== actorId)
      )
        return [];
      const [manager, agent] = await Promise.all([
        this.subject.storeEmployees.human(actorId),
        task.assignedAgentId
          ? this.subject.storeEmployees.employee(
              task.storeId,
              task.assignedAgentId,
            )
          : undefined,
      ]);
      if (!manager || !task.assignedAgentId) return [];
      return [
        {
          id: actorId,
          kind: "human" as const,
          name: manager.name,
          profileId: manager.profile?.id,
        },
        ...(agent ? [{ ...agent, kind: "ai" as const }] : []),
      ];
    }
    let candidates: IStoreParticipant[];
    if (channel) {
      candidates = await new AssignmentCandidates(this.subject).read(
        task,
        channel,
      );
    } else {
      if (task.status === "closed") {
        return [];
      }
      const links =
        await this.subject.modules.social.threadsToCrmModuleTasks.find(
          criteria({ crmModuleTaskId: task.id }),
        );
      if (links.length) {
        return [];
      }
      candidates = (
        await this.subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute(
          actorId,
          task.storeId,
        )
      ).participants;
    }
    if (!task.productId && !task.offerId) {
      return candidates;
    }
    const expert = await this.subject.customerWork.productAgent.resolve(task);
    const people = candidates.filter((item) => item.kind === "human");
    if (expert) {
      people.push({ ...expert, kind: "ai" });
    }
    return people;
  }

  async resumeAfterAssignment(
    previous: ITask,
    assigned: ITask,
    actorId: string,
  ) {
    if (
      previous.assigneeKind !== "human" ||
      assigned.assigneeKind !== "ai" ||
      assigned.assignmentRevision === previous.assignmentRevision
    ) {
      return { task: assigned, resumed: false };
    }
    const resumed = await this.subject.customerWork.resumeAssignedReply(
      assigned,
      actorId,
    );
    return { task: resumed ?? assigned, resumed: Boolean(resumed) };
  }
}
