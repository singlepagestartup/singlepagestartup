import { PostgresError, type Sql, type TransactionSql } from "postgres";
import { logger } from "@sps/backend-utils";
import {
  getPostgresClient,
  readCaptureCatalog,
  findMissingCapture,
  type ICaptureResource,
} from "@sps/shared-backend-database-config";
import { createHash, randomUUID } from "node:crypto";

import {
  CONSISTENCY_LEASE_MS,
  type IConsistencyMetadata,
  type IConsistencyEvent,
} from "@sps/shared-utils";

export interface IRegisteredConsistencyQuery {
  ref: string;
  auth: string;
  dependencies: Record<string, string>;
  expires_at: Date;
}

function assertConsistencySubscriptionCount(refs: string[]) {
  if (refs.length > 100) {
    throw new Error("Too many consistency subscriptions");
  }
}

/** Durable consistency storage; callers never supply SQL identifiers. */
export class ConsistencyStore {
  readonly sql = getPostgresClient();

  async status() {
    const [row] = await this.sql`SELECT
      (SELECT value FROM sps_consistency.state WHERE id='epoch') AS epoch,
      coalesce((SELECT max(sequence)::text FROM sps_consistency.delivery),'0') AS cursor,
      coalesce((SELECT min(sequence)::text FROM sps_consistency.delivery),'0') AS oldest,
      coalesce((SELECT extract(epoch FROM (now()-min(created_at)))*1000 FROM sps_consistency.outbox WHERE NOT processed),0) AS lag`;
    if (!row?.epoch) throw new Error("Consistency migrations are required");
    return {
      epoch: String(row.epoch),
      cursor: String(row.cursor),
      oldest: String(row.oldest),
      lagMs: Number(row.lag),
      degraded: Number(row.lag) > 2000,
    };
  }

  async versions(
    keys: string[],
    connection: Sql | TransactionSql = this.sql,
  ): Promise<Record<string, string>> {
    if (!keys.length) return {};
    const rows =
      await connection`SELECT key,version::text AS version FROM sps_consistency.generation WHERE key = ANY(${keys}::text[])`;
    const versions = new Map(rows.map((row) => [row.key, String(row.version)]));
    return Object.fromEntries(
      keys.map((key) => [key, versions.get(key) ?? "0"]),
    );
  }

  async resources() {
    return this
      .sql`SELECT resource,topic,columns FROM sps_consistency.resource`;
  }

  async readDependencies(ref: string) {
    const [row] = await this
      .sql`SELECT dependencies,collections FROM sps_consistency.query WHERE ref=${ref} AND expires_at>now()`;
    return row as
      | {
          dependencies: Record<string, string>;
          collections: Record<string, string>;
        }
      | undefined;
  }

  async covered(resource: string) {
    const [row] = await this
      .sql`SELECT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='sps_consistency_rows' AND tgrelid=to_regclass(${resource}) AND tgenabled IN ('O','A')) AS covered`;
    return Boolean(row?.covered);
  }

  async assertCoverage(catalog?: ICaptureResource[]) {
    const declared = catalog ?? (await readCaptureCatalog());
    const missing = await findMissingCapture(this.sql, declared, {
      includeRegistered: true,
    });
    if (missing.length) {
      throw new Error(
        `Consistency migrations required for ${missing.map((row) => row.resource).join(", ")}`,
      );
    }
    return declared.length;
  }

  async register(props: {
    auth: string;
    identity: string;
    status?: Pick<IConsistencyMetadata, "epoch" | "cursor">;
    dependencies: Record<string, string>;
    tags?: string[];
    collections?: Record<string, string>;
  }): Promise<IConsistencyMetadata> {
    const status = props.status ?? (await this.status());
    const candidate = randomUUID() + randomUUID().replaceAll("-", "");
    const expires = new Date(Date.now() + CONSISTENCY_LEASE_MS);
    // A detail read near the end of its first day can feed a new document
    // for another day. Allow for regeneration without extending the ref lease.
    const retention = props.tags?.some((tag) =>
      /^sps:q:[a-f0-9]{64}$/.test(tag),
    )
      ? this.sql`now() + interval '49 hours'`
      : this.sql`DEFAULT`;
    const sorted = (values: Record<string, string>) =>
      Object.entries(values).sort(([a], [b]) => a.localeCompare(b));
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify([
          status.epoch,
          props.auth,
          props.identity,
          sorted(props.dependencies),
          sorted(props.collections || {}),
          [...(props.tags || [])].sort(),
        ]),
      )
      .digest("hex");
    const [registration] = await this.sql`
      INSERT INTO sps_consistency.query AS registration (
        ref, fingerprint, auth, identity, dependencies, collections, tags, expires_at, retain_until
      ) VALUES (
        ${candidate}, ${fingerprint}, ${props.auth}, ${props.identity},
        ${JSON.stringify(props.dependencies)}::text::jsonb,
        ${JSON.stringify(props.collections || {})}::text::jsonb,
        ${JSON.stringify(props.tags || [])}::text::jsonb,
        ${expires.toISOString()}, ${retention}
      )
      ON CONFLICT (fingerprint) DO UPDATE SET
        expires_at = greatest(registration.expires_at, excluded.expires_at),
        retain_until = greatest(registration.retain_until, excluded.retain_until),
        dependencies = CASE WHEN jsonb_typeof(registration.dependencies) = 'object'
          THEN registration.dependencies ELSE excluded.dependencies END,
        collections = CASE WHEN jsonb_typeof(registration.collections) = 'object'
          THEN registration.collections ELSE excluded.collections END,
        tags = CASE WHEN jsonb_typeof(registration.tags) = 'array'
          THEN registration.tags ELSE excluded.tags END
      RETURNING ref, expires_at`;
    return {
      protocol: 1,
      epoch: status.epoch,
      ref: String(registration.ref),
      expiresAt: new Date(registration.expires_at).toISOString(),
      cursor: status.cursor,
    };
  }

  async queries(
    refs: string[],
    auth: string,
  ): Promise<IRegisteredConsistencyQuery[]> {
    assertConsistencySubscriptionCount(refs);
    if (!refs.length) return [];
    const queries = await this
      .sql`SELECT ref,auth,dependencies,expires_at FROM sps_consistency.query WHERE ref=ANY(${refs}::text[]) AND auth=${auth} AND expires_at>now()`;

    return queries as unknown as IRegisteredConsistencyQuery[];
  }

  async changed(refs: string[], auth: string) {
    const queries = await this.queries(refs, auth);
    const keys = [
      ...new Set(queries.flatMap((q) => Object.keys(q.dependencies))),
    ];
    const versions = await this.versions(keys);
    return refs.filter((ref) => {
      const q = queries.find((q) => q.ref === ref);
      return (
        !q ||
        Object.entries(q.dependencies).some(([key, v]) => versions[key] !== v)
      );
    });
  }

  async renew(refs: string[], auth: string) {
    assertConsistencySubscriptionCount(refs);
    if (!refs.length) {
      const expiresAt = new Date(
        Date.now() + CONSISTENCY_LEASE_MS,
      ).toISOString();
      return { refs: [], renewedRefs: [], expiresAt };
    }

    const { updatedRefs, expiresAt } = await this.renewWithRetry(refs, auth);
    const updated = new Set(updatedRefs);
    return {
      refs: refs.filter((ref) => !updated.has(ref)),
      renewedRefs: refs.filter((ref) => updated.has(ref)),
      expiresAt,
    };
  }

  private async renewWithRetry(refs: string[], auth: string) {
    let attempts = 0;
    let lastError: PostgresError;
    do {
      attempts += 1;
      try {
        return await this.renewTransaction(refs, auth);
      } catch (error) {
        if (!(error instanceof PostgresError) || error.code !== "40P01") {
          throw error;
        }
        lastError = error;
      }
    } while (attempts < 3);

    logger.errorEvent({
      event: "consistency.renew.exhausted",
      occurredAt: new Date().toISOString(),
      code: "40P01",
      attempts,
    });
    throw lastError;
  }

  private renewTransaction(refs: string[], auth: string) {
    return this.sql.begin("isolation level read committed", async (tx) => {
      const locked = await tx<Pick<IRegisteredConsistencyQuery, "ref">[]>`
        SELECT ref FROM sps_consistency.query
        WHERE ref = ANY(${refs}::text[])
          AND auth = ${auth}
          AND expires_at > now()
        ORDER BY ref FOR UPDATE`;

      const expiresAt = new Date(
        Date.now() + CONSISTENCY_LEASE_MS,
      ).toISOString();
      if (!locked.length) {
        return { updatedRefs: [], expiresAt };
      }

      const lockedRefs = locked.map(({ ref }) => ref);
      const updated = await tx<Pick<IRegisteredConsistencyQuery, "ref">[]>`
        UPDATE sps_consistency.query AS registration
        SET expires_at = ${expiresAt},
            retain_until = greatest(
              registration.retain_until,
              ${expiresAt}::timestamptz + interval '2 minutes'
            )
        WHERE registration.ref = ANY(${lockedRefs}::text[])
          AND registration.auth = ${auth}
          AND registration.expires_at > statement_timestamp()
          AND CASE
            WHEN jsonb_typeof(registration.dependencies) = 'object' THEN NOT EXISTS (
              SELECT 1
              FROM jsonb_each(registration.dependencies) AS dependency
              LEFT JOIN sps_consistency.generation AS generation
                ON generation.key = dependency.key
              WHERE dependency.value IS DISTINCT FROM
                to_jsonb(coalesce(generation.version::text, '0'))
            )
            ELSE false
          END
        RETURNING registration.ref`;

      return { updatedRefs: updated.map(({ ref }) => ref), expiresAt };
    });
  }

  async events(after: string, limit = 128): Promise<IConsistencyEvent[]> {
    if (!/^\d+$/.test(after)) throw new Error("Invalid consistency cursor");
    const rows = await this
      .sql`SELECT sequence::text,event_id AS "eventId",keys,versions FROM sps_consistency.delivery WHERE sequence>${after}::bigint ORDER BY delivery.sequence LIMIT ${Math.min(128, limit)}`;
    return rows as unknown as IConsistencyEvent[];
  }

  // Several versions of a page can retain the same tags. Send each tag
  // across the database connection once, even for a large permissions change.
  private async retainedTags(tx: TransactionSql, keys?: string[]) {
    const filter = keys ? tx`AND dependencies ?| ${keys}::text[]` : tx``;
    const rows = await tx<{ tag: string }[]>`
      SELECT DISTINCT jsonb_array_elements_text(tags) AS tag
      FROM sps_consistency.query
      WHERE retain_until > now() AND jsonb_typeof(tags) = 'array' ${filter}`;
    return rows.map(({ tag }) => tag);
  }

  async dispatch(
    invalidateTags: (
      tags: string[],
      keys: string[],
    ) => Promise<void> = async () => {},
  ) {
    return this.sql.begin(async (tx) => {
      const [lock] =
        await tx`SELECT pg_try_advisory_xact_lock(1936740195) AS locked`;
      if (!lock.locked) return 0;
      const pending =
        await tx`SELECT id,operation_id,keys FROM sps_consistency.outbox WHERE NOT processed ORDER BY created_at,id LIMIT 128 FOR UPDATE SKIP LOCKED`;
      if (!pending.length) return 0;
      const keys = [...new Set(pending.flatMap((row) => row.keys as string[]))];
      await invalidateTags(await this.retainedTags(tx, keys), keys);
      // Sequence allocation and commit are serialized by the transaction lock.
      // An outbox UUID/creation time is deliberately never used as a cursor.
      const versions = await this.versions(keys, tx);
      const operations = new Map<string, { id: string; keys: Set<string> }>();
      for (const row of pending) {
        let group = operations.get(row.operation_id);
        if (!group) {
          group = { id: row.id, keys: new Set() };
          operations.set(row.operation_id, group);
        }
        (row.keys as string[]).forEach((key) => group!.keys.add(key));
      }
      for (const group of operations.values()) {
        const eventKeys = [...group.keys];
        const eventVersions = Object.fromEntries(
          eventKeys.map((key) => [key, versions[key]]),
        );
        await tx`INSERT INTO sps_consistency.delivery(event_id,keys,versions) VALUES(${group.id},${JSON.stringify(eventKeys)}::jsonb,${JSON.stringify(eventVersions)}::jsonb) ON CONFLICT(event_id) DO NOTHING`;
      }
      await tx`UPDATE sps_consistency.outbox SET processed=true WHERE id=ANY(${pending.map((row) => row.id)}::text[])`;
      await tx`SELECT pg_notify('sps_consistency_delivery','changed')`;
      return pending.length;
    });
  }

  async cleanup() {
    // During a rolling upgrade the new Host can build a document against
    // the old API. Repair those short registrations as they approach expiry.
    // Only the invalidation window changes. The ref itself remains expired.
    await this.sql`UPDATE sps_consistency.query
      SET retain_until = expires_at + interval '49 hours'
      WHERE retain_until < now() + interval '10 minutes'
        AND expires_at + interval '49 hours' > now()
        AND retain_until < expires_at + interval '48 hours'
        AND tags @? '$[*] ? (@ like_regex "^sps:q:[a-f0-9]{64}$")'`;
    await this.sql`DELETE FROM sps_consistency.query WHERE retain_until<now()`;
    await this
      .sql`DELETE FROM sps_consistency.outbox WHERE processed AND created_at<now()-interval '7 days'`;
    await this
      .sql`DELETE FROM sps_consistency.delivery WHERE created_at<now()-interval '7 days'`;
  }

  async diagnostics() {
    const [counts] = await this.sql`SELECT
      (SELECT count(*)::int FROM sps_consistency.outbox WHERE NOT processed) AS pending,
      (SELECT count(*)::int FROM sps_consistency.query WHERE expires_at>now()) AS active_refs,
      (SELECT count(*)::int FROM sps_consistency.query) AS retained_refs,
      (SELECT count(*)::int FROM sps_consistency.delivery) AS deliveries,
      (SELECT count(*)::int FROM sps_consistency.generation) AS generations`;
    const status = await this.status();

    return { ...status, ...counts };
  }

  /** Call after restoring capture and before reopening traffic after maintenance. */
  async reset(invalidateTags: (tags: string[]) => Promise<void>) {
    await this.assertCoverage();
    return this.sql.begin(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(1936740195)`;
      await invalidateTags(await this.retainedTags(tx));
      const epoch = randomUUID();
      const resetKeys =
        await tx`INSERT INTO sps_consistency.generation(key,version)
        SELECT resource||'|reset',1 FROM sps_consistency.resource
        ON CONFLICT(key) DO UPDATE SET version=sps_consistency.generation.version+1 RETURNING key`;
      await tx`INSERT INTO sps_consistency.outbox(id,operation_id,keys) VALUES(${randomUUID()},${"reset:" + epoch},${JSON.stringify(resetKeys.map((row) => row.key))}::jsonb)`;
      await tx`UPDATE sps_consistency.state SET value=${epoch} WHERE id='epoch'`;
      await tx`DELETE FROM sps_consistency.query`;
      await tx`SELECT pg_notify('sps_consistency_delivery','reset')`;
      return epoch;
    });
  }
}
