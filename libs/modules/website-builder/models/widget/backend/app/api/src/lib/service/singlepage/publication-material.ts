import type { createModule } from "../module";
import {
  publicationMaterialLimits as limits,
  publicationMaterialFileIds,
} from "@sps/shared-utils";
import type { Service as FileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service";
import {
  type IPublicationMaterial,
  type IPublicationMaterialButton,
  type IPublicationMaterialItem,
} from "@sps/website-builder/models/widget/sdk/model";
import {
  Button,
  ButtonsArray,
  Feature,
  Logotype,
  Slide,
  Slider,
  widgetSliders,
  widgetFeatures,
  widgetButtons,
  widgetFiles,
  widgetLogotypes,
  sliderSlides,
  slideButtons,
  slideFiles,
  featureButtons,
  featureFiles,
  arrayButtons,
  buttonFiles,
  logotypeFiles,
  recordRoutes,
  type PublicationMaterialRepository,
  type TMaterialTable,
  type TRelationTable,
  type IRelation,
  type ILink,
} from "../../repository/publication-material";

interface IStoredButton {
  id: string;
  title?: Record<string, string | undefined> | null;
  url?: string | null;
}

interface IStoredItem extends IStoredButton {
  description?: Record<string, string | undefined> | null;
}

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

/** Reads or replaces one Widget's dedicated graph in the caller's transaction. */
export class PublicationMaterial {
  private readonly ownedNodes = new Map<TMaterialTable, string[]>();
  private readonly ownedLinks = new Map<TRelationTable, string[]>();
  private readonly fileIds = new Set<string>();

  constructor(
    private readonly repository: PublicationMaterialRepository,
    private readonly files: FileService,
    private readonly module: ReturnType<typeof createModule>,
  ) {}

  private async links(edge: IRelation, parentIds: string[]): Promise<ILink[]> {
    const links = await this.repository.links(
      edge,
      parentIds,
      limits.total + 1,
    );
    if (links.length > limits.total) {
      return unavailable();
    }
    this.ownedLinks.set(
      edge.table,
      links.map(({ id }) => id),
    );
    return links;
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
    const records = await this.repository.records(table, ids);
    const incoming = (
      await Promise.all(
        owners.map((owner) =>
          this.repository.incoming(owner, ids, limits.total + 1),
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

  private async insertFiles(
    edge: IRelation,
    records: { id: string; item: IPublicationMaterialItem }[],
  ) {
    const files = records.flatMap(({ id, item }) =>
      item.fileStorageModuleFileId
        ? [{ parentId: id, childId: item.fileStorageModuleFileId }]
        : [],
    );
    await this.repository.insertLinks(edge, files);
  }

  private async insertButtons(
    arrayId: string,
    buttons: IPublicationMaterialButton[],
  ) {
    const ids = await this.repository.insertNodes(
      Button,
      buttons.map(({ title, url }) => ({ title, url })),
    );
    await this.repository.insertLinks(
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
    const arrayIds = await this.repository.insertNodes(
      ButtonsArray,
      buttonGroups.map(() => ({})),
    );
    await this.repository.insertLinks(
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
        const sliderId = one(await this.repository.insertNodes(Slider, [{}]));
        const slideIds = await this.repository.insertNodes(
          Slide,
          items.map(({ title, description, url }) => ({
            title,
            description,
            url,
          })),
        );
        await this.repository.insertLinks(widgetSliders, [
          { parentId: widgetId, childId: sliderId },
        ]);
        await this.repository.insertLinks(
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
        const ids = await this.repository.insertNodes(
          Feature,
          items.map(({ title, description }) => ({ title, description })),
        );
        await this.repository.insertLinks(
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
        const arrayId = one(
          await this.repository.insertNodes(ButtonsArray, [{}]),
        );
        await this.repository.insertLinks(widgetButtons, [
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
          await this.repository.insertNodes(Logotype, [
            { title: item.title, url: item.url },
          ]),
        );
        await this.repository.insertLinks(widgetLogotypes, [
          { parentId: widgetId, childId: id },
        ]);
        await this.insertFiles(logotypeFiles, [{ id, item }]);
        break;
      }
    }
  }

  /** Only the explicit publication edit command retires the graph it created.
   * File endpoints are reusable. Remove their placements, never the files. */
  private async removeOwned() {
    const { slider, buttonsArray, feature, logotype } = this.module;
    const { slide } = slider.module;
    const { button } = buttonsArray.module;
    const services = new Map<
      TMaterialTable,
      { delete(input: { id: string }): Promise<unknown> }
    >([
      [Button, button],
      [ButtonsArray, buttonsArray],
      [Slide, slide],
      [Slider, slider],
      [Feature, feature],
      [Logotype, logotype],
      [widgetSliders.table, this.module.widgetsToSliders],
      [widgetFeatures.table, this.module.widgetsToFeatures],
      [widgetButtons.table, this.module.widgetsToButtonsArrays],
      [widgetFiles.table, this.module.widgetsToFileStorageModuleFiles],
      [widgetLogotypes.table, this.module.widgetsToLogotypes],
      [sliderSlides.table, slider.module.slidersToSlides],
      [slideButtons.table, slide.module.slidesToButtonsArrays],
      [slideFiles.table, slide.module.slidesToFileStorageModuleFiles],
      [featureButtons.table, feature.module.featuresToButtonsArrays],
      [featureFiles.table, feature.module.featuresToFileStorageModuleFiles],
      [arrayButtons.table, buttonsArray.module.buttonsArraysToButtons],
      [buttonFiles.table, button.module.buttonsToFileStorageModuleFiles],
      [logotypeFiles.table, logotype.module.logotypesToFileStorageModuleFiles],
    ]);
    // Delete links while both endpoints are still visible.
    for (const [table, ids] of [
      ...this.ownedNodes,
      ...this.ownedLinks,
    ].reverse()) {
      const service = services.get(table);
      if (!service) return unavailable();
      for (const id of ids) await service.delete({ id });
    }
  }

  async replace(widgetId: string, material: IPublicationMaterial | null) {
    if (material) {
      this.assertMaterial(material);
      await this.assertPrivateFiles([...publicationMaterialFileIds(material)]);
    }
    await this.find(widgetId);
    await this.removeOwned();
    if (material) {
      await this.insert(widgetId, material);
    }
  }
}
