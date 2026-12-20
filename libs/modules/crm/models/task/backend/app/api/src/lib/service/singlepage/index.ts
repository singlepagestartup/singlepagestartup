import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import type { IModel, IAdminRecord } from "@sps/crm/models/task/sdk/model";
import { AdministrativeRecords } from "../startup/admin-records";

type TTask = { [K in keyof IModel]: IModel[K] };
type TFind = Parameters<CRUDService<TTask>["find"]>[0];

interface ITaskReader {
  find(props?: TFind): Promise<TTask[]>;
  findAdminRecords(props?: TFind): Promise<IAdminRecord[]>;
  count(props?: Parameters<CRUDService<TTask>["count"]>[0]): Promise<number>;
  findById(input: { id: string }): Promise<TTask | null>;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<TTask> {
  private reader?: ITaskReader;

  configureReader(reader: ITaskReader) {
    this.reader = reader;
  }

  administrativeTaskRecords() {
    return new AdministrativeRecords(this).withAppAssembly(this.appAssembly);
  }

  private get projection() {
    if (!this.reader)
      throw new Error("Configuration error. Task reader is unavailable");
    return this.reader;
  }

  override find(props?: TFind) {
    return this.projection.find(props);
  }
  findAdminRecords(props?: TFind) {
    return this.projection.findAdminRecords(props);
  }
  override count(props?: Parameters<CRUDService<TTask>["count"]>[0]) {
    return this.projection.count(props);
  }
  override findById(input: { id: string }) {
    return this.projection.findById(input);
  }

  override async create(): Promise<never> {
    throw new Error("Forbidden error. Use open to create a task");
  }

  override async findOrCreate(): Promise<never> {
    throw new Error("Forbidden error. Use open to create a task");
  }

  override async update(): Promise<never> {
    throw new Error("Forbidden error. Use task commands to change a task");
  }

  override async delete(): Promise<never> {
    throw new Error("Forbidden error. Close a task to retain its history");
  }
}
