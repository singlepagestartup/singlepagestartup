import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  registerRecordEndpoint,
} from "@sps/shared-backend-api";
import { Table } from "@sps/rbac/relations/roles-to-ecommerce-module-products/backend/repository/database";

registerRecordEndpoint(Table, Table.ecommerceModuleProductId, Product);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {}
