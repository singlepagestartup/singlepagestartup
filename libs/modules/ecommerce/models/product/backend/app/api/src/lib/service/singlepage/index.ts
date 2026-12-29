import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/models/product/backend/repository/database";
import { Repository } from "../../repository";
import { ProductDI } from "../../di";
import { Service as AttributeKeyService } from "@sps/ecommerce/models/attribute-key/backend/app/api/src/lib/service";
import { Service as FindByIdPopulateService } from "../startup/find-by-id/populate";
import type {
  IExecuteProps as IFindByIdPopulateExecuteProps,
  IResult as IFindByIdPopulateResult,
} from "./find-by-id/populate";

@injectable()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  offerLockProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  constructor(
    @inject(DI.IRepository) repository: Repository,
    @inject(ProductDI.IAttributeKeysService)
    private readonly attributeKey: AttributeKeyService,
  ) {
    super(repository);
  }

  async findByIdPopulate(
    props: IFindByIdPopulateExecuteProps,
  ): Promise<IFindByIdPopulateResult> {
    return new FindByIdPopulateService({
      // Populate runs under the caller’s mandatory record scope. Active CRUD
      // detail reads rely on their own GET middleware instead of this scope.
      findById: async ({ id }) => {
        const [product] = await this.find({
          params: {
            filters: { and: [{ column: "id", method: "eq", value: id }] },
            limit: 1,
          },
        });
        return product ?? null;
      },
      productsToAttributes: this.module.productsToAttributes,
      attribute: this.module.attribute,
      attributeKeysToAttributes:
        this.attributeKey.module.attributeKeysToAttributes,
      attributeKey: this.attributeKey,
      attributesToBillingModuleCurrencies:
        this.module.attribute.module.attributesToBillingModuleCurrencies,
      productsToFileStorageModuleFiles:
        this.module.productsToFileStorageModuleFiles,
      currency: this.modules.billing.currency,
      file: this.modules.fileStorage.file,
    }).execute(props);
  }
}
