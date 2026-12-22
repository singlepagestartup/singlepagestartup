import { type IFunnelConfiguration as IFunnel } from "@sps/crm/models/funnel/sdk/model";
import type { ITaskWorkflow as Task } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { Service as Subject } from "../../../index";

export class ProductAgent {
  constructor(private readonly subject: Subject) {}

  async stageEmployee(
    task: Task,
    funnel?: Pick<IFunnel, "kind" | "definition">,
  ) {
    const current =
      funnel ??
      (await this.subject.modules.crm.task.getFunnel({
        storeId: task.storeId,
        taskId: task.id,
      }));
    const stage = current.definition.stages.find(
      ({ id, archived }) => id === task.stageId && !archived,
    );
    if (!stage) return undefined;
    return current.kind === "individual-service"
      ? (task.assignedAgentId ?? undefined)
      : stage.defaultAssigneeSubjectId;
  }

  async resolve(task: Task, funnel?: Pick<IFunnel, "kind" | "definition">) {
    if (!task.productId && !task.offerId) {
      return undefined;
    }
    const configured = await this.stageEmployee(task, funnel);
    if (!configured) {
      throw new Error(
        "Configuration error. Select an employee on the current service stage",
      );
    }
    const [employee] = await this.subject.crmWorkspace.employees.list(
      task.storeId,
      [configured],
    );
    if (!employee) {
      throw new Error(
        "Configuration error. The stage employee is unavailable in this store",
      );
    }
    return employee;
  }
}
