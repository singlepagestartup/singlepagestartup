import {
  articleMediaFields,
  articleAccessProductCreateSchema,
  articleWidgetSchema,
  articleWidgetUpdateSchema,
  articleCoverSchema,
  articleAccessProductsSchema,
  articleWidgetOrderSchema,
  articleWidgetVisibilitySchema,
  articleUpdateSchema,
  authorArticleCreateSchema,
  articleWorkspacePath,
  articleAccessProductsPath,
  authorArticlesPath,
  type IArticleAuthorScope,
  type IArticleSelection,
  type IAuthorArticleCreateInput,
  type IArticleUpdateInput,
  type IArticleCoverInput,
  type IArticleAccessProductsInput,
  type IArticleWidgetOrderInput,
  type IArticleWidgetVisibilityInput,
  type IArticleWidgetInput,
  type IArticleWidgetUpdateInput,
  type IArticleWidget,
  type IArticleFileInput,
  type IArticleInlineImageInput,
  type IArticleAccessProductCreateInput,
  type IArticleWorkspace,
  type IArticleDetail,
  type IArticleAccessProduct,
  type IArticleAccessProductsContext,
} from "@sps/rbac/models/subject/sdk/model";
import {
  privateRequest as request,
  type IRequest,
} from "../../private-request";
export type { IRequest } from "../../private-request";

export interface ICreate<T> extends IRequest, IArticleAuthorScope {
  data: T;
}

export interface IEdit<T> extends ICreate<T> {
  articleId: string;
}

export interface IDeleteArticle extends IRequest, IArticleAuthorScope {
  articleId: string;
  cascade?: boolean;
}

export interface IInlineImageUploads {
  inlineImages?: IArticleInlineImageInput[];
}

function articleBody<T>(data: T, inlineImages?: IArticleInlineImageInput[]) {
  if (!inlineImages?.length) {
    return data;
  }
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  for (const { id, file, kind } of inlineImages) {
    body.append(articleMediaFields[kind ?? "image"] + ":" + id, file);
  }
  return body;
}

/**
 * @summary Read My publications. With no selection, list the caller's author profiles. Pass socialModuleProfileId to list that profile's articles, including drafts. Add articleId to load one article for editing.
 * @mcpReadOnly
 */
export function articleWorkspace(props: IRequest & IArticleSelection) {
  return request<IArticleWorkspace>(articleWorkspacePath(props), props);
}

/**
 * @summary List eligible access products, stores and currencies for the selected author profile when setting up a private publication.
 * @mcpReadOnly
 */
export function socialModuleProfileFindByIdBlogModuleArticleAccessProductFind(
  props: IRequest & IArticleAuthorScope,
) {
  return request<IArticleAccessProductsContext>(
    articleAccessProductsPath(props),
    props,
  );
}

/** @summary Create a one-time purchase or subscription product in a store to control paid access to private publications. */
export function createArticleAccessProduct(
  props: ICreate<IArticleAccessProductCreateInput>,
) {
  return request<IArticleAccessProduct>(
    articleAccessProductsPath(props),
    props,
    "POST",
    createArticleAccessProduct.dataSchema.parse(props.data),
  );
}
createArticleAccessProduct.dataSchema = articleAccessProductCreateSchema;

/** @summary Create an author-only draft under an owned profile from articleWorkspace. Use localized title, subtitle and description (public SEO teaser only). Add each body block with createArticleWidget. Retry identical content with the same requestId UUID. */
export function createArticle(props: ICreate<IAuthorArticleCreateInput>) {
  return request<IArticleDetail>(
    authorArticlesPath(props),
    props,
    "POST",
    createArticle.dataSchema.parse(props.data),
  );
}
createArticle.dataSchema = authorArticleCreateSchema;

/** @summary Update an owned article under the selected profile. Send any of title, subtitle, description (public TipTap teaser), slug, seo or status. Omitted fields stay unchanged. Send {} to clear seo. Set status to published only on request after saving widgets, or draft to revoke guest and buyer access. Guests see only the public blocks. */
export function updateArticle(props: IEdit<IArticleUpdateInput>) {
  return request<IArticleDetail>(
    authorArticlesPath(props, props.articleId),
    props,
    "PATCH",
    updateArticle.dataSchema.parse(props.data),
  );
}
updateArticle.dataSchema = articleUpdateSchema;

/** @summary Remove an article owned by the selected author profile. Review dependent records before requesting cascade. */
export function deleteArticle(props: IDeleteArticle) {
  if (props.cascade !== undefined && typeof props.cascade !== "boolean") {
    throw new TypeError("Expected a boolean cascade option");
  }
  const path = authorArticlesPath(props, props.articleId);
  return request<{ id: string }>(
    props.cascade ? path + "?cascade=true" : path,
    props,
    "DELETE",
  );
}

/** @summary Add one ordered Website Builder body block to an owned article, including drafts. Choose visibility public or private per block. A block can contain localized TipTap text followed by photos uploaded with uploadArticleFile. Use material.kind "media" with fileStorageModuleFileId and optional localized description on each item. Use separate blocks for sliders, buttons, features and logotypes. */
export function createArticleWidget(props: IEdit<IArticleWidgetInput>) {
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/widgets`,
    props,
    "POST",
    createArticleWidget.dataSchema.parse(props.data),
  );
}
createArticleWidget.dataSchema = articleWidgetSchema;

/** @summary Edit one Website Builder block of an owned article by placementId. Attach an image or several photos below the text with material.kind "media". Send the full ordered items list including earlier photos, each with fileStorageModuleFileId from uploadArticleFile and optional localized description. Omit title and description to keep the widget text. Set material to null to remove it. Order and visibility are separate actions. */
export function updateArticleWidget(
  props: IEdit<IArticleWidgetUpdateInput> & { placementId: string },
) {
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/widgets/${encodeURIComponent(props.placementId)}`,
    props,
    "PATCH",
    updateArticleWidget.dataSchema.parse(props.data),
  );
}
updateArticleWidget.dataSchema = articleWidgetUpdateSchema;

/** @summary Upload a file for an owned article. Set purpose to material for a widget or download for a downloadable file. Use the returned file ID in the widget material. Standalone attachments stay restricted. */
export function uploadArticleFile(props: IEdit<IArticleFileInput>) {
  const body = new FormData();
  body.set("file", props.data.file);
  body.set("orderIndex", String(props.data.orderIndex));
  if (props.data.purpose) body.set("purpose", props.data.purpose);
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/files`,
    props,
    "POST",
    body,
  );
}

export interface IArticleRequest extends IRequest, IArticleAuthorScope {
  articleId: string;
}
export interface IArticlePlacementRequest extends IArticleRequest {
  placementId: string;
}

/** @summary Set the public link preview cover of an owned article. To reuse an image from a public widget of this published article, pass only data.fileStorageModuleFileId. This creates a separate public copy that stays public if the widget is later locked. For a new upload match data.coverUploadId to one inlineImages ID. Pass coverUploadId null to detach the cover. */
export function updateArticleCover(
  props: IEdit<IArticleCoverInput> & IInlineImageUploads,
) {
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/cover`,
    props,
    "PATCH",
    articleBody(
      updateArticleCover.dataSchema.parse(props.data),
      props.inlineImages,
    ),
  );
}
updateArticleCover.dataSchema = articleCoverSchema;

/** @summary Set the author’s access products for restricted widgets. Pass an empty productIds array for author-only access. Public widgets stay public. */
export function updateArticleAccessProducts(
  props: IEdit<IArticleAccessProductsInput>,
) {
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/access-products`,
    props,
    "PATCH",
    updateArticleAccessProducts.dataSchema.parse(props.data),
  );
}
updateArticleAccessProducts.dataSchema = articleAccessProductsSchema;

/**
 * @summary List an owned article’s Website Builder widgets in order, including placementId, websiteBuilderModuleWidgetId, orderIndex, visibility and content.
 * @mcpReadOnly
 */
export function socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind(
  props: IArticleRequest,
) {
  return request<IArticleWidget[]>(
    `${authorArticlesPath(props, props.articleId)}/widgets`,
    props,
    "GET",
  );
}

/**
 * @summary Read one Website Builder widget of the owned article by its placementId from socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind.
 * @mcpReadOnly
 */
export function socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFindById(
  props: IArticlePlacementRequest,
) {
  return request<IArticleWidget>(
    `${authorArticlesPath(props, props.articleId)}/widgets/${encodeURIComponent(props.placementId)}`,
    props,
    "GET",
  );
}

/** @summary Reorder all widgets of the selected article. Supply each placementId exactly once, in final display order. */
export function reorderArticleWidgets(props: IEdit<IArticleWidgetOrderInput>) {
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/widget-order`,
    props,
    "PATCH",
    reorderArticleWidgets.dataSchema.parse(props.data),
  );
}
reorderArticleWidgets.dataSchema = articleWidgetOrderSchema;

/** @summary Choose public or private for just this placement. Draft widgets stay author-only until published. Checks the author and widget ownership. */
export function updateArticleWidgetVisibility(
  props: IEdit<IArticleWidgetVisibilityInput> & { placementId: string },
) {
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/widgets/${encodeURIComponent(props.placementId)}/visibility`,
    props,
    "PATCH",
    updateArticleWidgetVisibility.dataSchema.parse(props.data),
  );
}
updateArticleWidgetVisibility.dataSchema = articleWidgetVisibilitySchema;

/** @summary Remove this placement from the author’s article and delete its exclusively owned widget and nested content. */
export function deleteArticleWidget(props: IArticlePlacementRequest) {
  return request<IArticleDetail>(
    `${authorArticlesPath(props, props.articleId)}/widgets/${encodeURIComponent(props.placementId)}`,
    props,
    "DELETE",
  );
}
