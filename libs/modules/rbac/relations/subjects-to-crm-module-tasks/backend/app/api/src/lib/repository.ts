import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { type SQL, and, eq, inArray, or, sql } from "drizzle-orm";

type ParticipantRole = "customer" | "active" | "opened-by";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async participants(taskIds: string[]) {
    if (!taskIds.length) {
      return [];
    }
    await this.trackRead({
      and: [{ column: "crmModuleTaskId", method: "inArray", value: taskIds }],
    });
    const rows = await this.db
      .select({
        subjectVariant: Subject.variant,
        taskId: Table.crmModuleTaskId,
        subjectId: Table.subjectId,
        role: Table.variant,
      })
      .from(Table)
      .innerJoin(
        Subject,
        and(activeRecord(Subject), eq(Subject.id, Table.subjectId)),
      )
      .where(and(activeRecord(Table), inArray(Table.crmModuleTaskId, taskIds)));
    if (rows.length) {
      await trackRepositoryRead(Subject, this.db, {
        and: [
          {
            column: "id",
            method: "inArray",
            value: rows.map((row) => row.subjectId),
          },
        ],
      });
    }
    return rows;
  }

  async taskIds(filter: { customerId?: string; assigneeId?: string }) {
    const conditions: (SQL | undefined)[] = [];
    for (const [variant, id] of [
      ["customer", filter.customerId],
      ["active", filter.assigneeId],
    ] as const) {
      if (id) {
        conditions.push(
          and(eq(Table.variant, variant), eq(Table.subjectId, id)),
        );
        await this.trackRead({
          and: [{ column: "subjectId", method: "eq", value: id }],
        });
      }
    }
    return this.db
      .select({ taskId: Table.crmModuleTaskId, role: Table.variant })
      .from(Table)
      .where(and(activeRecord(Table), or(...conditions)));
  }

  async linkParticipants(taskId: string, subjectIds: string[]) {
    if (!subjectIds.length) {
      return;
    }
    await this.db
      .insert(Table)
      .values(
        subjectIds.map((subjectId) => ({
          crmModuleTaskId: taskId,
          subjectId,
          variant: "default",
        })),
      )
      .onConflictDoNothing({
        target: [Table.crmModuleTaskId, Table.subjectId],
        where: sql`${Table.variant} in ('default', 'active')`,
      });
  }

  async switchAssignee(taskId: string, subjectId: string | null) {
    // The task command holds the task row lock throughout the switch.
    const forTask = eq(Table.crmModuleTaskId, taskId);
    const [active] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), forTask, eq(Table.variant, "active")));
    if (active?.subjectId === subjectId) {
      return;
    }
    if (active) {
      await this.db
        .update(Table)
        .set({ variant: "default", updatedAt: new Date() })
        .where(and(activeRecord(Table), eq(Table.id, active.id)));
    }
    if (subjectId) {
      await this.db
        .insert(Table)
        .values({ crmModuleTaskId: taskId, subjectId, variant: "active" })
        .onConflictDoUpdate({
          target: [Table.crmModuleTaskId, Table.subjectId],
          targetWhere: sql`${Table.variant} in ('default', 'active')`,
          set: { variant: "active", updatedAt: new Date() },
        });
    }
  }

  async assign(
    taskId: string,
    variant: ParticipantRole,
    subjectId: string | null,
  ) {
    if (!subjectId) {
      await this.db
        .delete(Table)
        .where(
          and(eq(Table.crmModuleTaskId, taskId), eq(Table.variant, variant)),
        );
      return;
    }
    await this.db
      .insert(Table)
      .values({ crmModuleTaskId: taskId, variant, subjectId })
      .onConflictDoUpdate({
        target: [Table.crmModuleTaskId, Table.variant],
        targetWhere: sql`${Table.variant} in ('customer', 'opened-by', 'active')`,
        set: { subjectId, updatedAt: new Date() },
      });
  }
}
