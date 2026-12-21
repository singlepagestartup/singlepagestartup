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
