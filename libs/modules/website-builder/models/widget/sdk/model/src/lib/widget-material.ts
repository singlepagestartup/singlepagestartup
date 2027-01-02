export const widgetMaterialLimits = {
  items: 20,
  buttonsPerItem: 8,
  total: 40,
  title: 160,
  description: 4000,
  url: 2048,
} as const;

interface IFileReference {
  fileStorageModuleFileId?: string;
}

interface IMaterialFileReferences {
  items: Array<IFileReference & { buttons?: IFileReference[] }>;
}

export function widgetMaterialFileIds(material: IMaterialFileReferences) {
  const ids = new Set<string>();
  for (const item of material.items) {
    if (item.fileStorageModuleFileId) {
      ids.add(item.fileStorageModuleFileId);
    }
    for (const button of item.buttons ?? []) {
      if (button.fileStorageModuleFileId) {
        ids.add(button.fileStorageModuleFileId);
      }
    }
  }
  return ids;
}

type TMaterialText = Partial<Record<"ru" | "en", string>>;

export interface IWidgetMaterialButton {
  relationId?: string;
  title: TMaterialText;
  url: string;
  fileStorageModuleFileId?: string;
}

export interface IWidgetMaterialItem {
  relationId?: string;
  title?: TMaterialText;
  description?: TMaterialText;
  url?: string;
  fileStorageModuleFileId?: string;
  buttons?: IWidgetMaterialButton[];
}

/** One owned Website Builder composition. File references are authorized separately. */
export interface IWidgetMaterial {
  kind: "slider" | "features" | "buttons" | "media" | "logotype";
  items: IWidgetMaterialItem[];
}

/** A carousel of standalone files uses the slide order without a card around each file. */
export function isWidgetGallery(material: IWidgetMaterial) {
  return (
    material.kind === "slider" &&
    material.items.every(
      (item) =>
        item.fileStorageModuleFileId &&
        !Object.values(item.title ?? {}).some(Boolean) &&
        !Object.values(item.description ?? {}).some(Boolean) &&
        !item.url &&
        !item.buttons?.length,
    )
  );
}

export function widgetMaterialInput(
  material: IWidgetMaterial | null | undefined,
): IWidgetMaterial | null | undefined {
  if (!material) {
    return material;
  }
  return {
    kind: material.kind,
    items: material.items.map(({ relationId, buttons, ...item }) => ({
      ...item,
      ...(buttons && {
        buttons: buttons.map(({ relationId, ...button }) => button),
      }),
    })),
  };
}
