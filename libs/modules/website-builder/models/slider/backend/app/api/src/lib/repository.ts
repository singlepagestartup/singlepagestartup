import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { WidgetRepository } from "@sps/website-builder/backend/app/api/src/lib/widget-repository";
import { Table } from "@sps/website-builder/models/slider/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends WidgetRepository<typeof Table> {}
