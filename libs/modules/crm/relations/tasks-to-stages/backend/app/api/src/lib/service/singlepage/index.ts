import {
  and,
  asc,
  desc,
  eq,
  inArray,
  lt,
  lte,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { stageSchema } from "@sps/crm/models/funnel/sdk/model";
import type { TTaskStatus } from "@sps/crm/models/task/sdk/model";
import type { TTaskStageState } from "@sps/crm/relations/tasks-to-stages/sdk/model";
import { Table } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import type { Repository } from "../../repository";

type TEvent = typeof Table.$inferSelect;
interface IStageStateTask {
  id: string;
  stageId: string;
  revision: number;
  assignmentRevision: number;
}
@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  rebindOpenStageStates(
    linked: Parameters<Repository["rebindOpenStageStates"]>[0],
  ) {
    return this.owner().rebindOpenStageStates(linked);
  }

  assignmentReferences(alias: string) {
    return this.owner().assignmentReferences(alias);
  }

  private async crmReaders() {
    const { createServices } =
      await import("@sps/crm/backend/app/api/src/lib/services");
    return this.appAssembly.getOrCreate(createServices);
  }

  async stageContexts(eventIds: string[]) {
    const crm = await this.crmReaders();
    const events = this.readProjection("context_events");
    const stages = crm.stage.stageHistoryProjection("context_stages");
    const links = crm.funnelsToTasks.readProjection("context_funnels");
    await Promise.all([stages.track(), events.track(), links.track()]);
    const Stage = stages.records;
    const Table = events.records;
    const FunnelTask = links.records;
    const historySource = this.readProjection("earlier_task_history");
    await historySource.track();
    const history = historySource.records;
    const previous = this.readQueries
      .select({ stageId: history.stageId })
      .from(history)
      .where(
        and(
          eq(history.taskId, Table.taskId),
          eq(history.variant, "history"),
          lt(history.revision, Table.revision),
          inArray(Table.kind, ["transitioned", "migrated"]),
        ),
      )
      .orderBy(desc(history.revision))
      .limit(1)
      .as("previous_task_history");
    const previousStageSource = crm.stage.readProjection(
      "previous_task_history_stage",
    );
    await previousStageSource.track();
    const previousStage = previousStageSource.records;
    const stageStateSource = this.readProjection("event_stage_state");
    await stageStateSource.track();
    const stageState = stageStateSource.records;
    const causeSource = this.readProjection("event_cause");
    await causeSource.track();
    const cause = causeSource.records;
    return this.readQueries
      .select({
        id: sql<string>`${Table.id}`,
        key: sql<string>`${Stage.key}`,
        kind: sql<TEvent["kind"]>`${Table.kind}`,
        publication: sql<string | null>`${FunnelTask.funnelId}`,
        previousStageId: sql<string | null>`case
          when ${Table.kind} = 'transitioned' and ${Table.status} = 'closed' then ${Stage.key}
          when ${Table.kind} in ('transitioned', 'migrated') then ${previousStage.key}
        end`,
        causeId: sql<string | null>`coalesce(${stageState.id}, ${cause.id})`,
      })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .leftJoin(
        FunnelTask,
        and(
          eq(FunnelTask.taskId, Table.taskId),
          eq(FunnelTask.variant, "primary"),
        ),
      )
      .leftJoinLateral(previous, sql`true`)
      .leftJoin(previousStage, eq(previousStage.id, previous.stageId))
      .leftJoin(
        stageState,
        and(
          eq(Table.kind, "stage-entry"),
          eq(stageState.taskId, Table.taskId),
          eq(stageState.stageId, Table.stageId),
          ne(stageState.variant, "history"),
        ),
      )
      .leftJoin(
        cause,
        and(
          eq(cause.taskId, Table.taskId),
          eq(cause.variant, "history"),
          eq(cause.revision, sql`(${Table.detail}->>'causeRevision')::integer`),
          lt(cause.revision, Table.revision),
        ),
      )
      .where(inArray(Table.id, eventIds));
  }

  async funnelStages(funnelId: string, keys: string[]) {
    const stages = (await this.crmReaders()).stage.stageHistoryProjection(
      "retained_stages",
    );
    const states = (await this.crmReaders()).funnelsToStages.readProjection(
      "stage_links",
    );
    const Stage = stages.records;
    const FunnelStage = states.records;
    await stages.track();
    await states.track({
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    return this.readQueries
      .select({ id: Stage.id, key: Stage.key })
      .from(Stage)
      .innerJoin(FunnelStage, eq(FunnelStage.stageId, Stage.id))
      .where(and(eq(FunnelStage.funnelId, funnelId), inArray(Stage.key, keys)));
  }

  private async readRetainedStages(
    taskId: string,
    configuredKeys: string[],
    closed: boolean,
  ) {
    const stages = (await this.crmReaders()).stage.stageHistoryProjection(
      "retained_stages",
    );
    const states = this.readProjection("stage_links");
    const Stage = stages.records;
    const Table = states.records;
    await stages.track();
    await states.track({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    return this.readQueries
      .select({ stage: Stage._.selectedFields })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          ne(Table.variant, "history"),
          notInArray(Stage.key, configuredKeys),
          closed
            ? undefined
            : inArray(Table.variant, ["completed", "closed", "current"]),
        ),
      )
      .orderBy(asc(Table.createdAt), asc(Stage.key));
  }

  async stageForTask(taskId: string, key: string) {
    const stages = (await this.crmReaders()).stage.stageHistoryProjection(
      "retained_stages",
    );
    const states = this.readProjection("stage_links");
    const Stage = stages.records;
    const Table = states.records;
    await stages.track();
    await states.track({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const [row] = await this.readQueries
      .select({ stage: Stage._.selectedFields })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          ne(Table.variant, "history"),
          eq(Stage.key, key),
        ),
      );
    if (!row) {
      throw new Error("Consistency error. Stage has no state for this task");
    }
    return row.stage;
  }

  private async readStateForTask(taskId: string, key: string) {
    const stages = (await this.crmReaders()).stage.stageHistoryProjection(
      "retained_stages",
    );
    const states = this.readProjection("stage_links");
    const Stage = stages.records;
    const Table = states.records;
    await stages.track();
    await states.track({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const [row] = await this.readQueries
      .select(Table._.selectedFields)
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          ne(Table.variant, "history"),
          eq(Stage.key, key),
        ),
      );
    return row;
  }

  private async readStageStates(taskId: string) {
    const stages = (await this.crmReaders()).stage.stageHistoryProjection(
      "retained_stages",
    );
    const states = this.readProjection("stage_links");
    const Stage = stages.records;
    const Table = states.records;
    await stages.track();
    await states.track({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    return this.readQueries
      .select({
        key: Stage.key,
        variant: Table.variant,
      })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(and(eq(Table.taskId, taskId), ne(Table.variant, "history")));
  }

  async visitedStageIds(taskId: string, revision: number) {
    const stages = (await this.crmReaders()).stage.stageHistoryProjection(
      "retained_stages",
    );
    const states = this.readProjection("stage_links");
    const Stage = stages.records;
    const Table = states.records;
    await stages.track();
    await states.track({
      and: [{ column: "taskId", method: "eq", value: taskId }],
    });
    const visits = await this.readQueries
      .selectDistinct({ stageId: Stage.key })
      .from(Table)
      .innerJoin(Stage, eq(Stage.id, Table.stageId))
      .where(
        and(
          eq(Table.taskId, taskId),
          lte(Table.revision, revision),
          or(
            eq(Table.variant, "history"),
            inArray(Table.variant, ["current", "completed", "closed"]),
          ),
        ),
      );
    return visits.map(({ stageId }) => stageId);
  }
  protected async finishPendingEvent(
    id: string,
    onFinish: () => Promise<void>,
    beforeFinish?: (event: typeof Table.$inferSelect) => Promise<boolean>,
  ) {
    return this.owner().transaction(async () => {
      if (beforeFinish) {
        const crm = await this.crmReaders();
        const events = this.readProjection("finishing_events");
        const tasks = crm.task.readProjection("finishing_tasks");
        await events.track({
          and: [{ column: "id", method: "eq", value: id }],
        });
        await tasks.track();
        const task = this.readQueries
          .select({ id: events.records.taskId })
          .from(events.records)
          .where(eq(events.records.id, id));
        await this.readQueries
          .select({ id: tasks.records.id })
          .from(tasks.records)
          .where(inArray(tasks.records.id, task))
          .for("update");
        const event = await this.owner().lockPending(id);
        if (!event) {
          return true;
        }
        if (!(await beforeFinish(event))) {
          return false;
        }
      }
      const event = await this.owner().clearPending(id);
      if (event) {
        await onFinish();
      }
      return true;
    });
  }

  protected owner() {
    return this.repository as Repository;
  }

  appendHistory(data: typeof Table.$inferInsert) {
    return this.owner().appendHistory(data);
  }

  async stageStates(taskId: string): Promise<Record<string, TTaskStageState>> {
    const rows = await this.readStageStates(taskId);
    const states: Record<string, TTaskStageState> = Object.create(null);
    for (const row of rows) {
      if (row.variant !== "history") {
        states[row.key] = row.variant;
      }
    }
    return states;
  }

  async addStages(
    task: IStageStateTask,
    funnelId: string,
    keys: string[],
    required: Set<string> = new Set(),
  ) {
    const stages = await this.funnelStages(funnelId, keys);
    if (stages.length !== keys.length) {
      throw new Error(
        "Consistency error. Funnel stage keys must be unique and linked",
      );
    }
    const rows = stages.map(({ key, id }): typeof Table.$inferInsert => {
      let variant: TTaskStageState = "pending";
      if (key === task.stageId) {
        variant = "current";
      } else if (required.has(key)) {
        variant = "required";
      }
      return {
        taskId: task.id,
        stageId: id,
        variant,
        revision: task.revision,
        assignmentRevision: task.assignmentRevision,
        kind: "stage-state",
        status: "unknown",
        operationKey: key,
        operationDigest: "",
        detail: {},
      };
    });
    await this.owner().addStageStates(rows);
  }

  async retainedStages(
    taskId: string,
    configuredKeys: string[],
    closed: boolean,
  ) {
    const rows = await this.readRetainedStages(taskId, configuredKeys, closed);
    return rows.map(({ stage }) => ({
      ...stageSchema.parse({
        ...stage.configuration,
        id: stage.key,
        name: stage.name,
      }),
      archived: true,
    }));
  }

  async stateForTask(taskId: string, key: string) {
    const row = await this.readStateForTask(taskId, key);
    return row && { ...row, detail: { ...row.detail, stageId: key } };
  }

  async setStageState(
    task: IStageStateTask,
    key: string,
    variant: TTaskStageState,
  ) {
    const stages = (await this.crmReaders()).stage.readProjection(
      "available_stages",
    );
    await stages.track();
    const candidates = this.readQueries
      .select({ id: stages.records.id })
      .from(stages.records)
      .where(eq(stages.records.key, key));
    return this.owner().setStageState(
      task.id,
      sql`(${candidates})`,
      variant,
      task.revision,
      task.assignmentRevision,
    );
  }

  async recordStageVisit(task: IStageStateTask & { status: TTaskStatus }) {
    const stage = await this.stageForTask(task.id, task.stageId);
    await this.owner().insert({
      taskId: task.id,
      stageId: stage.id,
      status: task.status,
      revision: task.revision,
      assignmentRevision: task.assignmentRevision,
      variant: "history",
      kind: "stage-state",
      operationKey: randomUUID(),
      operationDigest: "",
      detail: {},
    });
  }

  setPending(id: string, pending: boolean) {
    return this.owner().setPending(id, pending);
  }
}
