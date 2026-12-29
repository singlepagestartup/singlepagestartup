export const editorPhotoMimeTypes: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

export const editorPhotoExtensions = [
  ".jpg",
  ...editorPhotoMimeTypes.map((type) => type.replace("image/", ".")),
];

export const editorPhotoAccept = [
  ...editorPhotoMimeTypes,
  ...editorPhotoExtensions,
].join(",");
