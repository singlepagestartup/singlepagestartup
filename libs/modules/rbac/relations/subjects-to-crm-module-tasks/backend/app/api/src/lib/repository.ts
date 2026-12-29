import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { activeRecord, DatabaseRepository } from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/subjects-to-crm-module-tasks/backend/repository/database";
import { type SQL, and, eq, inArray, or, sql } from "drizzle-orm";

type ParticipantRole = "customer" | "active" | "opened-by";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async taskIds(filter: { customerId?: string; assigneeId?: string }) {
    const conditions: (SQL | undefined)[] = [];
    const subjectIds: string[] = [];
    for (const [variant, id] of [
      ["customer", filter.customerId],
      ["active", filter.assigneeId],
    ] as const) {
      if (id) {
        conditions.push(
          and(eq(Table.variant, variant), eq(Table.subjectId, id)),
        );
        subjectIds.push(id);
      }
    }
    await this.trackRead(
      subjectIds.length
        ? {
            and: [
              { column: "subjectId", method: "inArray", value: subjectIds },
            ],
          }
        : undefined,
    );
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
        where: and(
          activeRecord(Table),
          sql`${Table.variant} in ('default', 'active')`,
        ),
      });
  }

  async switchAssignee(taskId: string, subjectId: string | null) {
    // The task command holds the task row lock throughout the switch.
    const forTask = eq(Table.crmModuleTaskId, taskId);
    await this.trackRead({
      and: [{ column: "crmModuleTaskId", method: "eq", value: taskId }],
    });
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
          targetWhere: and(
            activeRecord(Table),
            sql`${Table.variant} in ('default', 'active')`,
          ),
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
          and(
            activeRecord(Table),
            eq(Table.crmModuleTaskId, taskId),
            eq(Table.variant, variant),
          ),
        );
      return;
    }
    await this.db
      .insert(Table)
      .values({ crmModuleTaskId: taskId, variant, subjectId })
      .onConflictDoUpdate({
        target: [Table.crmModuleTaskId, Table.variant],
        targetWhere: and(
          activeRecord(Table),
          sql`${Table.variant} in ('customer', 'opened-by', 'active')`,
        ),
        set: { subjectId, updatedAt: new Date() },
      });
  }
}
