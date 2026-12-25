import "reflect-metadata";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  recordAccess,
  recordRouteFor,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import {
  operationVariant,
  Table,
} from "@sps/rbac/models/action/backend/repository/database";

interface IFindOperations {
  id?: string;
  type: string;
  payload?: object;
  activeOnly?: boolean;
  limit?: number;
  offset?: number;
}

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (
      action === "restore" &&
      (record.consumedAt ||
        (record.expiresAt && record.expiresAt.getTime() <= Date.now()) ||
        record.payload?.state === "pending")
    ) {
      throw new Error(
        "Conflict error. This one-time action cannot be reactivated",
      );
    }
  }

  protected override get readScope() {
    return ne(this.Table.variant, operationVariant);
  }

  async createOperation(input: { id: string; payload: { type: string } }) {
    const [created] = await this.db
      .insert(this.Table)
      .values({
        id: input.id,
        variant: operationVariant,
        payload: input.payload,
        expiresAt: null,
      })
      .onConflictDoNothing({ target: this.Table.id })
      .returning();
    if (created) {
      return created;
    }

    return this.findOperation({ id: input.id, type: input.payload.type });
  }

  async findOperation(input: { id: string; type: string }) {
    const [operation] = await this.findOperations({ ...input, limit: 1 });
    return operation;
  }

  async findOperations(input: IFindOperations) {
    const { id, type, payload, activeOnly, limit, offset } = input;
    const filters = {
      and: [
        { column: "variant", method: "eq", value: operationVariant },
        ...(id !== undefined
          ? [{ column: "id", method: "eq", value: id }]
          : []),
      ],
    };
    await trackRepositoryRead(this.Table, this.db, filters);
    const query = this.db
      .select()
      .from(this.Table)
      .where(
        and(
          activeRecord(this.Table),
          this.operationScope({ ...payload, type }),
          id !== undefined ? eq(this.Table.id, id) : undefined,
          activeOnly
            ? isNull(this.Table.expiresAt)
            : or(
                isNull(this.Table.expiresAt),
                gt(this.Table.expiresAt, new Date()),
              ),
        ),
      )
      .orderBy(asc(this.Table.id))
      .$dynamic();

    if (limit !== undefined) {
      query.limit(limit);
    }
    if (offset !== undefined) {
      query.offset(offset);
    }
    return query;
  }

  async updateOperation(input: {
    id: string;
    type: string;
    payload?: { type: string };
    expiresAt?: Date;
  }) {
    const [operation] = await this.db
      .update(this.Table)
      .set({
        payload: input.payload,
        expiresAt: input.expiresAt,
        updatedAt: new Date(),
      })
      .where(
        and(
          activeRecord(this.Table),
          eq(this.Table.id, input.id),
          this.operationScope({ type: input.type }),
          isNull(this.Table.expiresAt),
        ),
      )
      .returning();
    return operation;
  }

  async purgeExpired(now: Date) {
    return this.inTransaction(async () => {
      await trackRepositoryRead(this.Table, this.db, {
        and: [{ column: "expiresAt", method: "lte", value: now }],
      });
      const due = this.db
        .select({ id: this.Table.id })
        .from(this.Table)
        .where(lte(this.Table.expiresAt, now))
        .orderBy(this.Table.expiresAt, this.Table.id)
        .limit(500)
        .for("update", { skipLocked: true });
      const expired = await this.db
        .delete(this.Table)
        .where(inArray(this.Table.id, due))
        .returning({ id: this.Table.id, variant: this.Table.variant });

      const route = recordRouteFor(this.configuration.repository);
      if (route) {
        for (const { id, variant } of expired) {
          if (variant !== operationVariant) {
            await recordAccess(this.appAssembly).remove(`${route}/${id}`);
          }
        }
      }
      return expired.length;
    });
  }

  private operationScope(payload: { type: string }) {
    return and(
      eq(this.Table.variant, operationVariant),
      sql`${this.Table.payload} @> ${JSON.stringify(payload)}::jsonb`,
    );
  }
}
