import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "subject_to_file_storage_file";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore
      .index("rc_file_subjects")
      .on(row.fileStorageModuleFileId, row.variant),
    pgCore.index("rc_subject_private_files").on(row.subjectId),
  ],
);
