import type { ReactNode } from "react";
import type { FilePreviewKind } from "@sps/shared-frontend-client-utils";

export interface IFilePreviewProps {
  language?: string;
  name: string;
  displayName?: string;
  imageAlt?: string;
  imageTitle?: string;
  mimeType?: string | null;
  extension?: string | null;
  src?: string;
  /** Same-origin authorized stream for native playback and downloads. */
  streamSrc?: string;
  /** Play videos from streamSrc without offering a download or a Blob fallback. */
  videoPlaybackOnly?: boolean;
  localFile?: File;
  /** A client reader for stored text; mounted only while the dialog is open. */
  textContent?: ReactNode;
  onDownload?: (signal?: AbortSignal, maxBytes?: number) => Promise<Blob>;
  layout?: "card" | "row" | "message" | "rail" | "gallery" | "inline";
  showDownload?: boolean;
  availability?: "preview" | "download-only" | "unavailable";
  className?: string;
  thumbnailClassName?: string;
}

export interface IFilePreviewTextProps {
  language?: string;
  text: string;
  kind: FilePreviewKind;
}

export interface ILocalTextProps {
  language?: string;
  file: Blob;
  kind: FilePreviewKind;
}

export interface IMarkdownLinkProps {
  href?: string;
  children?: ReactNode;
}

export interface IMarkdownImageProps {
  alt?: string;
}

export interface IPdfPreviewProps {
  language?: string;
  name: string;
  localFile?: File;
  onDownload?: (signal?: AbortSignal) => Promise<Blob>;
}

export interface IHtmlPreviewProps {
  text: string;
  language?: string;
}
