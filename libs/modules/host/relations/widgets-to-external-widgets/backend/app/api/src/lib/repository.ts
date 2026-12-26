import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  registerModuleEndpoint,
} from "@sps/shared-backend-api";
import { Table } from "@sps/host/relations/widgets-to-external-widgets/backend/repository/database";

registerModuleEndpoint(
  Table,
  Table.externalWidgetId,
  "externalModule",
  "widget",
);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {}
