import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  consistencyContext,
  currentCascadeMemberId,
  recordReadRequired,
  recordReadScope,
  trackRepositoryRead,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  publicationImageDirectory,
  publicationDownloadDirectory,
  publicationVideoDirectory,
  route,
} from "@sps/file-storage/models/file/sdk/model";
import {
  Table,
  selectSchema,
} from "@sps/file-storage/models/file/backend/repository/database";
import {
  and,
  asc,
  eq,
  getTableName,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

export type TCommerceReceiptGuard = (
  files: Array<Pick<typeof Table.$inferSelect, "id" | "file">>,
) => Promise<Set<string>>;

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  mediaTypeProjection(alias: string) {
    return this.scopedProjection(alias, undefined, false, null, {
      id: Table.id,
      mimeType: Table.mimeType,
    });
  }

  publicationImageScope?: {
    condition: (id: typeof Table.id, variant: typeof Table.variant) => SQL;
    track: (db: Repository["db"]) => Promise<void>;
  };

  protected override async trackRead(
    filters?: Parameters<typeof trackRepositoryRead>[2],
  ) {
    await super.trackRead(filters);
    await this.publicationImageScope?.track(this.db);
  }

  private get visibleMedia() {
    return this.publicationImageScope
      ? or(
          // Only the separately authorized deleted collection can reach it.
          isNotNull(Table.deletedAt),
          and(
            ne(Table.variant, "publication-inline-image"),
            ne(Table.variant, "publication-inline-video"),
            ne(Table.variant, "publication-inline-download"),
          ),
          this.publicationImageScope.condition(Table.id, Table.variant),
        )
      : undefined;
  }

  protected override get readScope() {
    return and(
      or(isNull(Table.privateDigest), isNotNull(Table.deletedAt)),
      this.visibleMedia,
    );
  }

  protected override get lifecycleScope() {
    // Only the locked attachment can follow its parent. Reads and updates
    // keep their normal scope even inside a cascade.
    const id = currentCascadeMemberId(Table);
    if (!id) return { read: this.visibleMedia, write: this.visibleMedia };
    const attachment = eq(Table.id, id);
    return { read: attachment, write: attachment };
  }

  commerceReceiptGuard?: TCommerceReceiptGuard;
  invalidateAttachments?: (id: string) => Promise<void>;

  async requireSeedIdentity(row: { id: string; file: string; slug?: string }) {
    // Both private and inline object paths encode the File ID. Mapping such a
    // row to another local UUID would leave it pointing at a different object.
    await trackRepositoryRead(Table, this.db);
    const matches = await this.db
      .select({ id: Table.id, file: Table.file })
      .from(Table)
      .where(
        or(
          eq(Table.id, row.id),
          eq(Table.file, row.file),
          row.slug ? eq(Table.slug, row.slug) : undefined,
        ),
      )
      .orderBy(asc(Table.id))
      .for("update");
    if (
      matches.some((local) => local.id !== row.id || local.file !== row.file)
    ) {
      throw new Error(
        "Conflict error. JSON and local File identities disagree",
      );
    }
  }

  async metadataById(id: string) {
    if (!recordReadRequired()) {
      return;
    }
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [file] = await this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          eq(Table.id, id),
          this.visibleMedia,
          await recordReadScope(route, Table.id),
        ),
      )
      .limit(1)
      .execute();
    if (!file) {
      return;
    }
    if (file.privateDigest != null) {
      // Only presentation metadata may leave private storage through File detail.
      const { id, adminTitle, mimeType, variant, createdAt, updatedAt } = file;
      return { id, adminTitle, mimeType, variant, createdAt, updatedAt };
    }
    if (file.file.startsWith("private:")) {
      return;
    }
    return selectSchema.parse(file);
  }

  async withoutCommerceReceipts(files: (typeof Table.$inferSelect)[]) {
    const guard = this.commerceReceiptGuard;
    if (!guard) {
      return files;
    }
    const records: (typeof Table.$inferSelect)[] = [];
    const batchSize = 500;
    for (let offset = 0; offset < files.length; offset += batchSize) {
      const batch = files.slice(offset, offset + batchSize);
      const protectedIds = await guard(batch);
      records.push(...batch.filter(({ id }) => !protectedIds.has(id)));
    }
    return records;
  }

  protected override async prepareSeedRecord(data: Record<string, any>) {
    if (
      data.privateDigest ||
      data.file?.includes(publicationImageDirectory + "/") ||
      data.file?.includes(publicationVideoDirectory + "/") ||
      data.file?.includes(publicationDownloadDirectory + "/")
    ) {
      await this.requireSeedIdentity({
        id: data.id,
        file: data.file,
        slug: data.slug,
      });
    }
    if (!Object.hasOwn(data, "alt")) return data;
    return { ...data, alt: this.insertSchema.shape.alt.parse(data.alt) };
  }

  withFileLock<T>(
    id: string,
    operation: (row: typeof Table.$inferSelect | undefined) => Promise<T>,
  ) {
    const run = async () => {
      // Serialize all lifecycle operations, including a restore or a destroy.
      await trackRepositoryRead(Table, this.db, {
        and: [{ column: "id", method: "eq", value: id }],
      });
      const [row] = await this.db
        .select()
        .from(Table)
        .where(eq(Table.id, id))
        .for("update");
      return operation(row);
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }

  withPublicObjectLock<T>(key: string, operation: () => Promise<T>) {
    const run = async () => {
      await this.db.execute(
        sql`select pg_advisory_xact_lock(hashtext('file-storage.public-object'), hashtext(${key}))`,
      );
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }

  // Physical cleanup must also preserve objects needed by deleted aliases.
  async referencesPublicObject(name: string) {
    await trackRepositoryRead(Table, this.db);
    const [existing] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        sql`regexp_replace(split_part(${Table.file}, '?', 1), '^.*/', '') = ${name}`,
      )
      .limit(1);
    return Boolean(existing);
  }

  async lock(ids: string[], mode: "key share" | "update" = "key share") {
    if (!ids.length) return [];
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    return this.db
      .select()
      .from(Table)
      .where(
        and(
          activeRecord(Table),
          this.readScope,
          inArray(Table.id, [...new Set(ids)]),
        ),
      )
      .orderBy(asc(Table.id))
      .for(mode);
  }

  // A deleted link can be restored and still owns a reference to the file.
  async hasFileReferences(id: string) {
    // The set of inbound foreign keys is dynamic. Never cache this cleanup check.
    const context = consistencyContext.getStore();
    if (context) context.complete = false;
    const references = await this.db.execute<{
      schema_name: string;
      table_name: string;
      column_name: string;
    }>(sql`
      select n.nspname as schema_name, t.relname as table_name, a.attname as column_name
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
      join pg_attribute a on a.attrelid = t.oid and a.attnum = c.conkey[1]
      join pg_attribute target on target.attrelid = c.confrelid and target.attnum = c.confkey[1]
      where c.contype = 'f' and c.confrelid = to_regclass(${getTableName(Table)})
        and cardinality(c.conkey) = 1 and target.attname = 'id'
    `);
    if (!references.length) {
      return false;
    }
    const checks = references.map(
      (reference) => sql`
      select 1 from ${sql.identifier(reference.schema_name)}.${sql.identifier(reference.table_name)}
      where ${sql.identifier(reference.column_name)} = ${id}
    `,
    );
    const [result] = await this.db.execute<{ linked: boolean }>(sql`
      select exists (${sql.join(checks, sql` union all `)}) as linked
    `);
    return result.linked;
  }

  async insertPublicationMedia(data: typeof Table.$inferInsert) {
    const values = this.insertSchema.parse(data) as typeof Table.$inferInsert;
    return this.inTransaction(async () => {
      // The URL contains a preallocated UUID. This insert preserves it instead of generating another ID.
      const [file] = await this.db.insert(Table).values(values).returning();
      return file;
    });
  }
}
