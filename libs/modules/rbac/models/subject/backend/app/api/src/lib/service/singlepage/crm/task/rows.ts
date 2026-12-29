import { type ITaskWorkflow as ITask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { Service as Subject } from "../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async taskRows(tasks: ITask[], knownChatId?: string | null) {
    const subjectIds = new Set<string>();
    const humanAssignees = new Set<string>();
    const aiAssignees = new Map<string, string>();
    const productIds = new Set<string>();
    for (const task of tasks) {
      subjectIds.add(task.customerId);
      if (task.assigneeId) {
        if (task.assigneeKind === "ai") {
          aiAssignees.set(task.assigneeId, task.storeId);
        } else {
          humanAssignees.add(task.assigneeId);
          subjectIds.add(task.assigneeId);
        }
      }
      if (task.productId) {
        productIds.add(task.productId);
      }
    }

    const [people, agents, products, customers] = await Promise.all([
      Promise.all(
        [...subjectIds].map(async (id) => {
          if (humanAssignees.has(id)) {
            const employee = await this.subject.storeEmployees.human(id);
            return [
              id,
              { name: employee?.name, profileId: employee?.profile?.id },
            ] as const;
          }
          const person = await this.subject.findById({ id });
          return [id, { name: person?.slug, profileId: undefined }] as const;
        }),
      ),
      Promise.all(
        [...aiAssignees].map(async ([id, storeId]) => {
          const worker = await this.subject.storeParticipants.storeAgent(
            storeId,
            id,
          );
          return [
            id,
            {
              name: worker?.name ?? "Личный ассистент",
              profileId: worker?.profileId,
            },
          ] as const;
        }),
      ),
      Promise.all(
        [...productIds].map(async (id) => {
          const product = await this.subject.modules.ecommerce.product.findById(
            { id },
          );
          return [
            id,
            product?.title?.ru || product?.title?.en || product?.adminTitle,
          ] as const;
        }),
      ),
      Promise.all(
        tasks.map(async (task) => {
          const name = await this.subject.customerWork.workspaceCustomerName(
            task,
            knownChatId,
          );
          return [task.id, name] as const;
        }),
      ),
    ]);
    const names = new Map(people);
    const agentNames = new Map(agents);
    const profileIds = new Set(
      [...people, ...agents].flatMap(([, person]) =>
        person.profileId ? [person.profileId] : [],
      ),
    );
    const profiles = await Promise.all(
      [...profileIds].map((id) =>
        this.subject.modules.social.profile.profilePresentation({ id }),
      ),
    );
    const assigneeProfiles = new Map(
      profiles.flatMap((profile) =>
        profile
          ? [
              [
                profile.id,
                {
                  id: profile.id,
                  title: profile.title,
                  avatar: profile.avatar,
                },
              ] as const,
            ]
          : [],
      ),
    );
    const productTitles = new Map(products);
    const customerNames = new Map(customers);

    return tasks.map(({ publicationId: _publicationId, ...task }) => {
      const assigneeNames = task.assigneeKind === "ai" ? agentNames : names;
      const assignee = task.assigneeId
        ? assigneeNames.get(task.assigneeId)
        : undefined;
      return {
        ...task,
        label:
          (task.productId && productTitles.get(task.productId)) ||
          `Задача ${task.id.slice(0, 8)}`,
        customerName:
          customerNames.get(task.id) ||
          names.get(task.customerId)?.name ||
          task.customerId,
        assigneeName: assignee?.name,
        assigneeProfile: assignee?.profileId
          ? assigneeProfiles.get(assignee.profileId)
          : undefined,
      };
    });
  }
}
