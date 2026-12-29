import type { IReadProjection } from "@sps/shared-backend-api";
import type { IModel as ISubject } from "@sps/rbac/models/subject/sdk/model";
import { inArray } from "drizzle-orm";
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

  private participantScope?: (alias: string) => IReadProjection<ISubject>;
  configureSubjectRead(project: (alias: string) => IReadProjection<ISubject>) {
    this.participantScope = project;
  }

  private async participants(taskIds: string[]) {
    if (!taskIds.length) return [];
    const link = this.readProjection("task_participants");
    await link.track({
      and: [{ column: "crmModuleTaskId", method: "inArray", value: taskIds }],
    });
    const rows = await this.readQueries
      .select({
        taskId: link.records.crmModuleTaskId,
        subjectId: link.records.subjectId,
        role: link.records.variant,
      })
      .from(link.records)
      .where(inArray(link.records.crmModuleTaskId, taskIds));
    if (!rows.length) return [];
    const ids = [...new Set(rows.map(({ subjectId }) => subjectId))];
    if (!this.participantScope)
      throw new Error(
        "Configuration error. Task participant reads require the subject service",
      );
    const subject = this.participantScope("task_subjects");
    await subject.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const subjects = await this.readQueries
      .select({ id: subject.records.id, variant: subject.records.variant })
      .from(subject.records)
      .where(inArray(subject.records.id, ids));
    const variants = new Map(subjects.map(({ id, variant }) => [id, variant]));
    return rows.flatMap((row) =>
      variants.has(row.subjectId)
        ? [{ ...row, subjectVariant: variants.get(row.subjectId) }]
        : [],
    );
  }

  async getForTasks(taskIds: string[]) {
    const rows = await this.participants(taskIds);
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
