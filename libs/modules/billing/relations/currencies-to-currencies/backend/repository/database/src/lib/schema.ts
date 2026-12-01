import { Table as Observation } from "./observation";
import { Table as Schedule } from "./schedule";

export { Table, table, moduleName } from "./pair";

// Each table has its own existing Drizzle journal and shares the relation's SDK topic.
export const captureTables = [Schedule, Observation];
