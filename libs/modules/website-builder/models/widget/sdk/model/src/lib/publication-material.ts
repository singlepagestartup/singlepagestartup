export const publicationMaterialLimits = {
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

export function publicationMaterialFileIds(material: IMaterialFileReferences) {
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

export interface IPublicationMaterialButton {
  relationId?: string;
  title: TMaterialText;
  url: string;
  fileStorageModuleFileId?: string;
}

export interface IPublicationMaterialItem {
  relationId?: string;
  title?: TMaterialText;
  description?: TMaterialText;
  url?: string;
  fileStorageModuleFileId?: string;
  buttons?: IPublicationMaterialButton[];
}

/** One owned Website Builder composition. File references are authorized separately. */
export interface IPublicationMaterial {
  kind: "slider" | "features" | "buttons" | "media" | "logotype";
  items: IPublicationMaterialItem[];
}

/** A carousel of standalone files uses the slide order without a card around each file. */
export function isPublicationGallery(material: IPublicationMaterial) {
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

export function publicationMaterialInput(
  material: IPublicationMaterial | null | undefined,
): IPublicationMaterial | null | undefined {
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
