import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  registerRecordEndpoint,
} from "@sps/shared-backend-api";
import { Table as Topic } from "@sps/notification/models/topic/backend/repository/database";
import { Table } from "@sps/rbac/relations/subjects-to-notification-module-topics/backend/repository/database";

registerRecordEndpoint(Table, Table.notificationModuleTopicId, Topic);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {}
