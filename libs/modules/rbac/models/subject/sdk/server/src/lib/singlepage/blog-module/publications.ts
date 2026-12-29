import {
  publicationMediaFields,
  publicationWorkspacePath,
  publicationProductsPath,
  publicationsPath,
  type IPublicationScope,
  type IPublicationSelection,
  type IPublicationCreateInput,
  type IPublicationUpdateInput,
  type IPublicationWidgetInput,
  type IPublicationFileInput,
  type IPublicationInlineImageInput,
  type IPublicationProductCreateInput,
  type IPublicationWorkspace,
  type IPublicationDetail,
  type IPublicationProduct,
  type IPublicationProductsContext,
} from "@sps/rbac/models/subject/sdk/model";
import { privateRequest as request, type IRequest } from "../private-request";
export type { IRequest } from "../private-request";

export interface ICreate<T> extends IRequest, IPublicationScope {
  data: T;
}

export interface IEdit<T> extends ICreate<T> {
  articleId: string;
}

export interface IDeletePublication extends IRequest, IPublicationScope {
  articleId: string;
  cascade?: boolean;
}

export interface IInlineImageUploads {
  inlineImages?: IPublicationInlineImageInput[];
}

function publicationBody<T>(
  data: T,
  inlineImages?: IPublicationInlineImageInput[],
) {
  if (!inlineImages?.length) {
    return data;
  }
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  for (const { id, file, kind } of inlineImages) {
    body.append(publicationMediaFields[kind ?? "image"] + ":" + id, file);
  }
  return body;
}

export function publicationWorkspace(props: IRequest & IPublicationSelection) {
  return request<IPublicationWorkspace>(publicationWorkspacePath(props), props);
}

export function publicationProducts(props: IRequest & IPublicationScope) {
  return request<IPublicationProductsContext>(
    publicationProductsPath(props),
    props,
  );
}

export function createPublicationProduct(
  props: ICreate<IPublicationProductCreateInput>,
) {
  return request<IPublicationProduct>(
    publicationProductsPath(props),
    props,
    "POST",
    props.data,
  );
}

export function createPublication(
  props: ICreate<IPublicationCreateInput> & IInlineImageUploads,
) {
  return request<IPublicationDetail>(
    publicationsPath(props),
    props,
    "POST",
    publicationBody(props.data, props.inlineImages),
  );
}

export function updatePublication(
  props: IEdit<IPublicationUpdateInput> & IInlineImageUploads,
) {
  return request<IPublicationDetail>(
    publicationsPath(props, props.articleId),
    props,
    "PATCH",
    publicationBody(props.data, props.inlineImages),
  );
}

export function deletePublication(props: IDeletePublication) {
  if (props.cascade !== undefined && typeof props.cascade !== "boolean") {
    throw new TypeError("Expected a boolean cascade option");
  }
  const path = publicationsPath(props, props.articleId);
  return request<{ id: string }>(
    props.cascade ? path + "?cascade=true" : path,
    props,
    "DELETE",
  );
}

export function createPublicationWidget(props: IEdit<IPublicationWidgetInput>) {
  return request<IPublicationDetail>(
    `${publicationsPath(props, props.articleId)}/widgets`,
    props,
    "POST",
    props.data,
  );
}

export function updatePublicationWidget(
  props: IEdit<IPublicationWidgetInput> & { placementId: string },
) {
  return request<IPublicationDetail>(
    `${publicationsPath(props, props.articleId)}/widgets/${encodeURIComponent(props.placementId)}`,
    props,
    "PATCH",
    props.data,
  );
}

export function uploadPublicationFile(props: IEdit<IPublicationFileInput>) {
  const body = new FormData();
  body.set("file", props.data.file);
  body.set("orderIndex", String(props.data.orderIndex));
  if (props.data.purpose) body.set("purpose", props.data.purpose);
  return request<IPublicationDetail>(
    `${publicationsPath(props, props.articleId)}/files`,
    props,
    "POST",
    body,
  );
}
