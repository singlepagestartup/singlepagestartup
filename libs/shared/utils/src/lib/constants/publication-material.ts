export const publicationMaterialLimits = {
  items: 20,
  buttonsPerItem: 8,
  total: 40,
  title: 160,
  description: 4000,
  url: 2048,
} as const;

export const publicationPhotoMimeTypes: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

export const publicationPhotoExtensions = [
  ".jpg",
  ...publicationPhotoMimeTypes.map((type) => type.replace("image/", ".")),
];

export const publicationPhotoAccept = [
  ...publicationPhotoMimeTypes,
  ...publicationPhotoExtensions,
].join(",");
