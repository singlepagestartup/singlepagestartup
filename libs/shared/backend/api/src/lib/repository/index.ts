export {
  type IRepository,
  type IRestoreRecord,
  type IDestroyRecord,
  type IDestroyResult,
  type IResourceDescription,
} from "./interface";
export {
  activeRecord,
  registerRecordEndpoint,
  registerRecordOwner,
  registerModuleEndpoint,
} from "./database/visibility";
export { Database as DatabaseRepository } from "./database";
export { wouldExposeContents } from "./database/placement";
