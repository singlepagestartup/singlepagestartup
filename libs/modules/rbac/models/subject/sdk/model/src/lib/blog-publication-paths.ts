import { route } from "./route";

export interface IPublicationLocation {
  language: string;
  socialModuleProfileId?: string;
  view?: "workspace" | "new" | "edit" | "products";
  articleId?: string;
}

export function publicationHref({
  language,
  socialModuleProfileId,
  view = "workspace",
  articleId,
}: IPublicationLocation) {
  const root = `/${encodeURIComponent(language)}/rbac/subjects/publications`;
  if (!socialModuleProfileId) return root;
  const profile = `${root}/${encodeURIComponent(socialModuleProfileId)}`;
  if (view === "edit" && articleId)
    return `${profile}/edit/${encodeURIComponent(articleId)}`;
  if (view === "products" || view === "new") return `${profile}/${view}`;
  return profile;
}

export interface IPublicationScope {
  id: string;
  socialModuleProfileId: string;
}

export interface IPublicationSelection {
  id: string;
  socialModuleProfileId?: string;
  articleId?: string;
}

export function articleWorkspacePath({
  id,
  socialModuleProfileId,
  articleId,
}: IPublicationSelection) {
  const path = `${route}/${encodeURIComponent(id)}/blog-module/articles/workspace`;
  const search = new URLSearchParams();
  if (socialModuleProfileId) search.set("profileId", socialModuleProfileId);
  if (articleId) search.set("articleId", articleId);
  return search.size ? `${path}?${search}` : path;
}

function profilePath({ id, socialModuleProfileId }: IPublicationScope) {
  return `${route}/${encodeURIComponent(id)}/social-module/profiles/${encodeURIComponent(socialModuleProfileId)}`;
}

export function articleAccessProductsPath(scope: IPublicationScope) {
  return `${profilePath(scope)}/blog-module/article-access-products`;
}

export function authorArticlesPath(
  scope: IPublicationScope,
  articleId?: string,
) {
  const path = `${profilePath(scope)}/blog-module/articles`;
  return articleId ? `${path}/${encodeURIComponent(articleId)}` : path;
}
