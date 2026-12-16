import {
  NEXT_PUBLIC_API_SERVICE_URL,
  publicPublicationImageId,
  publicationDraftImageId,
} from "@sps/shared-utils";

export type TResolvePhotoSrc = (src: string) => string | undefined;

export function acceptsPhotoSource(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Boolean(publicPublicationImageId(value) || publicationDraftImageId(value))
  );
}

export function photoSource(value: unknown, resolve?: TResolvePhotoSrc) {
  if (!acceptsPhotoSource(value)) return undefined;

  if (publicPublicationImageId(value)) {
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
