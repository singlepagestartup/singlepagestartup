"use client";
import {
  action as publicationContent,
  type IProps as IPublicationContentProps,
  type IResult as IPublicationContentResult,
} from "./publication-content";
import {
  action as content,
  type IProps as IContentProps,
  type IResult as IContentResult,
} from "./content";

import {
  IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/file-storage/models/file/sdk/model";
import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  action as download,
  type IProps as IDownloadProps,
  type IResult as IDownloadResult,
} from "./download";
import {
  action as previewText,
  type IProps as IPreviewTextProps,
  type IResult as IPreviewTextResult,
} from "./preview-text";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {
  IPublicationContentProps: IPublicationContentProps;
  IContentProps: IContentProps;
  IPreviewTextProps: IPreviewTextProps;
  IDownloadProps: IDownloadProps;
};

export type IResult = {
  IPublicationContentResult: IPublicationContentResult;
  IContentResult: IContentResult;
  IPreviewTextResult: IPreviewTextResult;
  IDownloadResult: IDownloadResult;
};

export const api = {
  /** @summary Read the original media of a public article widget by file ID. Requires separate record and byte permissions. */
  publicationContent,
  content,
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  previewText,
  download,
};
