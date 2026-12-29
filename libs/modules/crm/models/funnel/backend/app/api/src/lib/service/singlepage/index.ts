import { randomUUID } from "node:crypto";
import { v5 as stageUuid } from "uuid";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  ne,
  notLike,
  or,
  sql,
} from "drizzle-orm";
import { STORE_EMPLOYEE_TRAINING_KEY_PREFIX } from "@sps/crm/models/task/sdk/model";
import "reflect-metadata";
import { isDeepStrictEqual } from "node:util";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/crm/models/funnel/backend/repository/database";
import {
  stageSchema,
  funnelDefinitionSchema,
  funnelBindingsSchema,
  funnelKindSchema,
  serviceFunnelAssignee,
  hasOngoingChat,
  funnelEditCommandSchema,
  linearFunnelDefinition,
  saveFunnelSchema,
  type IFunnelBindings,
  type IFunnelDefinition,
  type IFunnelStage,
  type TFunnelEditCommand,
  type IFunnelConfiguration as IFunnel,
  type ISaveFunnel,
} from "@sps/crm/models/funnel/sdk/model";
import { createModule } from "../module";
import type { Repository } from "../../repository";
import {
  enterStage,
  nextTimer,
} from "@sps/crm/models/task/backend/app/api/src/lib/service/singlepage/utils";
import { validateFunnelDefinition, validateFunnelMetadata } from "./utils";

interface IStageRemoval {
  onMigrated?: (taskId: string, stage: IFunnelStage) => Promise<void>;
  stageId: string;
  targetStageId?: string;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  private async crmReaders() {
    const { createServices } =
      await import("@sps/crm/backend/app/api/src/lib/services");
    return this.appAssembly.getOrCreate(createServices);
  }

  async hasStageAssignments(id: string) {
    const crm = await this.crmReaders();
    const funnelStageSource =
      crm.funnelsToStages.assignmentReferences("funnel_funnelstage");
    const FunnelStage = funnelStageSource.records;
    const taskStageSource =
      crm.tasksToStages.assignmentReferences("funnel_taskstage");
    const TaskStage = taskStageSource.records;
    const db = this.readQueries;
    // Deleting a stage must preserve historical assignments as well.
    await funnelStageSource.track({
      and: [{ column: "stageId", method: "eq", value: id }],
    });
    await taskStageSource.track({
      and: [{ column: "stageId", method: "eq", value: id }],
    });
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
    return Boolean(linked || used);
  }

  async hasPrimaryTask(id: string) {
    const crm = await this.crmReaders();
    const funnelTaskSource =
      crm.funnelsToTasks.assignmentReferences("funnel_funneltask");
    const FunnelTask = funnelTaskSource.records;
    await funnelTaskSource.track({
      and: [{ column: "funnelId", method: "eq", value: id }],
    });
    const [assigned] = await this.readQueries
      .select({ id: FunnelTask.id })
      .from(FunnelTask)
      .where(
        and(eq(FunnelTask.funnelId, id), eq(FunnelTask.variant, "primary")),
      )
      .limit(1);
    return Boolean(assigned);
  }

  async funnelIds(stageId: string) {
    const crm = await this.crmReaders();
    const funnelStageSource =
      crm.funnelsToStages.readProjection("funnel_funnelstage");
    const FunnelStage = funnelStageSource.records;
    await funnelStageSource.track({
      and: [{ column: "stageId", method: "eq", value: stageId }],
    });
    const rows = await this.readQueries
      .select({ id: FunnelStage.funnelId })
      .from(FunnelStage)
      .where(eq(FunnelStage.stageId, stageId));
    return rows.map((row) => row.id);
  }

  async configurations(
    rows: (typeof Table.$inferSelect)[],
  ): Promise<IFunnel[]> {
    if (!rows.length) {
      return [];
    }
    const ids = rows.map(({ id }) => id);
    const crm = await this.crmReaders();
    const tableSource = this.readProjection("funnel_table");
    const funnelRows = tableSource.records;
    const funnelStageSource =
      crm.funnelsToStages.readProjection("funnel_funnelstage");
    const FunnelStage = funnelStageSource.records;
    const stageSource = crm.stage.stageHistoryProjection("funnel_stage");
    const Stage = stageSource.records;
    await tableSource.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    await Promise.all([
      funnelStageSource.track({
        and: [{ column: "funnelId", method: "inArray", value: ids }],
      }),
      stageSource.track(),
    ]);
    const orderedStages = this.readQueries
      .select({
        value: sql`coalesce(jsonb_agg(${Stage.configuration} || jsonb_build_object('id',${Stage.key},'name',${Stage.name}) order by ${FunnelStage.position}, ${FunnelStage.id}),'[]'::jsonb)`,
      })
      .from(FunnelStage)
      .innerJoin(Stage, eq(Stage.id, FunnelStage.stageId))
      .where(eq(FunnelStage.funnelId, funnelRows.id));
    const records = await this.readQueries
      .select({
        row: funnelRows._.selectedFields,
        stages: sql<IFunnelStage[]>`${orderedStages}`,
      })
      .from(funnelRows)
      .where(inArray(funnelRows.id, ids));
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

  async rebindOpenStageStates(funnelId: string, taskId?: string) {
    const crm = await this.crmReaders();
    const funnelTaskSource =
      crm.funnelsToTasks.readProjection("funnel_funneltask");
    const FunnelTask = funnelTaskSource.records;
    const taskSource = crm.task.reconciliationProjection("funnel_task");
    const Task = taskSource.records;
    const funnelStageSource =
      crm.funnelsToStages.readProjection("funnel_funnelstage");
    const FunnelStage = funnelStageSource.records;
    const stageSource = crm.stage.stageHistoryProjection("funnel_stage");
    const Stage = stageSource.records;
    await funnelTaskSource.track({
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    await taskSource.track();
    await funnelStageSource.track({
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    await stageSource.track();
    const linked = this.readQueries
      .select({
        taskId: FunnelTask.taskId,
        stageId: FunnelStage.stageId,
        key: Stage.key,
      })
      .from(FunnelTask)
      .innerJoin(Task, eq(Task.id, FunnelTask.taskId))
      .innerJoin(FunnelStage, eq(FunnelStage.funnelId, FunnelTask.funnelId))
      .innerJoin(Stage, eq(Stage.id, FunnelStage.stageId))
      .where(
        and(
          eq(FunnelTask.funnelId, funnelId),
          eq(FunnelTask.variant, "primary"),
          taskId ? eq(FunnelTask.taskId, taskId) : undefined,
          ne(Task.status, "closed"),
        ),
      )
      .as("linked");
    await this.module.tasksToStages.rebindOpenStageStates(linked);
  }

  async replaceStageLinks(funnelId: string, definition: IFunnelDefinition) {
    const crm = await this.crmReaders();
    const funnelStageSource =
      crm.funnelsToStages.readProjection("funnel_funnelstage");
    const FunnelStage = funnelStageSource.records;
    const stageSource = crm.stage.stageHistoryProjection("funnel_stage");
    const Stage = stageSource.records;
    await funnelStageSource.track({
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    await stageSource.track();
    const linked = await this.readQueries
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
      .where(eq(FunnelStage.funnelId, funnelId));
    const existingByKey = new Map(linked.map((stage) => [stage.key, stage]));
    const retainedKeys = new Set(definition.stages.map((stage) => stage.id));
    const removedLinks = linked
      .filter((link) => !retainedKeys.has(link.key))
      .map((link) => link.linkId);
    await crm.funnelsToStages.unlinkStages(removedLinks);
    const stageRows = definition.stages.map(
      ({ id: key, name, ...configuration }) => ({
        id: existingByKey.get(key)?.id ?? stageUuid(key, funnelId),
        key,
        name,
        configuration,
      }),
    );
    const allLinks = crm.funnelsToStages.assignmentReferences(
      "shared_stage_references",
    );
    // An archived link can still be restored to this shared stage.
    await allLinks.track({
      and: [
        {
          column: "stageId",
          method: "inArray",
          value: stageRows.map(({ id }) => id),
        },
      ],
    });
    const elsewhere = await this.readQueries
      .select({ id: allLinks.records.stageId })
      .from(allLinks.records)
      .where(
        and(
          or(
            ne(allLinks.records.funnelId, funnelId),
            isNotNull(allLinks.records.deletedAt),
          ),
          inArray(
            allLinks.records.stageId,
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
      await crm.stage.saveFunnelStage(stage);
    }
    const newLinks: { funnelId: string; stageId: string; position: number }[] =
      [];
    for (const [position, stage] of stageRows.entries()) {
      const link = existingByKey.get(stage.key);
      if (!link) {
        newLinks.push({ funnelId, stageId: stage.id, position });
      } else if (link.position !== position || link.id !== stage.id) {
        await crm.funnelsToStages.repositionStage(
          link.linkId,
          stage.id,
          position,
        );
      }
    }
    if (newLinks.length) {
      await crm.funnelsToStages.linkStages(newLinks);
    }
  }

  async occupiedStages(funnelId: string) {
    const crm = await this.crmReaders();
    const taskSource = crm.task.reconciliationProjection("funnel_task");
    const Task = taskSource.records;
    const funnelTaskSource =
      crm.funnelsToTasks.readProjection("funnel_funneltask");
    const FunnelTask = funnelTaskSource.records;
    await taskSource.track();
    await funnelTaskSource.track({
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    return this.readQueries
      .selectDistinct({ stageId: Task.stageId })
      .from(Task)
      .innerJoin(FunnelTask, eq(FunnelTask.taskId, Task.id))
      .where(
        and(
          eq(FunnelTask.funnelId, funnelId),
          eq(FunnelTask.variant, "primary"),
          ne(Task.status, "closed"),
          notLike(Task.openingKey, `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`),
        ),
      );
  }

  async stagesForTaskReconciliation(funnelId: string, stageIds: string[]) {
    const crm = await this.crmReaders();
    const funnelTaskSource =
      crm.funnelsToTasks.readProjection("funnel_funneltask");
    const FunnelTask = funnelTaskSource.records;
    const taskSource = crm.task.reconciliationProjection("funnel_task");
    const Task = taskSource.records;
    await funnelTaskSource.track({
      and: [{ column: "funnelId", method: "eq", value: funnelId }],
    });
    await taskSource.track();
    const assigned = this.readQueries
      .select({ id: FunnelTask.taskId })
      .from(FunnelTask)
      .where(
        and(
          eq(FunnelTask.funnelId, funnelId),
          eq(FunnelTask.variant, "primary"),
        ),
      );
    // Only the tasks are locked. Their relation is a filter, in the same statement.
    const rows = await this.readQueries
      .select()
      .from(Task)
      .where(
        and(
          inArray(Task.id, assigned),
          ne(Task.status, "closed"),
          notLike(Task.openingKey, `${STORE_EMPLOYEE_TRAINING_KEY_PREFIX}%`),
          inArray(Task.stageId, stageIds),
        ),
      )
      .orderBy(asc(Task.id))
      .for("update");
    return rows.map((task) => ({ task }));
  }

  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (action === "delete" && (await this.hasPrimaryTask(record.id))) {
      throw new Error(
        "Conflict error. The executing funnel must remain attached",
      );
    }
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  private owner() {
    return this.repository as Repository;
  }

  async findByIdConfiguration(input: { id: string }) {
    const row = await super.findById(input);
    const [funnel] = await this.configurations(row ? [row] : []);
    return funnel ?? null;
  }

  async lock(funnelId: string, mode: "share" | "update") {
    const locked = await this.owner().lock(funnelId, mode);
    if (!locked) {
      throw new Error("Not Found error. Funnel does not exist");
    }
  }

  runtime<T extends IFunnel>(stored: T) {
    const parsed = funnelDefinitionSchema.safeParse(stored.definition);
    if (!parsed.success) {
      return undefined;
    }
    try {
      validateFunnelDefinition(parsed.data, stored.kind);
    } catch {
      return undefined;
    }
    return { ...stored, definition: parsed.data, funnelId: stored.id };
  }

  async editLinkedStage<T>(
    stageId: string,
    edit: (linked: boolean) => Promise<T>,
  ) {
    const ids = await this.funnelIds(stageId);
    return this.editStages(ids, () => edit(ids.length > 0));
  }

  async editStages<T>(funnelIds: string[], edit: () => Promise<T>): Promise<T> {
    const owner = this.owner();
    return owner.transaction(async () => {
      const configurations: IFunnel[] = [];
      for (const id of [...new Set(funnelIds)].sort()) {
        const row = await owner.lockById(id);
        if (!row) {
          throw new Error("Not Found error. Funnel does not exist");
        }
        configurations.push(await this.get(id));
      }
      const result = await edit();
      for (const before of configurations) {
        const after = await this.get(before.id);
        await this.rebindOpenStageStates(before.id);
        if (
          isDeepStrictEqual(before.definition.stages, after.definition.stages)
        ) {
          continue;
        }
        validateFunnelDefinition(
          funnelDefinitionSchema.parse(after.definition),
          after.kind,
        );
        if (
          before.definition.stages.length > 0 &&
          before.kind === "individual-service" &&
          serviceFunnelAssignee(before.definition) !==
            serviceFunnelAssignee(after.definition)
        ) {
          throw new Error(
            "Validation error. Change the service employee in the store's funnel settings",
          );
        }
        const now = new Date();
        await this.reconcileTasks(before, after.definition, now);
        await owner.bumpRevision(before.id, now);
      }
      return result;
    });
  }

  lockTask(taskId: string) {
    return this.module.funnelsToTasks.lockTask(taskId);
  }

  async linkTask(funnelId: string, taskId: string) {
    const { entity } = await this.module.funnelsToTasks.attach({
      data: { funnelId, taskId },
    });
    return entity;
  }

  async replaceTaskPrimaryFunnel(input: {
    taskId: string;
    fromId: string;
    toId: string;
    revision: number;
    assignmentRevision: number;
  }) {
    const { taskId, fromId, toId, revision, assignmentRevision } = input;
    await this.module.funnelsToTasks.replacePrimaryFunnel(taskId, fromId, toId);
    await this.rebindOpenStageStates(toId, taskId);
    const crm = await this.crmReaders();
    await crm.task.reviseTask(taskId, {
      revision,
      assignmentRevision,
      updatedAt: new Date(),
    });
  }

  async get(id: string) {
    const stored = await this.findByIdConfiguration({ id });
    if (!stored) throw new Error("Not Found error. Funnel does not exist");
    return stored;
  }

  async current(id: string) {
    const funnel = this.runtime(await this.get(id));
    if (!funnel)
      throw new Error(
        "Conflict error. Save a valid configuration before using the funnel",
      );
    return funnel;
  }

  assertApplicable(bindings: IFunnelBindings, input: { formId?: string }) {
    if (
      bindings.formIds.length &&
      !(input.formId && bindings.formIds.includes(input.formId))
    ) {
      throw new Error("Conflict error. The funnel does not apply to this form");
    }
  }

  private async validateBindings(bindings: IFunnelBindings) {
    for (const id of new Set(bindings.formIds)) {
      const form = await this.module.form.findById({ id });
      if (!form) {
        throw new Error("Not Found error. Funnel form does not exist");
      }
    }
  }

  private async validateConfiguration(
    data: ReturnType<typeof saveFunnelSchema.parse>,
    validateStageAssignments?: (definition: IFunnelDefinition) => Promise<void>,
  ) {
    validateFunnelDefinition(data.definition, data.kind);
    if (validateStageAssignments) {
      await validateStageAssignments(data.definition);
    }
    await this.validateBindings(data.bindings);
  }

  private async reconcileTasks(
    current: IFunnel,
    definition: IFunnelDefinition,
    now: Date,
    removal?: IStageRemoval,
  ) {
    const previousStages = new Map(
      current.definition.stages.map((stage) => [stage.id, stage]),
    );
    const stages = new Map(
      definition.stages
        .filter((stage) => !stage.archived)
        .map((stage) => [stage.id, stage]),
    );
    const occupied = await this.occupiedStages(current.id);
    if (
      occupied.length &&
      current.kind === "individual-service" &&
      serviceFunnelAssignee(current.definition) !==
        serviceFunnelAssignee(definition)
    ) {
      throw new Error(
        "Conflict error. Close open service orders before changing the funnel employee",
      );
    }
    if (
      occupied.length &&
      hasOngoingChat(current.definition) !== hasOngoingChat(definition)
    ) {
      throw new Error(
        "Conflict error. Close open service orders before changing the ongoing chat setting",
      );
    }
    for (const { stageId } of occupied) {
      if (
        !stages.has(stageId) &&
        !(removal?.stageId === stageId && removal.targetStageId)
      ) {
        const name = previousStages.get(stageId)?.name ?? stageId;
        throw new Error(
          `Conflict error. Move or close open tasks in "${name}" before removing the stage`,
        );
      }
    }

    const sharedWorkChanged =
      current.definition.maintenanceSourceId !== definition.maintenanceSourceId;
    const changedStages = new Set(
      [...stages.values()]
        .filter((stage) => {
          const previous = previousStages.get(stage.id);
          // A stage's display name has no effect on assignments or timers.
          return !isDeepStrictEqual(stage, { ...previous, name: stage.name });
        })
        .map((stage) => stage.id),
    );
    const activeKeys = [...stages.keys()];
    const added = activeKeys.filter(
      (key) => !previousStages.has(key) || previousStages.get(key)?.archived,
    );
    // A new entry stage applies to tasks opened after this configuration is saved.
    const addedToOpenTasks = added.filter(
      (key) =>
        current.kind !== "individual-service" ||
        key !== definition.initialStageId ||
        previousStages.has(key),
    );
    const previousKeys = [...previousStages.values()]
      .filter((stage) => !stage.archived && stages.has(stage.id))
      .map((stage) => stage.id);
    const reordered =
      current.kind === "individual-service" &&
      !isDeepStrictEqual(
        previousKeys,
        activeKeys.filter((key) => !added.includes(key)),
      );
    const affected = occupied.filter(
      ({ stageId }) =>
        stageId === removal?.stageId ||
        addedToOpenTasks.length > 0 ||
        reordered ||
        sharedWorkChanged ||
        changedStages.has(stageId),
    );
    if (!affected.length) {
      return;
    }

    const tasks = await this.stagesForTaskReconciliation(
      current.id,
      affected.map(({ stageId }) => stageId),
    );
    const taskService = (await this.crmReaders()).task;
    for (const { task } of tasks) {
      if (removal?.stageId === task.stageId && removal.targetStageId) {
        const progress = this.module.tasksToStages;
        const target = stages.get(removal.targetStageId)!;
        const required = new Set(addedToOpenTasks);
        if (!(await progress.stateForTask(task.id, target.id))) {
          required.add(target.id);
        }
        if (required.size) {
          await progress.addStages(task, current.id, [...required], required);
        }
        const revision = task.revision + 1;
        const assignmentRevision = task.assignmentRevision + 1;
        const moved = { ...task, revision, assignmentRevision };
        await progress.setStageState(moved, task.stageId, "closed");
        await progress.setStageState(moved, target.id, "current");
        const patch = enterStage(
          task.id,
          target,
          revision,
          assignmentRevision,
          now,
        );
        await taskService.reviseTask(task.id, {
          ...patch,
          revision,
          assignmentRevision,
          updatedAt: now,
        });
        const stage = await progress.stageForTask(task.id, target.id);
        const operationKey = `funnel-stage-removal:${current.id}:${current.revision}`;
        await progress.appendHistory({
          taskId: task.id,
          stageId: stage.id,
          status: patch.status,
          revision,
          assignmentRevision,
          actorKind: "manager",
          kind: "migrated",
          operationKey,
          operationDigest: operationKey,
          detail: {},
          externalCause: null,
        });
        await removal.onMigrated?.(task.id, target);
        continue;
      }
      if (addedToOpenTasks.length || reordered) {
        const progress = this.module.tasksToStages;
        if (addedToOpenTasks.length) {
          await progress.addStages(
            task,
            current.id,
            addedToOpenTasks,
            new Set(addedToOpenTasks),
          );
        }
        const states = await progress.stageStates(task.id);
        for (const key of addedToOpenTasks) {
          if (states[key] === "pending") {
            await progress.setStageState(task, key, "required");
          }
        }
        const earlier = activeKeys.slice(0, activeKeys.indexOf(task.stageId));
        const prerequisite = earlier.find((key) => {
          if (!states[key] || states[key] === "completed") {
            return false;
          }
          return addedToOpenTasks.includes(key) || reordered;
        });
        if (prerequisite) {
          const assignmentRevision = task.assignmentRevision + 1;
          const revision = task.revision + 1;
          const updated = { ...task, revision, assignmentRevision };
          await progress.setStageState(updated, task.stageId, "required");
          await progress.setStageState(updated, prerequisite, "current");
          const entered = enterStage(
            task.id,
            stages.get(prerequisite)!,
            revision,
            assignmentRevision,
            now,
          );
          await taskService.reviseTask(task.id, {
            ...entered,
            assignmentRevision,
            revision,
            updatedAt: now,
          });
          await progress.recordStageVisit({ ...updated, ...entered });
          continue;
        }
      }
      const stage = stages.get(task.stageId)!;
      const previous = previousStages.get(task.stageId);
      const workChanged = sharedWorkChanged;
      const executionChanged =
        workChanged ||
        !isDeepStrictEqual(stage, { ...previous, name: stage.name });
      const assignmentRevision =
        task.assigneeKind && executionChanged
          ? task.assignmentRevision + 1
          : task.assignmentRevision;
      const waitingChanged = !isDeepStrictEqual(
        previous?.waiting,
        stage.waiting,
      );
      if (
        !added.length &&
        assignmentRevision === task.assignmentRevision &&
        !waitingChanged
      ) {
        continue;
      }

      const revision = task.revision + 1;
      let waiting:
        | ReturnType<typeof enterStage>
        | ReturnType<typeof nextTimer>
        | undefined;
      if (
        stage.waiting &&
        task.waitingSince &&
        task.waitingRevision &&
        task.expectedEvent === stage.waiting.expectedEvent
      ) {
        const remindersSent =
          task.timer?.kind === "reminder"
            ? task.timer.number - 1
            : (previous?.waiting?.reminderSeconds.length ?? 0);
        waiting = nextTimer(
          task.id,
          stage,
          task.waitingSince,
          task.waitingRevision,
          assignmentRevision,
          remindersSent,
          now,
        );
      } else if (waitingChanged) {
        waiting = enterStage(task.id, stage, revision, assignmentRevision, now);
      }
      await taskService.reviseTask(task.id, {
        ...waiting,
        revision,
        assignmentRevision,
        updatedAt: now,
      });
    }
  }

  async save(
    input: ISaveFunnel,
    validateStageAssignments?: (definition: IFunnelDefinition) => Promise<void>,
    creationId?: string,
  ) {
    return this.persist(input, validateStageAssignments, undefined, creationId);
  }

  async edit(
    input: TFunnelEditCommand,
    _actorId: string,
    options: {
      onMigrated?: IStageRemoval["onMigrated"];
      validateStage?: (
        definition: IFunnelDefinition,
        previous: IFunnel,
      ) => Promise<void>;
    } = {},
  ) {
    const edit = funnelEditCommandSchema.parse(input);
    const { funnelId, expectedRevision } = edit.funnel;
    const owner = this.owner();
    return owner.transaction(async () => {
      await this.lock(funnelId, "update");
      const previous = await this.get(funnelId);
      if (previous.revision !== expectedRevision) {
        throw new Error("Conflict error. Reload the funnel before saving");
      }
      const bindings = previous.bindings;
      let name = previous.name;
      let definition = previous.definition;
      let removal: IStageRemoval | undefined;
      if (edit.kind === "save-funnel-settings") {
        const settings = edit.funnel;
        name = settings.name;

        definition = {
          ...definition,
          applicability: settings.applicability ?? definition.applicability,
          goal: settings.goal ?? definition.goal,
        };
        if (settings.serviceAssigneeId) {
          if (previous.kind !== "individual-service") {
            throw new Error(
              "Validation error. A funnel employee requires an individual service",
            );
          }
          definition.stages = definition.stages.map((stage) =>
            stage.archived
              ? stage
              : {
                  ...stage,
                  defaultAssigneeSubjectId: settings.serviceAssigneeId,
                },
          );
        }
        if (settings.maintenanceSourceId !== undefined) {
          definition.maintenanceSourceId =
            settings.maintenanceSourceId ?? undefined;
        }
      } else {
        definition = previous.definition;
        const stages = [...definition.stages];
        if (edit.kind === "save-funnel-stage") {
          const stage = edit.funnel.stage;
          const index = stages.findIndex(({ id }) => id === stage.id);
          if (index < 0) {
            stages.push(stage);
          } else {
            stages[index] = stage;
          }
        } else {
          const { stageId, targetStageId } = edit.funnel;
          const from = stages.findIndex(({ id }) => id === stageId);
          const to = stages.findIndex(({ id }) => id === targetStageId);
          if (from < 0 || (targetStageId !== undefined && to < 0)) {
            throw new Error(
              "Not Found error. The stage does not belong to this funnel",
            );
          }
          if (from === to) {
            throw new Error("Validation error. Select a different stage");
          }
          const [stage] = stages.splice(from, 1);
          if (edit.kind === "move-funnel-stage") {
            stages.splice(to, 0, stage);
          } else {
            if (
              targetStageId &&
              !stages.some(
                (entry) => entry.id === targetStageId && !entry.archived,
              )
            ) {
              throw new Error(
                "Validation error. Choose an active destination stage",
              );
            }
            if (!stages.some((entry) => !entry.archived)) {
              throw new Error(
                "Validation error. The funnel requires an active stage",
              );
            }
            removal = {
              stageId,
              targetStageId,
              onMigrated: options.onMigrated,
            };
          }
        }
        definition = { ...definition, stages };
      }
      const validate = options.validateStage;
      return this.persist(
        {
          funnelId,
          expectedRevision,
          kind: previous.kind,
          name,
          definition,
          bindings,
        },
        validate ? (next) => validate(next, previous) : undefined,
        removal,
      );
    });
  }

  private async persist(
    input: ISaveFunnel,
    validateStageAssignments?: (definition: IFunnelDefinition) => Promise<void>,
    removal?: IStageRemoval,
    creationId?: string,
  ) {
    const data = saveFunnelSchema.parse(input);
    if (data.kind === "individual-service") {
      data.definition = linearFunnelDefinition(data.definition);
    }
    const owner = this.owner();
    return owner.transaction(async () => {
      const configuration = {
        name: data.name,
        kind: data.kind,
        // Match JSONB's treatment of optional fields on internal service retries.
        definition: funnelDefinitionSchema.parse(
          JSON.parse(JSON.stringify(data.definition)),
        ),
        bindings: data.bindings,
      };
      const { stages, ...metadata } = configuration.definition;
      const now = new Date();

      if (!data.funnelId) {
        if (data.expectedRevision !== undefined) {
          throw new Error("Validation error. A new funnel has no revision");
        }

        const id = creationId;
        if (id) {
          await owner.lockCreation(id);
          const existing = await this.findByIdConfiguration({ id });
          if (existing) {
            const current = existing;
            if (!this.matches(current, configuration)) {
              throw new Error(
                "Conflict error. The creation key already belongs to another funnel configuration",
              );
            }
            return current;
          }
        }

        await this.validateConfiguration(data, validateStageAssignments);
        const row = await owner.createFunnel({
          ...configuration,
          definition: metadata,
          bindings: configuration.bindings,
          id,
        });
        await this.replaceStageLinks(row.id, configuration.definition);
        return this.get(row.id);
      }

      await this.lock(data.funnelId, "update");
      const stored = await this.findByIdConfiguration({ id: data.funnelId });
      if (!stored) {
        throw new Error("Not Found error. Funnel does not exist");
      }
      const current = stored;
      if (current.kind !== data.kind) {
        throw new Error("Validation error. An existing funnel keeps its kind");
      }
      if (data.expectedRevision === undefined) {
        throw new Error(
          "Validation error. Saving a funnel requires its current revision",
        );
      }
      const matches = this.matches(current, configuration);
      if (matches) {
        return current;
      }
      if (current.revision !== data.expectedRevision) {
        throw new Error("Conflict error. Reload the funnel before saving");
      }

      await this.validateConfiguration(data, validateStageAssignments);

      const row = await owner.replaceConfiguration(current.id, {
        ...configuration,
        definition: metadata,
        bindings: configuration.bindings,
        revision: current.revision + 1,
        updatedAt: now,
      });
      if (
        !isDeepStrictEqual(
          current.definition.stages,
          configuration.definition.stages,
        )
      ) {
        await this.replaceStageLinks(row.id, configuration.definition);
        await this.rebindOpenStageStates(row.id);
      }

      await this.reconcileTasks(
        current,
        configuration.definition,
        now,
        removal,
      );
      return this.get(row.id);
    });
  }

  private matches(
    funnel: IFunnel,
    configuration: Pick<IFunnel, "name" | "kind" | "definition" | "bindings">,
  ) {
    return (
      funnel.name === configuration.name &&
      funnel.kind === configuration.kind &&
      isDeepStrictEqual(funnel.definition, configuration.definition) &&
      isDeepStrictEqual(funnel.bindings.formIds, configuration.bindings.formIds)
    );
  }

  private recordDefinition(data: unknown) {
    if (typeof data === "object" && data && Object.hasOwn(data, "stages")) {
      throw new Error(
        "Validation error. Manage funnel stages through their relations or the funnel save command",
      );
    }
    return funnelDefinitionSchema.omit({ stages: true }).parse(data);
  }

  private recordData(data: typeof Table.$inferInsert) {
    const definition = this.recordDefinition(data.definition);
    const bindings = funnelBindingsSchema.parse(data.bindings);
    const kind = funnelKindSchema.parse(data.kind);
    const name = saveFunnelSchema.shape.name.parse(data.name);
    validateFunnelMetadata(definition, kind);
    return { ...data, definition, bindings, kind, name };
  }

  protected override async insert(data: typeof Table.$inferInsert) {
    const record = this.recordData(data);
    await this.validateBindings(record.bindings);
    return super.insert(record);
  }

  override findOrCreate(props: { data: typeof Table.$inferInsert }) {
    return super.findOrCreate({ data: this.recordData(props.data) });
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    const owner = this.owner();
    return owner.transaction(async () => {
      await this.lock(props.id, "update");
      const stored = await super.findById({ id: props.id });
      if (!stored) {
        return null;
      }
      if (props.data.kind !== undefined && props.data.kind !== stored.kind) {
        throw new Error("Validation error. An existing funnel keeps its kind");
      }
      const definition =
        props.data.definition === undefined
          ? stored.definition
          : this.recordDefinition(props.data.definition);
      const bindings =
        props.data.bindings === undefined
          ? stored.bindings
          : funnelBindingsSchema.parse(props.data.bindings);
      const name =
        props.data.name === undefined
          ? stored.name
          : saveFunnelSchema.shape.name.parse(props.data.name);
      const configurationChanged =
        name !== stored.name ||
        !isDeepStrictEqual(definition, stored.definition) ||
        !isDeepStrictEqual(bindings, stored.bindings);
      if (
        configurationChanged &&
        props.data.revision !== undefined &&
        props.data.revision !== stored.revision
      ) {
        throw new Error("Conflict error. Reload the funnel before saving");
      }
      let previous: IFunnel | undefined;
      let next: IFunnelDefinition | undefined;
      if (configurationChanged) {
        validateFunnelMetadata(definition, stored.kind);
        await this.validateBindings(funnelBindingsSchema.parse(bindings));
        previous = await this.get(props.id);
        next = {
          ...funnelDefinitionSchema.omit({ stages: true }).parse(definition),
          stages: previous.definition.stages,
        };
        if (next.stages.length) {
          validateFunnelDefinition(next, stored.kind);
        }
      }
      const row = await super.update({
        id: props.id,
        data: {
          ...props.data,
          name,
          definition,
          bindings,
          revision: stored.revision + (configurationChanged ? 1 : 0),
        },
      });
      if (previous && next?.stages.length) {
        await this.reconcileTasks(previous, next, new Date());
      }
      return row;
    });
  }
}
