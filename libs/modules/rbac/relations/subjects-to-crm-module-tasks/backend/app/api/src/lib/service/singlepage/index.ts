import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import type { ITaskParticipants } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { Repository } from "../../repository";

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;

  async getForTasks(taskIds: string[]) {
    const rows = await this.repository.participants(taskIds);
    const participants = new Map<string, ITaskParticipants>();
    for (const row of rows) {
      if (row.role === "customer") {
        participants.set(row.taskId, {
          customerId: row.subjectId,
          assigneeId: null,
          assignedAgentId: null,
          openedById: null,
        });
      }
    }
    for (const row of rows) {
      const task = participants.get(row.taskId);
      if (task && row.role === "active") {
        task.assigneeId = row.subjectId;
      } else if (
        task &&
        row.role === "default" &&
        row.subjectVariant === "agent"
      ) {
        task.assignedAgentId = row.subjectId;
      } else if (task && row.role === "opened-by") {
        task.openedById = row.subjectId;
      }
    }
    return participants;
  }

  async listTaskIds(filter: { customerId?: string; assigneeId?: string }) {
    const rows = await this.repository.taskIds(filter);
    const customers = new Set(
      rows.filter((row) => row.role === "customer").map((row) => row.taskId),
    );
    const assignees = new Set(
      rows.filter((row) => row.role === "active").map((row) => row.taskId),
    );
    if (filter.customerId && filter.assigneeId) {
      return [...customers].filter((id) => assignees.has(id));
    }
    return [...new Set(rows.map((row) => row.taskId))];
  }

  setCustomer(taskId: string, customerId: string) {
    return this.repository.assign(taskId, "customer", customerId);
  }

  setOpenedBy(taskId: string, subjectId: string | null) {
    return this.repository.assign(taskId, "opened-by", subjectId);
  }

  linkParticipants(taskId: string, subjectIds: string[]) {
    return this.repository.linkParticipants(taskId, subjectIds);
  }

  setAssignee(
    taskId: string,
    assigneeId: string | null,
    retainParticipants = false,
  ) {
    if (retainParticipants) {
      return this.repository.switchAssignee(taskId, assigneeId);
    }
    return this.repository.assign(taskId, "active", assigneeId);
  }
}
