import type { IFunnelConfiguration as IFunnel } from "@sps/crm/models/funnel/sdk/model";
import {
  isStoreEmployeeTraining,
  type ITaskWorkflow as ITask,
} from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import { canDiscussCompletedOrder } from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../index";
import { criteria } from "../../ecommerce/customer-work/utils";
import { Service as ChatGrants } from "../../../startup/social-module/chat/grants";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async hasHandoffManager(storeId: string, customerId: string) {
    const grants = await this.subject.storeAccess.grants({ storeId });
    const ids = new Set(
      grants
        .filter(
          ({ ecommerceModuleStoreId, subjectId, variant }) =>
            ecommerceModuleStoreId === storeId &&
            subjectId !== customerId &&
            this.subject.storeAccess.isManager(variant),
        )
        .map(({ subjectId }) => subjectId),
    );
    const managers = await Promise.all(
      [...ids].map((id) => this.subject.findById({ id })),
    );
    return managers.some(
      (manager) =>
        manager &&
        manager.variant !== "agent" &&
        manager.variant !== "anonymous",
    );
  }

  async taskChatCandidates(storeId: string, assignedAgentId?: string | null) {
    const grants = await this.subject.storeAccess.grants({ storeId });
    const employees = new Map<string, boolean>();
    for (const { subjectId, variant } of grants) {
      if (this.subject.storeAccess.isWorker(variant)) {
        employees.set(
          subjectId,
          employees.get(subjectId) || variant === "crm-agent",
        );
      }
    }
    const candidates = await Promise.all(
      [...employees].map(async ([subjectId, agent]) => {
        if (
          agent &&
          assignedAgentId !== undefined &&
          subjectId !== assignedAgentId
        )
          return undefined;
        const profileId = agent
          ? (await this.subject.storeEmployees.employee(storeId, subjectId))
              ?.profileId
          : (await this.subject.storeEmployees.human(subjectId))?.profile?.id;
        if (profileId) {
          return { subjectId, profileId, agent };
        }
        return undefined;
      }),
    );
    return candidates.filter((candidate) => candidate !== undefined);
  }

  async serviceChatManager(
    actorId: string,
    task: Pick<ITask, "storeId" | "customerId">,
  ): Promise<boolean> {
    return Boolean(await this.serviceChatMembership(actorId, task));
  }

  async serviceChatMembership(
    actorId: string,
    task: Pick<ITask, "storeId" | "customerId">,
  ) {
    if (actorId === task.customerId) return undefined;
    const [subject, grants] = await Promise.all([
      this.subject.findById({ id: actorId }),
      this.subject.storeAccess.grants({
        subjectId: actorId,
        storeId: task.storeId,
      }),
    ]);
    if (!subject || ["agent", "anonymous", "hidden"].includes(subject.variant))
      return undefined;
    const grant = grants.find(
      ({ variant, subjectId, ecommerceModuleStoreId }) =>
        this.subject.storeAccess.isManager(variant) &&
        subjectId === actorId &&
        ecommerceModuleStoreId === task.storeId,
    );
    return grant && { variant: grant.variant };
  }

  async canSendTaskChat(
    actorId: string,
    task: ITask,
    canManageTasks: boolean,
    kind?: IFunnel["kind"],
  ) {
    if (canDiscussCompletedOrder(task)) return false;
    const funnelKind =
      kind ??
      (
        await this.subject.modules.crm.task.getFunnel({
          storeId: task.storeId,
          taskId: task.id,
        })
      ).kind;
    if (funnelKind === "individual-service") {
      return (
        task.status !== "closed" &&
        task.assigneeKind === "human" &&
        task.assigneeId === actorId &&
        this.serviceChatManager(actorId, task)
      );
    }
    return canManageTasks || task.status !== "closed";
  }

  async canParticipateInChat(actorId: string, task: ITask, chatId: string) {
    if (isStoreEmployeeTraining(task.openingKey)) {
      return false;
    }
    const grants = await this.subject.storeAccess.grants({
      subjectId: actorId,
      storeId: task.storeId,
    });
    if (
      grants.some(({ variant }) => this.subject.storeAccess.isManager(variant))
    ) {
      return true;
    }
    if (!grants.some(({ variant }) => variant === "crm-worker")) {
      return false;
    }
    if (task.assigneeKind === "human" && task.assigneeId === actorId) {
      return true;
    }
    const [profiles, members] = await Promise.all([
      this.subject.module.subjectsToSocialModuleProfiles.find(
        criteria({ subjectId: actorId, variant: "default" }),
      ),
      this.subject.modules.social.profilesToChats.find(
        criteria({ chatId, variant: "participant" }),
      ),
    ]);
    return profiles.some(({ socialModuleProfileId }) =>
      members.some(({ profileId }) => profileId === socialModuleProfileId),
    );
  }

  async attachTaskParticipants(
    actorId: string,
    task: ITask,
    participantIds: string[],
  ) {
    return this.subject.modules.crm.task.withTask(
      { storeId: task.storeId, taskId: task.id },
      async (locked) => {
        const canManageTasks = await this.checkParticipants(
          actorId,
          locked.storeId,
          participantIds,
        );
        if (actorId !== locked.customerId) {
          await this.subject.storeTaskAccess.assertTaskAccess(
            locked,
            actorId,
            canManageTasks,
          );
        }
        const channel = await this.subject.customerWork.ensureWorkspaceChannel(
          actorId,
          locked,
        );
        if (
          participantIds.some((id) => id !== actorId) &&
          (!(await this.subject.storeAccess.isStoreOwner(
            actorId,
            locked.storeId,
          )) ||
            (await this.subject.taskChatSettings.sharedCustomerThread(
              locked,
              channel.chatId,
            )))
        ) {
          await this.subject.chatOwnership.assertOwner(actorId, channel.chatId);
        }
        const relation = this.subject.modules.social.profilesToChats;
        const funnel = participantIds.length
          ? await this.subject.modules.crm.task.getFunnel({
              storeId: task.storeId,
              taskId: task.id,
            })
          : undefined;
        const people = participantIds.length
          ? (
              await this.subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.execute(
                actorId,
                locked.storeId,
              )
            ).participants
          : [];
        for (const id of new Set([actorId, ...participantIds])) {
          const person = people.find((candidate) => candidate.id === id);
          if (
            id !== actorId &&
            (!person ||
              (person.kind === "ai" &&
                funnel?.kind === "individual-service" &&
                id !== locked.assignedAgentId))
          ) {
            throw new Error(
              "Validation error. Choose an employee of this store",
            );
          }
          const profileId =
            person?.kind === "ai"
              ? (
                  await this.subject.storeParticipants.storeAgent(
                    locked.storeId,
                    id,
                  )
                )?.profileId
              : await this.subject.storeEmployees.ensureActorProfile(id);
          if (!profileId) {
            throw new Error("Conflict error. The employee has no profile");
          }
          const [member] = await relation.find(
            criteria({ chatId: channel.chatId, profileId }),
          );
          if (!member) {
            await relation.create({
              data: {
                chatId: channel.chatId,
                profileId,
                variant: participantIds.includes(id)
                  ? "participant"
                  : "default",
              },
            });
            await new ChatGrants(this.subject).grantScoped(id, channel.chatId);
          } else if (
            participantIds.includes(id) &&
            member.variant !== "participant"
          ) {
            await relation.update({
              id: member.id,
              data: { variant: "participant" },
            });
            await new ChatGrants(this.subject).grantScoped(id, channel.chatId);
          }
        }
        return {
          id: locked.id,
          chatId: channel.chatId,
          threadId: channel.threadId,
        };
      },
    );
  }

  async checkParticipants(
    actorId: string,
    storeId: string,
    participantIds: string[],
  ) {
    const { canManageTasks } = await this.subject.storeAccess.taskAccess(
      actorId,
      storeId,
    );
    if (participantIds.some((id) => id !== actorId) && !canManageTasks)
      throw new Error(
        "Permission error. Managing task participants requires a store manager",
      );
    return canManageTasks;
  }
}
