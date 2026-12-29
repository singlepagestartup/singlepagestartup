import { isStoreEmployeeTraining } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type {
  IStoreOrderDetail,
  IStoreOrderQuery,
} from "@sps/rbac/models/subject/sdk/model";
import type { Service as Subject } from "../../../../index";
import { criteria } from "../../../../ecommerce/customer-work/utils";
import { Service as OrderContents } from "../../../../../startup/ecommerce/store/order-contents";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(
    actorId: string,
    { storeId, orderId }: IStoreOrderQuery,
  ): Promise<IStoreOrderDetail> {
    const { order, canReadCosts } = await this.subject.storeOrderAccess.read(
      actorId,
      storeId,
      orderId,
    );
    const [contents, ownership, linkedTasks] = await Promise.all([
      new OrderContents(this.subject).read(storeId, orderId, canReadCosts),
      this.subject.module.subjectsToEcommerceModuleOrders.find(
        criteria({ ecommerceModuleOrderId: orderId }),
      ),
      this.subject.modules.crm.task.find(criteria({ storeId, orderId })),
    ]);
    const tasks = await this.subject.storeTaskRows.taskRows(
      linkedTasks.filter((task) => !isStoreEmployeeTraining(task.openingKey)),
    );
    const customerIds = new Set(
      ownership.length
        ? ownership.map(({ subjectId }) => subjectId)
        : tasks.map(({ customerId }) => customerId),
    );
    const customers = await Promise.all(
      Array.from(customerIds, async (subjectId) => {
        const [link] =
          await this.subject.module.subjectsToSocialModuleProfiles.find(
            criteria({ subjectId, variant: "default" }),
          );
        const profile =
          link &&
          (await this.subject.modules.social.profile.findById({
            id: link.socialModuleProfileId,
          }));
        const task = tasks.find((task) => task.customerId === subjectId);
        const name =
          task?.customerName ||
          (await this.subject.findById({ id: subjectId }))?.slug ||
          subjectId;
        return {
          subjectId,
          name,
          profile: profile
            ? {
                slug: profile.slug,
                title: profile.title,
                subtitle: profile.subtitle,
              }
            : undefined,
        };
      }),
    );
    return {
      ...order,
      ...contents,
      createdAt: order.createdAt.toISOString(),
      customers,
      tasks: tasks.map(({ id, label }) => ({ id, label })),
    };
  }
}
