export {
  publicationMaterialFileIds,
  publicationMaterialLimits,
} from "@sps/shared-utils";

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
        !item.title &&
        !item.description &&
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
