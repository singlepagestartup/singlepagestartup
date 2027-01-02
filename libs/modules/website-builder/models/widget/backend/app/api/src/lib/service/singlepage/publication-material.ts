import {
  publicationMaterialLimits as limits,
  publicationMaterialFileIds,
  type IPublicationMaterial,
  type IPublicationMaterialButton,
  type IPublicationMaterialItem,
} from "@sps/website-builder/models/widget/sdk/model";
import type { createServices } from "@sps/website-builder/backend/app/api/src/lib/services";
import type { Service as FileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service";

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

import type { IPublicationLink as ILink } from "@sps/website-builder/backend/app/api/src/lib/publication-service";
type TNode =
  "button" | "buttonsArray" | "feature" | "logotype" | "slide" | "slider";
type TRelation =
  | "widgetsToSliders"
  | "widgetsToFeatures"
  | "widgetsToButtonsArrays"
  | "widgetsToFileStorageModuleFiles"
  | "widgetsToLogotypes"
  | "slidersToSlides"
  | "slidesToButtonsArrays"
  | "slidesToFileStorageModuleFiles"
  | "featuresToButtonsArrays"
  | "featuresToFileStorageModuleFiles"
  | "buttonsArraysToButtons"
  | "buttonsToFileStorageModuleFiles"
  | "logotypesToFileStorageModuleFiles";
const recordRoutes = {
  button: buttonRoute,
  buttonsArray: buttonsArrayRoute,
  feature: featureRoute,
  logotype: logotypeRoute,
  slide: slideRoute,
  slider: sliderRoute,
  buttonsArraysToButtons: buttonsArraysToButtonsRoute,
  buttonsToFileStorageModuleFiles: buttonsToFilesRoute,
  featuresToButtonsArrays: featuresToButtonsArraysRoute,
  featuresToFileStorageModuleFiles: featuresToFilesRoute,
  logotypesToFileStorageModuleFiles: logotypesToFilesRoute,
  slidersToSlides: slidersToSlidesRoute,
  slidesToButtonsArrays: slidesToButtonsArraysRoute,
  slidesToFileStorageModuleFiles: slidesToFilesRoute,
  widgetsToButtonsArrays: widgetsToButtonsArraysRoute,
  widgetsToFeatures: widgetsToFeaturesRoute,
  widgetsToFileStorageModuleFiles: widgetsToFilesRoute,
  widgetsToLogotypes: widgetsToLogotypesRoute,
  widgetsToSliders: widgetsToSlidersRoute,
} satisfies Record<TNode | TRelation, string>;

interface IStoredButton {
  id: string;
  title?: Record<string, string | undefined> | null;
  url?: string | null;
}

interface IStoredItem extends IStoredButton {
  description?: Record<string, string | undefined> | null;
}

const buttonsArrayOwners: TRelation[] = [
  "widgetsToButtonsArrays",
  "slidesToButtonsArrays",
  "featuresToButtonsArrays",
];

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

/** Reads or replaces one Widget's dedicated graph in the caller's transaction. */
export class PublicationMaterial {
  private readonly ownedNodes = new Map<TNode, string[]>();
  private readonly ownedLinks = new Map<TRelation, string[]>();
  private readonly fileIds = new Set<string>();

  constructor(
    private readonly files: FileService,
    private readonly services: ReturnType<typeof createServices>,
  ) {}

  private async links(edge: TRelation, parentIds: string[]): Promise<ILink[]> {
    const links = await this.services[edge].publicationLinks(
      parentIds,
      limits.total + 1,
    );
    if (links.length > limits.total) {
      return unavailable();
    }
    this.ownedLinks.set(
      edge,
      links.map(({ id }) => id),
    );
    return links;
  }

  private async owned(
    table: TNode,
    links: ILink[],
    owners: TRelation[],
  ): Promise<IStoredItem[]> {
    if (!links.length) {
      return [];
    }
    const ids = links.map(({ childId }) => childId);
    if (new Set(ids).size !== ids.length) {
      return unavailable();
    }
    const records = await this.services[table].publicationNodes(ids);
    const incoming = (
      await Promise.all(
        owners.map((owner) =>
          this.services[owner].incomingPublicationLinks(ids, limits.total + 1),
        ),
      )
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
    const files = await this.files.privateContent.metadataByIds(ids);
    if (files.length !== ids.length) {
      return unavailable();
    }
  }

  private async readButtons(arrays: ILink[]) {
    const rows = await this.owned("buttonsArray", arrays, buttonsArrayOwners);
    const links = await this.links(
      "buttonsArraysToButtons",
      rows.map(({ id }) => id),
    );
    const buttons = await this.owned("button", links, [
      "buttonsArraysToButtons",
    ]);
    const files = this.fileLinks(
      await this.links(
        "buttonsToFileStorageModuleFiles",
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
    toButtons: TRelation,
    toFiles: TRelation,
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
      const route = recordRoutes[table];
      if (!route) {
        return unavailable();
      }
      for (const id of ids) {
        paths.push(`${route}/${id}`);
      }
    }
    return paths.sort();
  }

  async find(widgetId: string): Promise<IPublicationMaterial | undefined> {
    const root = [widgetId];
    const [sliders, features, buttons, files, logotypes] = await Promise.all([
      this.links("widgetsToSliders", root),
      this.links("widgetsToFeatures", root),
      this.links("widgetsToButtonsArrays", root),
      this.links("widgetsToFileStorageModuleFiles", root),
      this.links("widgetsToLogotypes", root),
    ]);
    const kinds = [sliders, features, buttons, files, logotypes].filter(
      (links) => links.length,
    );
    if (kinds.length > 1) {
      return unavailable();
    }
    let material: IPublicationMaterial;
    if (sliders.length) {
      const slider = one(
        await this.owned("slider", sliders, ["widgetsToSliders"]),
      );
      const links = await this.links("slidersToSlides", [slider.id]);
      const rows = await this.owned("slide", links, ["slidersToSlides"]);
      material = {
        kind: "slider",
        items: await this.readItems(
          rows,
          "slidesToButtonsArrays",
          "slidesToFileStorageModuleFiles",
        ),
      };
    } else if (features.length) {
      const rows = await this.owned("feature", features, ["widgetsToFeatures"]);
      material = {
        kind: "features",
        items: await this.readItems(
          rows,
          "featuresToButtonsArrays",
          "featuresToFileStorageModuleFiles",
        ),
      };
    } else if (buttons.length) {
      const array = one(buttons);
      const groups = await this.readButtons(buttons);
      material = { kind: "buttons", items: groups.get(array.childId) ?? [] };
    } else if (files.length) {
      material = {
        kind: "media",
        items: files.map(({ id, childId, description }) => {
          this.fileIds.add(childId);
          return {
            relationId: id,
            fileStorageModuleFileId: childId,
            ...(description && { description }),
          };
        }),
      };
    } else if (logotypes.length) {
      const logotype = one(
        await this.owned("logotype", logotypes, ["widgetsToLogotypes"]),
      );
      const byLogotype = this.fileLinks(
        await this.links("logotypesToFileStorageModuleFiles", [logotype.id]),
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
    if (material.kind === "logotype") {
      const item = one(material.items);
      if (
        item.description ||
        item.buttons?.length ||
        (!localized(item.title) && !item.fileStorageModuleFileId)
      ) {
        return unavailable();
      }
    }
    for (const item of material.items) {
      if (
        (material.kind === "media" &&
          (!item.fileStorageModuleFileId ||
            item.title ||
            item.url ||
            item.buttons?.length)) ||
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

  private async insertFiles(
    edge: TRelation,
    records: { id: string; item: IPublicationMaterialItem }[],
  ) {
    const files = records.flatMap(({ id, item }) =>
      item.fileStorageModuleFileId
        ? [{ parentId: id, childId: item.fileStorageModuleFileId }]
        : [],
    );
    await this.services[edge].createPublicationLinks(files);
  }

  private async insertButtons(
    arrayId: string,
    buttons: IPublicationMaterialButton[],
  ) {
    const ids = await this.services.button.createPublicationNodes(
      buttons.map(({ title, url }) => ({ title, url })),
    );
    await this.services.buttonsArraysToButtons.createPublicationLinks(
      ids.map((childId, orderIndex) => ({
        parentId: arrayId,
        childId,
        orderIndex,
      })),
    );
    await this.insertFiles(
      "buttonsToFileStorageModuleFiles",
      ids.map((id, index) => ({ id, item: buttons[index] })),
    );
  }

  private async insertItemChildren(
    rows: { id: string; item: IPublicationMaterialItem }[],
    toButtons: TRelation,
    toFiles: TRelation,
  ) {
    await this.insertFiles(toFiles, rows);
    const buttonGroups = rows.flatMap(({ id, item }) =>
      item.buttons?.length ? [{ id, buttons: item.buttons }] : [],
    );
    const arrayIds = await this.services.buttonsArray.createPublicationNodes(
      buttonGroups.map(() => ({})),
    );
    await this.services[toButtons].createPublicationLinks(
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
        const sliderId = one(
          await this.services.slider.createPublicationNodes([{}]),
        );
        const slideIds = await this.services.slide.createPublicationNodes(
          items.map(({ title, description, url }) => ({
            title,
            description,
            url,
          })),
        );
        await this.services.widgetsToSliders.createPublicationLinks([
          { parentId: widgetId, childId: sliderId },
        ]);
        await this.services.slidersToSlides.createPublicationLinks(
          slideIds.map((childId, orderIndex) => ({
            parentId: sliderId,
            childId,
            orderIndex,
          })),
        );
        await this.insertItemChildren(
          slideIds.map((id, index) => ({ id, item: items[index] })),
          "slidesToButtonsArrays",
          "slidesToFileStorageModuleFiles",
        );
        break;
      }
      case "features": {
        const ids = await this.services.feature.createPublicationNodes(
          items.map(({ title, description }) => ({ title, description })),
        );
        await this.services.widgetsToFeatures.createPublicationLinks(
          ids.map((childId, orderIndex) => ({
            parentId: widgetId,
            childId,
            orderIndex,
          })),
        );
        await this.insertItemChildren(
          ids.map((id, index) => ({ id, item: items[index] })),
          "featuresToButtonsArrays",
          "featuresToFileStorageModuleFiles",
        );
        break;
      }
      case "buttons": {
        const arrayId = one(
          await this.services.buttonsArray.createPublicationNodes([{}]),
        );
        await this.services.widgetsToButtonsArrays.createPublicationLinks([
          { parentId: widgetId, childId: arrayId },
        ]);
        const buttons = items.map((item) =>
          projectButton(item, item.fileStorageModuleFileId),
        );
        await this.insertButtons(arrayId, buttons);
        break;
      }
      case "media": {
        await this.services.widgetsToFileStorageModuleFiles.createPublicationLinks(
          items.map((item, orderIndex) => ({
            parentId: widgetId,
            childId: item.fileStorageModuleFileId!,
            orderIndex,
            description: item.description,
          })),
        );
        break;
      }
      case "logotype": {
        const item = one(items);
        const id = one(
          await this.services.logotype.createPublicationNodes([
            { title: item.title, url: item.url },
          ]),
        );
        await this.services.widgetsToLogotypes.createPublicationLinks([
          { parentId: widgetId, childId: id },
        ]);
        await this.insertFiles("logotypesToFileStorageModuleFiles", [
          { id, item },
        ]);
        break;
      }
    }
  }

  async replace(widgetId: string, material: IPublicationMaterial | null) {
    if (material) {
      this.assertMaterial(material);
      await this.assertPrivateFiles([...publicationMaterialFileIds(material)]);
    }
    if (await this.find(widgetId)) {
      // An edit can reuse the same file in the replacement. Retire only the
      // validated composition, with links first while both endpoints are visible.
      for (const [table, ids] of [...this.ownedLinks, ...this.ownedNodes]) {
        if (!ids.length) continue;
        const service = this.services[table];
        for (const id of ids) {
          if (!(await service.delete({ id }))) return unavailable();
        }
      }
    }
    if (material) {
      await this.insert(widgetId, material);
    }
  }
}
