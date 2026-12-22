import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import type { IAppAssembly } from "@sps/shared-backend-api";
import {
  createTaskEvents as createParentTaskEvents,
  Service as ParentService,
} from "../../../singlepage/crm/task/stages";

@injectable()
@injectFromBase()
export class Service extends ParentService {}

export function createTaskEvents(assembly: IAppAssembly) {
  return createParentTaskEvents(assembly, Service);
}
