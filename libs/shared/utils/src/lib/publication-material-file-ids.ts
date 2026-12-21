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
