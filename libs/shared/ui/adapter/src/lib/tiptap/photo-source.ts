import {
  NEXT_PUBLIC_API_SERVICE_URL,
  publicPublicationImageId,
  publicPublicationVideoId,
  publicationDraftImageId,
} from "@sps/shared-utils";

export type TResolvePhotoSrc = (src: string) => string | undefined;

export function acceptsMediaSource(
  value: unknown,
  kind: "image" | "video",
): value is string {
  return (
    typeof value === "string" &&
    Boolean(
      publicationDraftImageId(value) ||
      (kind === "video"
        ? publicPublicationVideoId(value)
        : publicPublicationImageId(value)),
    )
  );
}

export function mediaSource(
  value: unknown,
  kind: "image" | "video",
  resolve?: TResolvePhotoSrc,
) {
  if (!acceptsMediaSource(value, kind)) return undefined;

  if (!publicationDraftImageId(value)) {
    if (!URL.canParse(NEXT_PUBLIC_API_SERVICE_URL)) return undefined;
    const api = new URL(NEXT_PUBLIC_API_SERVICE_URL);
    if (api.protocol !== "http:" && api.protocol !== "https:") return undefined;
    return new URL(value, api.origin).href;
  }

  if (!resolve || typeof window === "undefined") return undefined;
  const preview = resolve(value);
  if (!preview || !URL.canParse(preview)) return undefined;
  const blob = new URL(preview);
  return blob.protocol === "blob:" && blob.origin === window.location.origin
    ? blob.href
    : undefined;
}
