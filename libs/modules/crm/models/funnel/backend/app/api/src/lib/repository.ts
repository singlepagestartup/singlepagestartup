import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  notLike,
  or,
  sql,
} from "drizzle-orm";
import { Table } from "@sps/crm/models/funnel/backend/repository/database";
import { Table as Stage } from "@sps/crm/models/stage/backend/repository/database";
import { Table as FunnelStage } from "@sps/crm/relations/funnels-to-stages/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { v5 as stageUuid } from "uuid";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import type {
  IFunnelDefinition,
  IFunnelConfiguration as IFunnel,
  IFunnelStage,
} from "@sps/crm/models/funnel/sdk/model";
import {
  linearFunnelDefinition,
  funnelDefinitionSchema,
  stageSchema,
} from "@sps/crm/models/funnel/sdk/model";

type TFunnelRow = typeof Table.$inferSelect;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  static async assertUnusedStage(db: Repository["db"], id: string) {
    // Deleting a stage must preserve historical assignments as well.
    await trackRepositoryRead(
      FunnelStage,
      db,
      { and: [{ column: "stageId", method: "eq", value: id }] },
      { endpoints: false },
    );
    await trackRepositoryRead(
      TaskStage,
      db,
      { and: [{ column: "stageId", method: "eq", value: id }] },
      { endpoints: false },
    );
    const [linked] = await db
      .select({ id: FunnelStage.id })
      .from(FunnelStage)
      .where(eq(FunnelStage.stageId, id))
      .limit(1);
    const [used] = await db
      .select({ id: TaskStage.id })
      .from(TaskStage)
      .where(eq(TaskStage.stageId, id))
      .limit(1);
    if (linked || used) {
      throw new Error(
        "Conflict error. This stage belongs to a funnel or task history",
      );
    }
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action === "delete") {
      await trackRepositoryRead(
        FunnelTask,
        this.db,
        { and: [{ column: "funnelId", method: "eq", value: record.id }] },
        { endpoints: false },
      );
      const [assigned] = await this.db
        .select({ id: FunnelTask.id })
        .from(FunnelTask)
        .where(
          and(
            eq(FunnelTask.funnelId, record.id),
            eq(FunnelTask.variant, "primary"),
          ),
        )
        .limit(1);
      if (assigned) {
        throw new Error(
          "Conflict error. The executing funnel must remain attached",
        );
      }
    }
    if (action === "destroy") {
      // These links belong to the funnel. Stages can be shared by other funnels.
      await this.db
        .delete(FunnelStage)
        .where(eq(FunnelStage.funnelId, record.id));
    }
  }

  async funnelIds(stageId: string) {
    await trackRepositoryRead(FunnelStage, this.db, {
      and: [{ column: "stageId", method: "eq", value: stageId }],
    });
    const rows = await this.db
      .select({ id: FunnelStage.funnelId })
      .from(FunnelStage)
      .where(and(activeRecord(FunnelStage), eq(FunnelStage.stageId, stageId)));
    return rows.map((row) => row.id);
  }

  transaction<T>(operation: () => Promise<T>) {
    return withConsistencyTransaction(this.db, operation);
  }

  async lockCreation(id: string) {
    const key = `crm:funnel:create:${id}`;
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
    );
  }

  async lock(id: string, mode: "share" | "update") {
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for(mode);
    return row;
  }

  async configurations(rows: TFunnelRow[]): Promise<IFunnel[]> {
    if (!rows.length) {
      return [];
    }
    const ids = rows.map(({ id }) => id);
    await Promise.all([
      trackRepositoryRead(FunnelStage, this.db, {
        and: [{ column: "funnelId", method: "inArray", value: ids }],
      }),
      trackRepositoryRead(Stage, this.db),
    ]);
    const orderedStages = this.db
      .select({
        value: sql`coalesce(jsonb_agg(${Stage.configuration} || jsonb_build_object('id',${Stage.key},'name',${Stage.name}) order by ${FunnelStage.position}, ${FunnelStage.id}),'[]'::jsonb)`,
      })
      .from(FunnelStage)
      .innerJoin(Stage, eq(Stage.id, FunnelStage.stageId))
      .where(
        and(activeRecord(FunnelStage), eq(FunnelStage.funnelId, Table.id)),
      );
    const records = await this.db
      .select({
        row: Table,
        stages: sql<IFunnelStage[]>`${orderedStages}`,
      })
      .from(Table)
      .where(and(activeRecord(Table), inArray(Table.id, ids)));
    const byId = new Map(records.map((record) => [record.row.id, record]));
    return ids.flatMap((id) => {
      const record = byId.get(id);
      if (!record) {
        return [];
      }
      const { row, stages } = record;
      const definition = {
        ...funnelDefinitionSchema.omit({ stages: true }).parse(row.definition),
        stages: stages.map((stage) => stageSchema.parse(stage)),
      };
      return [
        {
          ...row,
          // Linear actions and the entry point follow the current relation positions,
          // including changes made through the relation SDK outside the editor.
          definition:
            row.kind === "individual-service"
              ? linearFunnelDefinition(definition)
              : definition,
          bindings: {
            formIds: row.bindings.formIds ?? [],
          },
        },
      ];
    });
  }

  async lockById(id: string) {
    const [row] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return row;
  }

  async bumpRevision(id: string, updatedAt: Date) {
    await this.db
      .update(Table)
      .set({ revision: sql`${Table.revision} + 1`, updatedAt })
      .where(and(activeRecord(Table), eq(Table.id, id)));
  }

  async rebindOpenStageStates(funnelId: string, taskId?: string) {
    const linked = this.db
      .select({
        taskId: FunnelTask.taskId,
        stageId: FunnelStage.stageId,
        key: Stage.key,
      })
      .from(FunnelTask)
      .innerJoin(Task, eq(Task.id, FunnelTask.taskId))
      .innerJoin(
        FunnelStage,
        and(
          activeRecord(FunnelStage),
          eq(FunnelStage.funnelId, FunnelTask.funnelId),
        ),
      )
      .innerJoin(Stage, eq(Stage.id, FunnelStage.stageId))
      .where(
        and(
          activeRecord(FunnelTask),
          eq(FunnelTask.funnelId, funnelId),
          eq(FunnelTask.variant, "primary"),
          taskId ? eq(FunnelTask.taskId, taskId) : undefined,
          ne(Task.status, "closed"),
        ),
      )
      .as("linked");
    await this.db
      .update(TaskStage)
      .set({ stageId: linked.stageId })
      .from(linked)
      .where(
        and(
          activeRecord(TaskStage),
          ne(TaskStage.variant, "history"),
          eq(TaskStage.taskId, linked.taskId),
          ne(TaskStage.stageId, linked.stageId),
          eq(sql`${TaskStage.detail}->>'stageId'`, linked.key),
        ),
      );
  }

  async replacePrimaryFunnel(taskId: string, fromId: string, toId: string) {
    const [link] = await this.db
      .update(FunnelTask)
      .set({ funnelId: toId })
      .where(
        and(
          activeRecord(FunnelTask),
          eq(FunnelTask.taskId, taskId),
          eq(FunnelTask.funnelId, fromId),
          eq(FunnelTask.variant, "primary"),
        ),
      )
      .returning({ id: FunnelTask.id });
    if (!link) {
      throw new Error("Conflict error. The executing funnel has changed");
    }
  }

  async replaceStageLinks(funnelId: string, definition: IFunnelDefinition) {
    const linked = await this.db
      .select({
        linkId: FunnelStage.id,
        position: FunnelStage.position,
        key: Stage.key,
        id: Stage.id,
        name: Stage.name,
        configuration: Stage.configuration,
      })
      .from(FunnelStage)
      .innerJoin(Stage, eq(Stage.id, FunnelStage.stageId))
      .where(
        and(activeRecord(FunnelStage), eq(FunnelStage.funnelId, funnelId)),
      );
    const existingByKey = new Map(linked.map((stage) => [stage.key, stage]));
    const retainedKeys = new Set(definition.stages.map((stage) => stage.id));
    const removedLinks = linked
      .filter((link) => !retainedKeys.has(link.key))
      .map((link) => link.linkId);
    if (removedLinks.length) {
      await this.db
        .delete(FunnelStage)
        .where(inArray(FunnelStage.id, removedLinks));
    }
    const stageRows = definition.stages.map(
      ({ id: key, name, ...configuration }) => ({
        id: existingByKey.get(key)?.id ?? stageUuid(key, funnelId),
        key,
        name,
        configuration,
      }),
    );
    // An archived link can still be restored to this shared stage.
    const elsewhere = await this.db
      .select({ id: FunnelStage.stageId })
      .from(FunnelStage)
      .where(
        and(
          or(
            ne(FunnelStage.funnelId, funnelId),
            isNotNull(FunnelStage.deletedAt),
          ),
          inArray(
            FunnelStage.stageId,
            stageRows.map((stage) => stage.id),
          ),
        ),
      );
    const shared = new Set(elsewhere.map(({ id }) => id));
    for (const stage of stageRows) {
      const previous = existingByKey.get(stage.key);
      if (
        previous?.name === stage.name &&
        isDeepStrictEqual(previous.configuration, stage.configuration)
      ) {
        continue;
      }
      // A store editor owns its funnel. Direct edits to the shared stage use the stage service.
      if (shared.has(stage.id)) {
        stage.id = randomUUID();
      }
      const [saved] = await this.db
        .insert(Stage)
        .values(stage)
        .onConflictDoUpdate({
          target: Stage.id,
          set: { name: stage.name, configuration: stage.configuration },
          setWhere: isNull(Stage.deletedAt),
        })
        .returning({ id: Stage.id });
      if (!saved) {
        throw new Error(
          "Conflict error. Restore the stage before reusing its key",
        );
      }
    }
    const newLinks: (typeof FunnelStage.$inferInsert)[] = [];
    for (const [position, stage] of stageRows.entries()) {
      const link = existingByKey.get(stage.key);
      if (!link) {
        newLinks.push({ funnelId, stageId: stage.id, position });
      } else if (link.position !== position || link.id !== stage.id) {
        await this.db
          .update(FunnelStage)
          .set({ stageId: stage.id, position })
          .where(
            and(activeRecord(FunnelStage), eq(FunnelStage.id, link.linkId)),
          );
      }
    }
    if (newLinks.length) {
      await this.db.insert(FunnelStage).values(newLinks);
    }
  }

  async occupiedStages(funnelId: string) {
    await trackRepositoryRead(Task, this.db);
    await trackRepositoryRead(FunnelTask, this.db, {
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    return this.db
      .selectDistinct({ stageId: Task.stageId })
      .from(Task)
      .innerJoin(FunnelTask, eq(FunnelTask.taskId, Task.id))
      .where(this.openStandardTasks(funnelId));
  }

  async stagesForTaskReconciliation(funnelId: string, stageIds: string[]) {
    await trackRepositoryRead(FunnelTask, this.db, {
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    await trackRepositoryRead(Task, this.db);
    return this.db
      .select({ task: Task })
      .from(Task)
      .innerJoin(FunnelTask, eq(FunnelTask.taskId, Task.id))
      .where(
        and(this.openStandardTasks(funnelId), inArray(Task.stageId, stageIds)),
      )
      .orderBy(asc(Task.id))
      .for("update", { of: Task });
  }

  async reviseTask(id: string, data: Partial<typeof Task.$inferInsert>) {
    await this.db
      .update(Task)
      .set(data)
      .where(and(activeRecord(Task), eq(Task.id, id)));
  }

  private openStandardTasks(funnelId: string) {
    return and(
      activeRecord(FunnelTask),
      eq(FunnelTask.funnelId, funnelId),
      eq(FunnelTask.variant, "primary"),
      ne(Task.status, "closed"),
      notLike(Task.openingKey, `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`),
    );
  }

  async createFunnel(data: typeof Table.$inferInsert) {
    const [row] = await this.db.insert(Table).values(data).returning();
    return row;
  }

  async replaceConfiguration(
    id: string,
    data: Partial<typeof Table.$inferInsert>,
  ) {
    const [row] = await this.db
      .update(Table)
      .set(data)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .returning();
    return row;
  }
}
