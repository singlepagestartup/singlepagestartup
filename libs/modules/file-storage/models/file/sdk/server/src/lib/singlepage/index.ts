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
import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/file-storage/models/file/sdk/model";

import {
  action as createFromUrl,
  type IProps as ICreateFromUrlProps,
  type IResult as ICreateFromUrlResult,
} from "./actions/create-from-url";

import {
  action as generate,
  type IProps as IGenerateProps,
  type IResult as IGenerateResult,
} from "./actions/generate";
import {
  action as createPrivate,
  type IProps as ICreatePrivateProps,
  type IResult as ICreatePrivateResult,
} from "./actions/create-private";

export type IProps = {
  IPublicationContentProps: IPublicationContentProps;
  IContentProps: IContentProps;
  IGenerateProps: IGenerateProps;
  ICreateFromUrlProps: ICreateFromUrlProps;
  ICreatePrivateProps: ICreatePrivateProps;
};

export type IResult = {
  IPublicationContentResult: IPublicationContentResult;
  IContentResult: IContentResult;
  IGenerateResult: IGenerateResult;
  ICreateFromUrlResult: ICreateFromUrlResult;
  ICreatePrivateResult: ICreatePrivateResult;
};

export const api = {
  /** @summary Read the original media of a public article widget by file ID. Requires separate record and byte permissions. */
  publicationContent,
  /** @summary Download the file contents by ID using the caller's access to the stored file. */
  content,
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
  /** @summary Fetch an allowed remote URL and save the downloaded content as a file record. */
  createFromUrl,
  /** @summary Upload a file to private storage. Access to the stored content requires authorization. */
  createPrivate,
  /** @summary Generate a file from the supplied rendering parameters and return the stored file record. */
  generate,
};
