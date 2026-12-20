import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { injectFromBase, injectable } from "inversify";
import { CRUDService, type FindServiceProps } from "@sps/shared-backend-api";
import { stageSchema } from "@sps/crm/models/funnel/sdk/model";
import type { TTaskStatus } from "@sps/crm/models/task/sdk/model";
import type {
  IModel,
  ITaskEventDetail,
  ITaskEventReferenceInput,
  TTaskStageState,
} from "@sps/crm/relations/tasks-to-stages/sdk/model";
import { Table } from "@sps/crm/relations/tasks-to-stages/backend/repository/database";
import type { Repository } from "../../repository";
import { AdministrativeRecords } from "../startup/admin-records";

interface IStageStateTask {
  id: string;
  stageId: string;
  revision: number;
  assignmentRevision: number;
}
type TTaskEvent = IModel & Record<string, unknown>;
type TEventInput = typeof Table.$inferInsert & ITaskEventReferenceInput;
interface ITaskEvents {
  find(props?: FindServiceProps): Promise<TTaskEvent[]>;
  count(props?: FindServiceProps): Promise<number>;
  findById(input: { id: string }): Promise<TTaskEvent | null>;
  append(input: TEventInput): Promise<unknown>;
}
@injectable()
@injectFromBase()
export class Service extends CRUDService<TTaskEvent> {
  override administrativeRecords() {
    return new AdministrativeRecords(this).withAppAssembly(this.appAssembly);
  }

  private projection?: ITaskEvents;
  configureEvents(events: ITaskEvents) {
    this.projection = events;
  }
  private get events() {
    if (!this.projection)
      throw new Error("Configuration error. Task event reader is unavailable");
    return this.projection;
  }
  protected owner() {
    return this.repository as Repository;
  }
  override find(props?: FindServiceProps) {
    return this.events.find(props);
  }
  override count(props?: FindServiceProps) {
    return this.events.count(props);
  }
  override findById(input: { id: string }) {
    return this.events.findById(input);
  }
  append(data: TEventInput) {
    return this.events.append(data);
  }

  async stageStates(taskId: string): Promise<Record<string, TTaskStageState>> {
    const rows = await this.owner().stageStates(taskId);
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
    const stages = await this.owner().funnelStages(funnelId, keys);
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
    const rows = await this.owner().retainedStages(
      taskId,
      configuredKeys,
      closed,
    );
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
    const row = await this.owner().stateForTask(taskId, key);
    return row && { ...row, detail: { ...row.detail, stageId: key } };
  }

  stageForTask(taskId: string, key: string) {
    return this.owner().stageForTask(taskId, key);
  }

  setStageState(task: IStageStateTask, key: string, variant: TTaskStageState) {
    return this.owner().setStageState(
      task.id,
      key,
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

  override async create(): Promise<never> {
    throw new Error(
      "Forbidden error. Task history is written by task commands",
    );
  }

  override async findOrCreate(): Promise<never> {
    throw new Error(
      "Forbidden error. Task history is written by task commands",
    );
  }

  override async update(): Promise<never> {
    throw new Error("Forbidden error. Task history is immutable");
  }

  override async delete(): Promise<never> {
    throw new Error("Forbidden error. Task history is immutable");
  }
}
