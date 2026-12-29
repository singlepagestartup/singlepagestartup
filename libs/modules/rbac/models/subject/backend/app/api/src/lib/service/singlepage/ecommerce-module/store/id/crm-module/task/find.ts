import { type ITaskWorkflow as ITask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { ICrmWorkspaceTaskQuery } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-workspace";
import type { Service as Subject } from "../../../../../index";

export class Service {
  constructor(protected readonly subject: Subject) {}

  async execute(actorId: string, input: ICrmWorkspaceTaskQuery) {
    const { includeStageNames, ...filters } = input;
    const { canManageTasks } = await this.subject.storeAccess.taskAccess(
      actorId,
      input.storeId,
    );
    const visible = canManageTasks
      ? undefined
      : await this.subject.workspaceRead.workspaceStaffTaskIds(actorId);
    const page = await this.subject.modules.crm.task.list(filters, visible);
    const scoped = page.items;
    const [rows, stages] = await Promise.all([
      this.subject.storeTaskRows.taskRows(scoped),
      includeStageNames ? this.stageNames(input.storeId, scoped) : undefined,
    ]);
    const items = stages
      ? rows.map((task) => ({
          ...task,
          stageName: stages.get(task.funnelId)?.get(task.stageId),
        }))
      : rows;
    return { items, nextCursor: page.nextCursor };
  }

  private async stageNames(storeId: string, tasks: ITask[]) {
    const funnelIds = new Set(tasks.map(({ funnelId }) => funnelId));
    const entries = await Promise.all(
      [...funnelIds].map(async (funnelId) => {
        const funnel =
          await this.subject.modules.ecommerce.storesToCrmModuleFunnels.current(
            storeId,
            funnelId,
          );
        const stages = new Map(
          funnel.definition.stages.map(({ id, name }) => [id, name]),
        );
        return [funnelId, stages] as const;
      }),
    );
    return new Map(entries);
  }
}
