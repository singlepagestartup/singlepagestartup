import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as FileStorageModuleFile } from "@sps/file-storage/models/file/backend/repository/database";

export const moduleName = "rc";
export const table = "subject_to_file_storage_file";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    id: pgCore.uuid("id").primaryKey().defaultRandom(),
    createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
    updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
    variant: pgCore
      .text("variant", { enum: ["owner"] })
      .notNull()
      .default("owner"),
    orderIndex: pgCore.integer("order_index").notNull().default(0),
    className: pgCore.text("class_name"),
    subjectId: pgCore
      .uuid("subject_id")
      .notNull()
      .references(() => Subject.id, { onDelete: "cascade" }),
    fileStorageModuleFileId: pgCore
      .uuid("file_storage_file_id")
      .notNull()
      .references(() => FileStorageModuleFile.id, { onDelete: "cascade" }),
  },
  (row) => [
    pgCore.uniqueIndex("rc_private_file_owner").on(row.fileStorageModuleFileId),
    pgCore.index("rc_subject_private_files").on(row.subjectId),
    pgCore.check(
      "rc_private_file_owner_variant",
      sql`${row.variant} = 'owner'`,
    ),
  ],
);
