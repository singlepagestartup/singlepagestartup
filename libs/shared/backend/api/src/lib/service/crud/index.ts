import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  FindAction,
  CountAction,
  FindByIdAction,
  CreateAction,
  UpdateAction,
  DeleteAction,
  DumpAction,
  SeedAction,
  FindOrCreateAction,
} from "./actions";
import { DI } from "../../di/constants";
import {
  maintenanceDelete,
  lifecyclePolicy,
  type IRepository,
  type IRestoreRecord,
  type IDestroyRecord,
  type IDestroyResult,
} from "../../repository/interface";
import type { IDeleteRecord, IService } from "../interface";
import {
  deleteCascade,
  replaceCascadeChildren,
  registerCascadeService,
  restoreCascade,
  supportsCascade,
} from "../cascade";
import { FindServiceProps } from "../../services/interfaces";
import { IDumpResult, ISeedResult } from "../../configuration";
import { ContentfulStatusCode } from "hono/utils/http-status";
import {
  bindServiceAppAssembly,
  defaultAppAssembly,
  type IAppAssembly,
} from "../../app/bootstrap";

const serviceAppAssembly = Symbol("serviceAppAssembly");

@injectable()
export class Service<
  DTO extends Record<string, unknown>,
> implements IService<DTO> {
  repository: IRepository;
  private [serviceAppAssembly]?: IAppAssembly;

  constructor(@inject(DI.IRepository) repository: IRepository) {
    this.repository = this.bindPolicy(repository);
  }

  protected async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    _record: DTO,
  ): Promise<void> {}

  // Validate the locked row in the same transaction, including during seed.
  private bindPolicy(repository: IRepository): IRepository {
    if (
      this.beforeLifecycleChange === Service.prototype.beforeLifecycleChange
    ) {
      return repository;
    }
    const scoped: IRepository = repository[lifecyclePolicy]
      ? Object.assign(
          Object.create(Object.getPrototypeOf(repository)),
          repository,
        )
      : repository;
    scoped[lifecyclePolicy] = (action, record) =>
      this.beforeLifecycleChange(action, record as DTO);
    return scoped;
  }

  protected async purgeForMaintenance(id: string): Promise<void> {
    const remove = this.repository[maintenanceDelete];
    if (!remove)
      throw new Error("Configuration error. Maintenance removal unavailable");
    await remove.call(this.repository, id);
  }

  protected get appAssembly(): IAppAssembly {
    return this[serviceAppAssembly] ?? defaultAppAssembly;
  }

  private scopeRepository(repository: IRepository, assembly: IAppAssembly) {
    if (!repository || !("appAssembly" in repository)) {
      return repository;
    }
    // A service override can supply a repository constructed outside Inversify.
    repository.appAssembly ??= assembly;
    if (repository.appAssembly === assembly) {
      return repository;
    }
    return Object.assign(
      Object.create(Object.getPrototypeOf(repository)),
      repository,
      { appAssembly: assembly },
    ) as IRepository;
  }

  withRepository(repository: IRepository, assembly = this.appAssembly): this {
    const scoped: this = Object.assign(
      Object.create(Object.getPrototypeOf(this)),
      this,
      {
        repository: this.scopeRepository(repository, assembly),
      },
    );
    scoped[serviceAppAssembly] = assembly;
    scoped.repository = scoped.bindPolicy(scoped.repository);
    return scoped;
  }

  withAppAssembly(assembly: IAppAssembly): this {
    const previous = this[serviceAppAssembly];
    if (previous && previous !== assembly) {
      return this.withRepository(this.repository, assembly);
    }
    this[bindServiceAppAssembly](assembly);
    return this;
  }

  [bindServiceAppAssembly](assembly: IAppAssembly): void {
    const previous = this[serviceAppAssembly];
    if (previous && previous !== assembly) {
      throw new Error(
        "A service instance already belongs to another API assembly",
      );
    }
    if (!previous) {
      this[serviceAppAssembly] = assembly;
      this.repository = this.scopeRepository(this.repository, assembly);
      registerCascadeService(assembly, this, this.repository);
    }
  }

  describe() {
    return this.repository.describe?.();
  }

  async find(props?: FindServiceProps): Promise<DTO[]> {
    const action = new FindAction(this.repository);
    return action.execute(props);
  }

  async count(props?: FindServiceProps): Promise<number> {
    const action = new CountAction(this.repository);
    return action.execute(props);
  }

  async findById(props: {
    id: string;
    params?: { deleted?: "only" };
  }): Promise<DTO | null> {
    const action = new FindByIdAction(this.repository);
    return action.execute(props);
  }

  protected insert(data: Record<string, unknown>): Promise<DTO> {
    return this.repository.insert(data);
  }

  async create(props: { data: any }): Promise<DTO> {
    const action = new CreateAction({ insert: (data) => this.insert(data) });
    return action.execute(props);
  }

  async findOrCreate(props: {
    data: any;
  }): Promise<{ entity: DTO; statusCode: ContentfulStatusCode }> {
    const action = new FindOrCreateAction({
      find: (query) => this.repository.find(query),
      insert: (data) => this.insert(data),
    });
    return action.execute(props);
  }

  protected async deleteCascadeChildren(id: string): Promise<void> {
    await replaceCascadeChildren(this.appAssembly, this.repository, id);
  }

  supportsCascade(): boolean {
    return supportsCascade(this.appAssembly, this.repository);
  }

  async delete(props: IDeleteRecord): Promise<DTO> {
    const action = new DeleteAction(this.repository);
    if (props.cascade === true) {
      return deleteCascade(this.appAssembly, this.repository, props.id, () =>
        action.execute({ id: props.id }),
      );
    }
    return action.execute(props);
  }

  async restore(props: IRestoreRecord): Promise<DTO> {
    return restoreCascade(this.appAssembly, this.repository, props, () =>
      this.repository.restore(props),
    );
  }

  async destroy(props: IDestroyRecord): Promise<IDestroyResult> {
    return this.repository.destroy(props);
  }

  async update(props: { id: string; data: Partial<DTO> }): Promise<DTO | null> {
    const action = new UpdateAction(this.repository);
    return action.execute(props);
  }

  async dump(): Promise<IDumpResult> {
    const action = new DumpAction(this.repository);
    return action.execute();
  }

  async seed(props?: { seeds: ISeedResult[] }): Promise<ISeedResult> {
    const action = new SeedAction(this.repository);
    return action.execute(props);
  }
}
