import "reflect-metadata";
import { inject, injectable } from "inversify";
import {
  FindAction,
  PopulateAction,
  createPopulateRegistry,
  type IPopulateBranch,
  type IPopulateLink,
  CountAction,
  FindByIdAction,
  CreateAction,
  UpdateAction,
  DeleteAction,
  DumpAction,
  SeedAction,
  FindOrCreateAction,
} from "./actions";
import { withConsistencySnapshot } from "../../repository/database/context";
import { DI } from "../../di/constants";
import { type IRepository } from "../../repository/interface";
import { IService } from "../interface";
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
    this.repository = repository;
  }

  protected get appAssembly(): IAppAssembly {
    return this[serviceAppAssembly] ?? defaultAppAssembly;
  }

  withRepository(repository: IRepository, assembly = this.appAssembly): this {
    const scoped: this = Object.assign(
      Object.create(Object.getPrototypeOf(this)),
      this,
      {
        repository,
      },
    );
    scoped[serviceAppAssembly] = assembly;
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
    }
  }

  describe() {
    return this.repository.describe?.();
  }

  async find(props?: FindServiceProps): Promise<DTO[]> {
    const action = new FindAction(this.repository);
    return action.execute(props);
  }

  /** Only needed when both endpoints reference the same table. */
  readonly populateParentKey?: keyof DTO & string;

  protected populateTarget(
    sourceKey: keyof DTO & string,
    service: IPopulateLink["service"],
    matches?: IPopulateLink["matches"],
  ): IPopulateLink {
    return {
      field: sourceKey.replace(/Id$/, ""),
      sourceKey,
      targetKey: "id",
      many: false,
      service,
      matches,
    };
  }

  populateLinks(): IPopulateLink[] {
    return this.appAssembly.getOrCreate(createPopulateRegistry).links(this);
  }

  readPopulateRows(props: FindServiceProps) {
    return this.find(props);
  }

  async populate<Fields extends object = Record<string, unknown>>(
    props: FindServiceProps = {},
    branch?: IPopulateBranch,
  ): Promise<(DTO & Fields)[]> {
    return withConsistencySnapshot(async () => {
      const rows = await new PopulateAction().execute(this, props, branch);
      return rows as (DTO & Fields)[];
    });
  }

  async count(props?: FindServiceProps): Promise<number> {
    const action = new CountAction(this.repository);
    return action.execute(props);
  }

  async findById(props: { id: string }): Promise<DTO | null> {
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

  async delete(props: { id: string }): Promise<DTO> {
    const action = new DeleteAction(this.repository);
    return action.execute(props);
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
