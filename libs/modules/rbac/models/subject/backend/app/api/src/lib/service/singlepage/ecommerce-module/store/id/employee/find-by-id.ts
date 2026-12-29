import type {
  IStoreEmployeeDetailQuery,
  IStoreEmployeeProfile,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";
import { criteria } from "../../../../ecommerce/customer-work/utils";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    { storeId, subjectId }: IStoreEmployeeDetailQuery,
  ): Promise<IStoreEmployeeProfile> {
    const { canManageTasks } = await this.subject.storeAccess.taskAccess(
      actorId,
      storeId,
    );
    if (!canManageTasks && actorId !== subjectId) {
      throw new Error("Permission error. Store employee access is required");
    }
    const grants =
      await this.subject.module.subjectsToEcommerceModuleStores.findWithCustomers(
        criteria({ subjectId, ecommerceModuleStoreId: storeId }),
      );
    if (grants.some(({ variant }) => variant === "crm-agent")) {
      const employee = await this.subject.storeParticipants.storeAgent(
        storeId,
        subjectId,
      );
      if (employee) {
        const canManage = await this.subject.storeEmployees.canManage(
          actorId,
          storeId,
        );
        const managed =
          canManage &&
          (await this.subject.storeEmployees.employee(storeId, subjectId));
        const training = managed
          ? await this.subject.storeEmployees.currentChat(
              actorId,
              storeId,
              subjectId,
            )
          : undefined;
        const owner =
          managed &&
          (
            await this.subject.storeAccess.grants({
              storeId,
              subjectId: actorId,
            })
          ).some((row) => row.variant === "owner");
        const workPayout = owner
          ? await this.subject.workPayment.agentPayoutOptions(
              storeId,
              subjectId,
            )
          : undefined;
        return {
          id: employee.id,
          name: employee.name,
          kind: "ai",
          ...(workPayout && { workPayout }),
          canTrain: Boolean(managed),
          ...(training && { training }),
        };
      }
    }
    if (
      grants.some(({ variant }) => this.subject.storeAccess.isWorker(variant))
    ) {
      const employee = await this.subject.storeEmployees.human(subjectId);
      if (employee) {
        return {
          id: subjectId,
          name: employee.name,
          kind: "human",
          canTrain: false,
        };
      }
    }
    const assistant = grants.find(({ variant }) => variant === "assistant");
    if (assistant?.customerSubjectId) {
      const assigned = await this.subject.modules.crm.task.list({
        storeId,
        assigneeId: subjectId,
        customerId: assistant.customerSubjectId,
        limit: 1,
      });
      if (assigned.items.length) {
        return {
          id: subjectId,
          name: "Личный ассистент",
          kind: "ai",
          canTrain: false,
        };
      }
    }
    throw new Error("Not Found error. Store employee is unavailable");
  }
}
