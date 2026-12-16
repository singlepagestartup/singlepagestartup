import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { trackRepositoryRead } from "@sps/shared-backend-api";
import { publicationPrivateMaterialVariant as variant } from "@sps/shared-utils";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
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
import {
  publicationMaterialLimits as limits,
  publicationMaterialFileIds,
  type IPublicationMaterial,
  type IPublicationMaterialButton,
  type IPublicationMaterialItem,
} from "@sps/website-builder/models/widget/sdk/model";

type TMaterialTable = PgTable & { id: PgColumn; variant: PgColumn };
type TRelationTable = TMaterialTable & { orderIndex: PgColumn };

interface IRelation {
  table: TRelationTable;
  parentKey: string;
  childKey: string;
  parent: PgColumn;
  child: PgColumn;
}

interface ILink {
  id: string;
  parentId: string;
  childId: string;
}

interface INewLink {
  parentId: string;
  childId: string;
  orderIndex?: number;
}

interface IStoredButton {
  id: string;
  title?: Record<string, string | undefined> | null;
  url?: string | null;
}

interface IStoredItem extends IStoredButton {
  description?: Record<string, string | undefined> | null;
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

const widgetSliders = relation(WidgetsToSliders, "widgetId", "sliderId");
const widgetFeatures = relation(WidgetsToFeatures, "widgetId", "featureId");
const widgetButtons = relation(
  WidgetsToButtonsArrays,
  "widgetId",
  "buttonsArrayId",
);
const widgetFiles = relation(
  WidgetsToFiles,
  "widgetId",
  "fileStorageModuleFileId",
);
const widgetLogotypes = relation(WidgetsToLogotypes, "widgetId", "logotypeId");
const sliderSlides = relation(SlidersToSlides, "sliderId", "slideId");
const slideButtons = relation(
  SlidesToButtonsArrays,
  "slideId",
  "buttonsArrayId",
);
const slideFiles = relation(
  SlidesToFiles,
  "slideId",
  "fileStorageModuleFileId",
);
const featureButtons = relation(
  FeaturesToButtonsArrays,
  "featureId",
  "buttonsArrayId",
);
const featureFiles = relation(
  FeaturesToFiles,
  "featureId",
  "fileStorageModuleFileId",
);
const arrayButtons = relation(
  ButtonsArraysToButtons,
  "buttonsArrayId",
  "buttonId",
);
const buttonFiles = relation(
  ButtonsToFiles,
  "buttonId",
  "fileStorageModuleFileId",
);
const logotypeFiles = relation(
  LogotypesToFiles,
  "logotypeId",
  "fileStorageModuleFileId",
);

const recordRoutes = new Map<TMaterialTable, string>([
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

const buttonsArrayOwners = [widgetButtons, slideButtons, featureButtons];

function unavailable(): never {
  throw new Error(
    "Conflict error. Protected Widget material has an invalid association",
  );
}

function one<T>(records: T[]) {
  const [record] = records;
  if (!record || records.length !== 1) {
    return unavailable();
  }
  return record;
}

function byParent(links: ILink[]) {
  const map = new Map<string, string>();
  for (const { parentId, childId } of links) {
    if (map.has(parentId)) {
      return unavailable();
    }
    map.set(parentId, childId);
  }
  return map;
}

function localized(value: IStoredItem["title"]) {
  const texts = {
    ...(value?.en && { en: value.en }),
    ...(value?.ru && { ru: value.ru }),
  };
  return texts.en || texts.ru ? texts : undefined;
}

function projectItem(
  row: IStoredItem,
  fileId?: string,
): IPublicationMaterialItem {
  const title = localized(row.title);
  const description = localized(row.description);
  return {
    ...(title && { title }),
    ...(description && { description }),
    ...(row.url && { url: row.url }),
    ...(fileId && { fileStorageModuleFileId: fileId }),
  };
}

function projectButton(
  row: Pick<IStoredButton, "title" | "url">,
  fileId?: string,
): IPublicationMaterialButton {
  const title = localized(row.title);
  if (!title || !row.url) {
    return unavailable();
  }
  return {
    title,
    url: row.url,
    ...(fileId && { fileStorageModuleFileId: fileId }),
  };
}

/** Each instance reads or replaces one Widget's dedicated rows within its caller's transaction. */
export class PublicationMaterialRepository {
  private readonly ownedNodes = new Map<TMaterialTable, string[]>();
  private readonly ownedLinks = new Map<TRelationTable, string[]>();
  private readonly fileIds = new Set<string>();

  constructor(private readonly db: PostgresJsDatabase) {}

  private async links(edge: IRelation, parentIds: string[]): Promise<ILink[]> {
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
        and(eq(edge.table.variant, variant), inArray(edge.parent, parentIds)),
      )
      .orderBy(asc(edge.table.orderIndex), asc(edge.table.id))
      .limit(limits.total + 1);
    if (links.length > limits.total) {
      return unavailable();
    }
    this.ownedLinks.set(
      edge.table,
      links.map(({ id }) => id),
    );
    return links;
  }

  private async incoming(
    edge: IRelation,
    childIds: string[],
  ): Promise<string[]> {
    await trackRepositoryRead(edge.table, this.db, {
      and: [{ column: edge.childKey, method: "inArray", value: childIds }],
    });
    const links = await this.db
      .select({ id: sql<string>`${edge.table.id}` })
      .from(edge.table)
      .where(inArray(edge.child, childIds))
      .limit(limits.total + 1);
    return links.map(({ id }) => id);
  }

  private async owned<T extends TMaterialTable>(
    table: T,
    links: ILink[],
    owners: IRelation[],
  ): Promise<T["$inferSelect"][]> {
    if (!links.length) {
      return [];
    }
    const ids = links.map(({ childId }) => childId);
    if (new Set(ids).size !== ids.length) {
      return unavailable();
    }
    await trackRepositoryRead(table, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const records = (await this.db
      .select()
      .from(table as TMaterialTable)
      .where(
        and(eq(table.variant, variant), inArray(table.id, ids)),
      )) as T["$inferSelect"][];
    const incoming = (
      await Promise.all(owners.map((owner) => this.incoming(owner, ids)))
    ).flat();
    const expected = new Set(links.map(({ id }) => id));
    if (
      records.length !== ids.length ||
      incoming.length !== ids.length ||
      incoming.some((id) => !expected.has(id))
    ) {
      return unavailable();
    }
    this.ownedNodes.set(table, ids);
    const byId = new Map(records.map((record) => [record.id, record]));
    return ids.map((id) => byId.get(id) ?? unavailable());
  }

  private fileLinks(links: ILink[]) {
    const files = byParent(links);
    for (const id of files.values()) {
      this.fileIds.add(id);
    }
    return files;
  }

  private async assertPrivateFiles(ids: string[]) {
    if (!ids.length) {
      return;
    }
    await trackRepositoryRead(File, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const files = await this.db
      .select({ id: File.id })
      .from(File)
      .where(
        and(
          inArray(File.id, ids),
          eq(File.variant, privatePublicationFileVariant),
          isNotNull(File.privateDigest),
        ),
      );
    if (files.length !== ids.length) {
      return unavailable();
    }
  }

  private async readButtons(arrays: ILink[]) {
    const rows = await this.owned(ButtonsArray, arrays, buttonsArrayOwners);
    const links = await this.links(
      arrayButtons,
      rows.map(({ id }) => id),
    );
    const buttons = await this.owned(Button, links, [arrayButtons]);
    const files = this.fileLinks(
      await this.links(
        buttonFiles,
        buttons.map(({ id }) => id),
      ),
    );
    const groups = new Map(
      rows.map(({ id }) => [id, [] as IPublicationMaterialButton[]]),
    );
    const parentByButton = new Map(
      links.map(({ parentId, childId }) => [childId, parentId]),
    );
    for (const button of buttons) {
      const parent = parentByButton.get(button.id);
      if (!parent) {
        return unavailable();
      }
      groups.get(parent)?.push(projectButton(button, files.get(button.id)));
    }
    return groups;
  }

  private async readItems(
    rows: IStoredItem[],
    toButtons: IRelation,
    toFiles: IRelation,
  ) {
    const ids = rows.map(({ id }) => id);
    const [arrays, fileLinks] = await Promise.all([
      this.links(toButtons, ids),
      this.links(toFiles, ids),
    ]);
    const arrayByItem = byParent(arrays);
    const files = this.fileLinks(fileLinks);
    const groups = await this.readButtons(arrays);
    const items = rows.map((row) => {
      const item = projectItem(row, files.get(row.id));
      const buttonArray = arrayByItem.get(row.id);
      const buttons = buttonArray ? groups.get(buttonArray) : undefined;
      if (buttons?.length) {
        item.buttons = buttons;
      }
      return item;
    });
    return items;
  }

  /** File relations belong to the composition. File records have their own owner. */
  async recordPaths(widgetId: string): Promise<string[]> {
    await this.find(widgetId);
    const paths: string[] = [];
    for (const [table, ids] of [...this.ownedNodes, ...this.ownedLinks]) {
      const route = recordRoutes.get(table);
      if (!route) return unavailable();
      for (const id of ids) {
        paths.push(`${route}/${id}`);
      }
    }
    return paths.sort();
  }

  async find(widgetId: string): Promise<IPublicationMaterial | undefined> {
    const root = [widgetId];
    const [sliders, features, buttons, files, logotypes] = await Promise.all([
      this.links(widgetSliders, root),
      this.links(widgetFeatures, root),
      this.links(widgetButtons, root),
      this.links(widgetFiles, root),
      this.links(widgetLogotypes, root),
    ]);
    const kinds = [sliders, features, buttons, files, logotypes].filter(
      (links) => links.length,
    );
    if (kinds.length > 1) {
      return unavailable();
    }
    let material: IPublicationMaterial;
    if (sliders.length) {
      const slider = one(await this.owned(Slider, sliders, [widgetSliders]));
      const links = await this.links(sliderSlides, [slider.id]);
      const rows = await this.owned(Slide, links, [sliderSlides]);
      material = {
        kind: "slider",
        items: await this.readItems(rows, slideButtons, slideFiles),
      };
    } else if (features.length) {
      const rows = await this.owned(Feature, features, [widgetFeatures]);
      material = {
        kind: "features",
        items: await this.readItems(rows, featureButtons, featureFiles),
      };
    } else if (buttons.length) {
      const array = one(buttons);
      const groups = await this.readButtons(buttons);
      material = { kind: "buttons", items: groups.get(array.childId) ?? [] };
    } else if (files.length) {
      const file = one(files);
      this.fileIds.add(file.childId);
      material = {
        kind: "media",
        items: [{ fileStorageModuleFileId: file.childId }],
      };
    } else if (logotypes.length) {
      const logotype = one(
        await this.owned(Logotype, logotypes, [widgetLogotypes]),
      );
      const byLogotype = this.fileLinks(
        await this.links(logotypeFiles, [logotype.id]),
      );
      material = {
        kind: "logotype",
        items: [projectItem(logotype, byLogotype.get(logotype.id))],
      };
    } else {
      return undefined;
    }
    this.assertBounds(material);
    await this.assertPrivateFiles([...this.fileIds]);
    return material;
  }

  private assertBounds({ items }: IPublicationMaterial) {
    const total = items.reduce(
      (count, item) => count + (item.buttons?.length ?? 0),
      items.length,
    );
    if (
      !items.length ||
      items.length > limits.items ||
      total > limits.total ||
      items.some((item) => (item.buttons?.length ?? 0) > limits.buttonsPerItem)
    ) {
      return unavailable();
    }
  }

  private assertMaterial(material: IPublicationMaterial) {
    this.assertBounds(material);
    if (material.kind === "media" || material.kind === "logotype") {
      const { title, description, url, buttons, fileStorageModuleFileId } = one(
        material.items,
      );
      if (
        description ||
        buttons?.length ||
        (material.kind === "media" &&
          (title || url || !fileStorageModuleFileId)) ||
        (material.kind === "logotype" &&
          !localized(title) &&
          !fileStorageModuleFileId)
      ) {
        return unavailable();
      }
    }
    for (const item of material.items) {
      if (
        (material.kind === "features" && item.url) ||
        (material.kind === "buttons" &&
          (item.description || item.buttons?.length))
      ) {
        return unavailable();
      }
      if (material.kind === "buttons") {
        projectButton(item);
      }
      for (const button of item.buttons ?? []) {
        projectButton(button);
      }
    }
  }

  private async insertNodes<T extends TMaterialTable>(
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

  private async insertLinks(edge: IRelation, links: INewLink[]) {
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

  private async insertFiles(
    edge: IRelation,
    records: { id: string; item: IPublicationMaterialItem }[],
  ) {
    const files = records.flatMap(({ id, item }) =>
      item.fileStorageModuleFileId
        ? [{ parentId: id, childId: item.fileStorageModuleFileId }]
        : [],
    );
    await this.insertLinks(edge, files);
  }

  private async insertButtons(
    arrayId: string,
    buttons: IPublicationMaterialButton[],
  ) {
    const ids = await this.insertNodes(
      Button,
      buttons.map(({ title, url }) => ({ title, url })),
    );
    await this.insertLinks(
      arrayButtons,
      ids.map((childId, orderIndex) => ({
        parentId: arrayId,
        childId,
        orderIndex,
      })),
    );
    await this.insertFiles(
      buttonFiles,
      ids.map((id, index) => ({ id, item: buttons[index] })),
    );
  }

  private async insertItemChildren(
    rows: { id: string; item: IPublicationMaterialItem }[],
    toButtons: IRelation,
    toFiles: IRelation,
  ) {
    await this.insertFiles(toFiles, rows);
    const buttonGroups = rows.flatMap(({ id, item }) =>
      item.buttons?.length ? [{ id, buttons: item.buttons }] : [],
    );
    const arrayIds = await this.insertNodes(
      ButtonsArray,
      buttonGroups.map(() => ({})),
    );
    await this.insertLinks(
      toButtons,
      arrayIds.map((childId, index) => ({
        parentId: buttonGroups[index].id,
        childId,
      })),
    );
    for (const [index, arrayId] of arrayIds.entries()) {
      await this.insertButtons(arrayId, buttonGroups[index].buttons);
    }
  }

  private async insert(widgetId: string, material: IPublicationMaterial) {
    const { kind, items } = material;
    switch (kind) {
      case "slider": {
        const sliderId = one(await this.insertNodes(Slider, [{}]));
        const slideIds = await this.insertNodes(
          Slide,
          items.map(({ title, description, url }) => ({
            title,
            description,
            url,
          })),
        );
        await this.insertLinks(widgetSliders, [
          { parentId: widgetId, childId: sliderId },
        ]);
        await this.insertLinks(
          sliderSlides,
          slideIds.map((childId, orderIndex) => ({
            parentId: sliderId,
            childId,
            orderIndex,
          })),
        );
        await this.insertItemChildren(
          slideIds.map((id, index) => ({ id, item: items[index] })),
          slideButtons,
          slideFiles,
        );
        break;
      }
      case "features": {
        const ids = await this.insertNodes(
          Feature,
          items.map(({ title, description }) => ({ title, description })),
        );
        await this.insertLinks(
          widgetFeatures,
          ids.map((childId, orderIndex) => ({
            parentId: widgetId,
            childId,
            orderIndex,
          })),
        );
        await this.insertItemChildren(
          ids.map((id, index) => ({ id, item: items[index] })),
          featureButtons,
          featureFiles,
        );
        break;
      }
      case "buttons": {
        const arrayId = one(await this.insertNodes(ButtonsArray, [{}]));
        await this.insertLinks(widgetButtons, [
          { parentId: widgetId, childId: arrayId },
        ]);
        const buttons = items.map((item) =>
          projectButton(item, item.fileStorageModuleFileId),
        );
        await this.insertButtons(arrayId, buttons);
        break;
      }
      case "media": {
        await this.insertFiles(widgetFiles, [
          { id: widgetId, item: one(items) },
        ]);
        break;
      }
      case "logotype": {
        const item = one(items);
        const id = one(
          await this.insertNodes(Logotype, [
            { title: item.title, url: item.url },
          ]),
        );
        await this.insertLinks(widgetLogotypes, [
          { parentId: widgetId, childId: id },
        ]);
        await this.insertFiles(logotypeFiles, [{ id, item }]);
        break;
      }
    }
  }

  async replace(widgetId: string, material: IPublicationMaterial | null) {
    if (material) {
      this.assertMaterial(material);
      await this.assertPrivateFiles([...publicationMaterialFileIds(material)]);
    }
    await this.find(widgetId);
    await this.db
      .delete(widgetFiles.table)
      .where(
        and(
          eq(widgetFiles.table.variant, variant),
          eq(widgetFiles.parent, widgetId),
        ),
      );
    // Foreign keys cascade to each deleted node's relation rows. File records stay with File Storage.
    for (const [table, ids] of [...this.ownedNodes.entries()].reverse()) {
      await this.db
        .delete(table)
        .where(and(eq(table.variant, variant), inArray(table.id, ids)));
    }
    if (material) {
      await this.insert(widgetId, material);
    }
  }
}
