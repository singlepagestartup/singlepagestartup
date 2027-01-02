import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { CRUDService, type IReadProjection } from "@sps/shared-backend-api";
import { injectFromBase, injectable } from "inversify";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { AnyPgColumn, PgTableWithColumns } from "drizzle-orm/pg-core";
import type { WidgetRepository } from "./widget-repository";

interface IRecord {
  id: string;
  variant: string;
}
interface IWidgetNode extends IRecord {
  title?: Record<string, string | undefined> | null;
  description?: Record<string, string | undefined> | null;
  url?: string | null;
}
interface IWidgetFields extends IRecord {
  orderIndex: number;
}

export interface IWidgetLink {
  description?: IWidgetNode["description"];
  id: string;
  parentId: string;
  childId: string;
}
export interface INewWidgetLink {
  description?: IWidgetNode["description"];
  parentId: string;
  childId: string;
  orderIndex?: number;
}

@injectable()
@injectFromBase()
export class WidgetNodeService<
  Row extends IRecord & Record<string, unknown>,
> extends CRUDService<Row> {
  declare repository: WidgetRepository<PgTableWithColumns<any>>;

  async widgetNodes(ids: string[]) {
    const source = this.readProjection(
      "publication_nodes",
    ) as unknown as IReadProjection<IWidgetNode>;
    await source.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const row = source.records;
    return this.readQueries
      .select()
      .from(row)
      .where(and(eq(row.variant, "publication-private"), inArray(row.id, ids)));
  }

  async createWidgetNodes(data: Omit<IWidgetNode, "id" | "variant">[]) {
    const rows = data.map(({ title, description, url }) => {
      const id = randomUUID();
      return {
        title,
        description,
        url,
        id,
        slug: id,
        variant: "publication-private",
      };
    });
    await this.repository.insertWidget(rows);
    return rows.map(({ id }) => id);
  }
}

@injectable()
@injectFromBase()
export abstract class WidgetLinkService<
  Row extends IWidgetFields & Record<string, unknown>,
> extends CRUDService<Row> {
  declare repository: WidgetRepository<PgTableWithColumns<any>>;
  protected readonly widgetDescription?: keyof Row & string;
  protected abstract readonly widgetParent: keyof Row & string;
  protected abstract readonly widgetChild: keyof Row & string;

  async widgetLinks(ids: string[], limit: number): Promise<IWidgetLink[]> {
    if (!ids.length) return [];
    const source = this.readProjection(
      "publication_links",
    ) as unknown as IReadProjection<IWidgetFields>;
    await source.track({
      and: [{ column: this.widgetParent, method: "inArray", value: ids }],
    });
    const row = source.records;
    const fields = source.records as unknown as Record<string, AnyPgColumn>;
    const parent = fields[this.widgetParent];
    const child = fields[this.widgetChild];
    return this.readQueries
      .select({
        id: row.id,
        parentId: sql<string>`${parent}`,
        childId: sql<string>`${child}`,
        ...(this.widgetDescription && {
          description: sql<
            IWidgetNode["description"]
          >`${fields[this.widgetDescription]}`,
        }),
      })
      .from(row)
      .where(and(eq(row.variant, "publication-private"), inArray(parent, ids)))
      .orderBy(asc(row.orderIndex), asc(row.id))
      .limit(limit);
  }

  incomingWidgetLinks(ids: string[], limit: number) {
    return this.repository.incomingWidgetLinks(this.widgetChild, ids, limit);
  }

  async createWidgetLinks(links: INewWidgetLink[]) {
    await this.repository.insertWidget(
      links.map(({ parentId, childId, orderIndex, description }) => ({
        ...(this.widgetDescription &&
          description && {
            [this.widgetDescription]: description,
          }),
        [this.widgetParent]: parentId,
        [this.widgetChild]: childId,
        variant: "publication-private",
        orderIndex,
      })),
    );
  }
}
