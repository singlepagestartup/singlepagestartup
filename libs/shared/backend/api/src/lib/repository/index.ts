export {
  type IRepository,
  type IReadProjection,
  type IRestoreRecord,
  type IDestroyRecord,
  type IDestroyResult,
  type IResourceDescription,
} from "./interface";
export {
  activeRecord,
  registerLinkScope,
  registerRecordEndpoint,
  registerModuleEndpoint,
} from "./database/visibility";
export { Database as DatabaseRepository } from "./database";
