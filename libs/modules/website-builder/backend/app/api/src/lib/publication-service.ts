import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { CRUDService, type IReadProjection } from "@sps/shared-backend-api";
import { injectFromBase, injectable } from "inversify";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { AnyPgColumn, PgTableWithColumns } from "drizzle-orm/pg-core";
import type { PublicationRepository } from "./publication-repository";

interface IRecord {
  id: string;
  variant: string;
}
interface IPublicationNode extends IRecord {
  title?: Record<string, string | undefined> | null;
  description?: Record<string, string | undefined> | null;
  url?: string | null;
}
interface IPublicationFields extends IRecord {
  orderIndex: number;
}

export interface IPublicationLink {
  id: string;
  parentId: string;
  childId: string;
}
export interface INewPublicationLink {
  parentId: string;
  childId: string;
  orderIndex?: number;
}

@injectable()
@injectFromBase()
export class PublicationNodeService<
  Row extends IRecord & Record<string, unknown>,
> extends CRUDService<Row> {
  declare repository: PublicationRepository<PgTableWithColumns<any>>;

  async publicationNodes(ids: string[]) {
    const source = this.readProjection(
      "publication_nodes",
    ) as unknown as IReadProjection<IPublicationNode>;
    await source.track({
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const row = source.records;
    return this.readQueries
      .select()
      .from(row)
      .where(and(eq(row.variant, "publication-private"), inArray(row.id, ids)));
  }

  async createPublicationNodes(
    data: Omit<IPublicationNode, "id" | "variant">[],
  ) {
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
    await this.repository.insertPublication(rows);
    return rows.map(({ id }) => id);
  }
}

@injectable()
@injectFromBase()
export abstract class PublicationLinkService<
  Row extends IPublicationFields & Record<string, unknown>,
> extends CRUDService<Row> {
  declare repository: PublicationRepository<PgTableWithColumns<any>>;
  protected abstract readonly publicationParent: keyof Row & string;
  protected abstract readonly publicationChild: keyof Row & string;

  async publicationLinks(
    ids: string[],
    limit: number,
  ): Promise<IPublicationLink[]> {
    if (!ids.length) return [];
    const source = this.readProjection(
      "publication_links",
    ) as unknown as IReadProjection<IPublicationFields>;
    await source.track({
      and: [{ column: this.publicationParent, method: "inArray", value: ids }],
    });
    const row = source.records;
    const fields = source.records as unknown as Record<string, AnyPgColumn>;
    const parent = fields[this.publicationParent];
    const child = fields[this.publicationChild];
    return this.readQueries
      .select({
        id: row.id,
        parentId: sql<string>`${parent}`,
        childId: sql<string>`${child}`,
      })
      .from(row)
      .where(and(eq(row.variant, "publication-private"), inArray(parent, ids)))
      .orderBy(asc(row.orderIndex), asc(row.id))
      .limit(limit);
  }

  incomingPublicationLinks(ids: string[], limit: number) {
    return this.repository.incomingPublicationLinks(
      this.publicationChild,
      ids,
      limit,
    );
  }

  async createPublicationLinks(links: INewPublicationLink[]) {
    await this.repository.insertPublication(
      links.map(({ parentId, childId, orderIndex }) => ({
        [this.publicationParent]: parentId,
        [this.publicationChild]: childId,
        variant: "publication-private",
        orderIndex,
      })),
    );
  }
}
