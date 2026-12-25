import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  activeRecord,
  DatabaseRepository,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { publicationPrivateMaterialVariant as variant } from "@sps/shared-utils";
import { Table as Button } from "@sps/website-builder/models/button/backend/repository/database";
import { Table as ButtonsArray } from "@sps/website-builder/models/buttons-array/backend/repository/database";
import { Table as Feature } from "@sps/website-builder/models/feature/backend/repository/database";
import { Table as Logotype } from "@sps/website-builder/models/logotype/backend/repository/database";
import { Table as Slide } from "@sps/website-builder/models/slide/backend/repository/database";
import { Table as Slider } from "@sps/website-builder/models/slider/backend/repository/database";
import { Table as ButtonsArraysToButtons } from "@sps/website-builder/relations/buttons-arrays-to-buttons/backend/repository/database";
import { Table as ButtonsToFiles } from "@sps/website-builder/relations/buttons-to-file-storage-module-files/backend/repository/database";
import { Table as FeaturesToButtonsArrays } from "@sps/website-builder/relations/features-to-buttons-arrays/backend/repository/database";
import { Table as FeaturesToFiles } from "@sps/website-builder/relations/features-to-file-storage-module-files/backend/repository/database";
import { Table as LogotypesToFiles } from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/backend/repository/database";
import { Table as SlidersToSlides } from "@sps/website-builder/relations/sliders-to-slides/backend/repository/database";
import { Table as SlidesToButtonsArrays } from "@sps/website-builder/relations/slides-to-buttons-arrays/backend/repository/database";
import { Table as SlidesToFiles } from "@sps/website-builder/relations/slides-to-file-storage-module-files/backend/repository/database";
import { Table as WidgetsToButtonsArrays } from "@sps/website-builder/relations/widgets-to-buttons-arrays/backend/repository/database";
import { Table as WidgetsToFeatures } from "@sps/website-builder/relations/widgets-to-features/backend/repository/database";
import { Table as WidgetsToFiles } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/backend/repository/database";
import { Table as WidgetsToLogotypes } from "@sps/website-builder/relations/widgets-to-logotypes/backend/repository/database";
import { Table as WidgetsToSliders } from "@sps/website-builder/relations/widgets-to-sliders/backend/repository/database";
import { route as buttonRoute } from "@sps/website-builder/models/button/sdk/model";
import { route as buttonsArrayRoute } from "@sps/website-builder/models/buttons-array/sdk/model";
import { route as featureRoute } from "@sps/website-builder/models/feature/sdk/model";
import { route as logotypeRoute } from "@sps/website-builder/models/logotype/sdk/model";
import { route as slideRoute } from "@sps/website-builder/models/slide/sdk/model";
import { route as sliderRoute } from "@sps/website-builder/models/slider/sdk/model";
import { route as buttonsArraysToButtonsRoute } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/model";
import { route as buttonsToFilesRoute } from "@sps/website-builder/relations/buttons-to-file-storage-module-files/sdk/model";
import { route as featuresToButtonsArraysRoute } from "@sps/website-builder/relations/features-to-buttons-arrays/sdk/model";
import { route as featuresToFilesRoute } from "@sps/website-builder/relations/features-to-file-storage-module-files/sdk/model";
import { route as logotypesToFilesRoute } from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/sdk/model";
import { route as slidersToSlidesRoute } from "@sps/website-builder/relations/sliders-to-slides/sdk/model";
import { route as slidesToButtonsArraysRoute } from "@sps/website-builder/relations/slides-to-buttons-arrays/sdk/model";
import { route as slidesToFilesRoute } from "@sps/website-builder/relations/slides-to-file-storage-module-files/sdk/model";
import { route as widgetsToButtonsArraysRoute } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/model";
import { route as widgetsToFeaturesRoute } from "@sps/website-builder/relations/widgets-to-features/sdk/model";
import { route as widgetsToFilesRoute } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import { route as widgetsToLogotypesRoute } from "@sps/website-builder/relations/widgets-to-logotypes/sdk/model";
import { route as widgetsToSlidersRoute } from "@sps/website-builder/relations/widgets-to-sliders/sdk/model";
export { Button, ButtonsArray, Feature, Logotype, Slide, Slider };

export type TMaterialTable = PgTable & { id: PgColumn; variant: PgColumn };
export type TRelationTable = TMaterialTable & { orderIndex: PgColumn };

export interface IRelation {
  table: TRelationTable;
  parentKey: string;
  childKey: string;
  parent: PgColumn;
  child: PgColumn;
}

export interface ILink {
  id: string;
  parentId: string;
  childId: string;
}

interface INewLink {
  parentId: string;
  childId: string;
  orderIndex?: number;
}

function relation<T extends TRelationTable>(
  table: T,
  parentKey: Extract<keyof T["$inferSelect"], string>,
  childKey: Extract<keyof T["$inferSelect"], string>,
): IRelation {
  return {
    table,
    parentKey,
    childKey,
    parent: table[parentKey as keyof T] as PgColumn,
    child: table[childKey as keyof T] as PgColumn,
  };
}

export const widgetSliders = relation(WidgetsToSliders, "widgetId", "sliderId");
export const widgetFeatures = relation(
  WidgetsToFeatures,
  "widgetId",
  "featureId",
);
export const widgetButtons = relation(
  WidgetsToButtonsArrays,
  "widgetId",
  "buttonsArrayId",
);
export const widgetFiles = relation(
  WidgetsToFiles,
  "widgetId",
  "fileStorageModuleFileId",
);
export const widgetLogotypes = relation(
  WidgetsToLogotypes,
  "widgetId",
  "logotypeId",
);
export const sliderSlides = relation(SlidersToSlides, "sliderId", "slideId");
export const slideButtons = relation(
  SlidesToButtonsArrays,
  "slideId",
  "buttonsArrayId",
);
export const slideFiles = relation(
  SlidesToFiles,
  "slideId",
  "fileStorageModuleFileId",
);
export const featureButtons = relation(
  FeaturesToButtonsArrays,
  "featureId",
  "buttonsArrayId",
);
export const featureFiles = relation(
  FeaturesToFiles,
  "featureId",
  "fileStorageModuleFileId",
);
export const arrayButtons = relation(
  ButtonsArraysToButtons,
  "buttonsArrayId",
  "buttonId",
);
export const buttonFiles = relation(
  ButtonsToFiles,
  "buttonId",
  "fileStorageModuleFileId",
);
export const logotypeFiles = relation(
  LogotypesToFiles,
  "logotypeId",
  "fileStorageModuleFileId",
);

export const recordRoutes = new Map<TMaterialTable, string>([
  [Button, buttonRoute],
  [ButtonsArray, buttonsArrayRoute],
  [Feature, featureRoute],
  [Logotype, logotypeRoute],
  [Slide, slideRoute],
  [Slider, sliderRoute],
  [ButtonsArraysToButtons, buttonsArraysToButtonsRoute],
  [ButtonsToFiles, buttonsToFilesRoute],
  [FeaturesToButtonsArrays, featuresToButtonsArraysRoute],
  [FeaturesToFiles, featuresToFilesRoute],
  [LogotypesToFiles, logotypesToFilesRoute],
  [SlidersToSlides, slidersToSlidesRoute],
  [SlidesToButtonsArrays, slidesToButtonsArraysRoute],
  [SlidesToFiles, slidesToFilesRoute],
  [WidgetsToButtonsArrays, widgetsToButtonsArraysRoute],
  [WidgetsToFeatures, widgetsToFeaturesRoute],
  [WidgetsToFiles, widgetsToFilesRoute],
  [WidgetsToLogotypes, widgetsToLogotypesRoute],
  [WidgetsToSliders, widgetsToSlidersRoute],
]);

/** Queries and atomic writes for the Widget material composition. */
export class PublicationMaterialRepository {
  constructor(private readonly db: PostgresJsDatabase) {}

  async links(
    edge: IRelation,
    parentIds: string[],
    limit: number,
  ): Promise<ILink[]> {
    if (!parentIds.length) {
      return [];
    }
    await trackRepositoryRead(edge.table, this.db, {
      and: [{ column: edge.parentKey, method: "inArray", value: parentIds }],
    });
    const links = await this.db
      .select({
        id: sql<string>`${edge.table.id}`,
        parentId: sql<string>`${edge.parent}`,
        childId: sql<string>`${edge.child}`,
      })
      .from(edge.table)
      .where(
        and(
          activeRecord(edge.table),
          eq(edge.table.variant, variant),
          inArray(edge.parent, parentIds),
        ),
      )
      .orderBy(asc(edge.table.orderIndex), asc(edge.table.id))
      .limit(limit);
    return links;
  }

  async incoming(
    edge: IRelation,
    childIds: string[],
    limit: number,
  ): Promise<string[]> {
    await trackRepositoryRead(edge.table, this.db, {
      and: [{ column: edge.childKey, method: "inArray", value: childIds }],
    });
    const links = await this.db
      .select({ id: sql<string>`${edge.table.id}` })
      .from(edge.table)
      .where(inArray(edge.child, childIds))
      .limit(limit);
    return links.map(({ id }) => id);
  }

  async records<T extends TMaterialTable>(
    table: T,
    ids: string[],
  ): Promise<T["$inferSelect"][]> {
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    return (await this.db
      .select()
      .from(table as TMaterialTable)
      .where(
        and(
          activeRecord(table),
          eq(table.variant, variant),
          inArray(table.id, ids),
        ),
      )) as T["$inferSelect"][];
  }

  async insertNodes<T extends TMaterialTable>(
    table: T,
    data: Omit<T["$inferInsert"], "id" | "slug" | "variant">[],
  ) {
    const rows = data.map((record) => {
      const id = randomUUID();
      return { ...record, id, slug: id, variant };
    });
    if (rows.length) {
      await this.db.insert(table).values(rows as T["$inferInsert"][]);
    }
    return rows.map(({ id }) => id);
  }

  async insertLinks(edge: IRelation, links: INewLink[]) {
    if (!links.length) {
      return;
    }
    await this.db.insert(edge.table).values(
      links.map(({ parentId, childId, orderIndex }) => ({
        [edge.parentKey]: parentId,
        [edge.childKey]: childId,
        variant,
        orderIndex,
      })),
    );
  }

  async deleteOwned(
    widgetId: string,
    ownedNodes: Map<TMaterialTable, string[]>,
  ) {
    await DatabaseRepository.hideOwnedRows(
      this.db,
      widgetFiles.table,
      and(
        eq(widgetFiles.table.variant, variant),
        eq(widgetFiles.parent, widgetId),
      )!,
    );
    // Keep links intact. A hidden endpoint takes every owned link out of reads.
    for (const [table, ids] of [...ownedNodes.entries()].reverse()) {
      await DatabaseRepository.hideOwnedRows(
        this.db,
        table,
        and(eq(table.variant, variant), inArray(table.id, ids))!,
      );
    }
  }
}
