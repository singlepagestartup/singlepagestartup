import type { Service as CRUDService } from "./crud";

/** The target chosen by a particular operation. Other variants belong to their own operations. */
export class RelationTarget<Row extends { id: string }> {
  constructor(
    private readonly service: Pick<
      CRUDService<Row>,
      "find" | "create" | "delete" | "update"
    >,
    private readonly source: keyof Row & string,
    private readonly target: keyof Row & string,
    private readonly variant: string,
  ) {}

  private async matching(column: keyof Row & string, ids: string[]) {
    if (!ids.length) {
      return [];
    }
    return this.service.find({
      params: {
        filters: {
          and: [
            { column, method: "inArray", value: ids },
            { column: "variant", method: "eq", value: this.variant },
          ],
        },
      },
    });
  }

  async targets(sourceIds: string[]) {
    const rows = await this.matching(this.source, sourceIds);
    const targets = new Map<string, string>();
    for (const row of rows) {
      const owner = String(row[this.source]);
      const target = String(row[this.target]);
      const existing = targets.get(owner);
      if (existing && existing !== target) {
        throw new Error(
          `Conflict error. Multiple ${this.variant} values for ${this.target}`,
        );
      }
      targets.set(owner, target);
    }
    return targets;
  }

  async sources(targetIds: string[]) {
    const rows = await this.matching(this.target, targetIds);
    return [...new Set(rows.map((row) => String(row[this.source])))];
  }

  /** The caller holds the source row lock for the surrounding operation. */
  async set(sourceId: string, targetId: string | null) {
    const rows = await this.matching(this.source, [sourceId]);
    if (targetId && !rows.length) {
      await this.service.create({
        data: {
          [this.source]: sourceId,
          [this.target]: targetId,
          variant: this.variant,
        },
      });
      return;
    }
    for (const row of rows) {
      if (!targetId) {
        await this.service.delete({ id: row.id });
      } else if (row[this.target] !== targetId) {
        await this.service.update({
          id: row.id,
          data: { [this.target]: targetId } as Partial<Row>,
        });
      }
    }
  }
}
