import { z } from "zod";
import { route } from "./route";

export interface IArticlePrivateFiles {
  files: Array<{
    id: string;
    name: string;
    mimeType: string;
    orderIndex: number;
    roles: Array<{ id: string; title: string; methods: ("GET" | "HEAD")[] }>;
  }>;
}

const privateFileId = z.uuid().toLowerCase();
export const articlePrivateFileFindSchema = z.strictObject({
  articleId: privateFileId,
});
export const articlePrivateFileCreateSchema = z.strictObject({
  roleId: privateFileId,
  orderIndex: z.int().min(0).max(2147483647),
});
export const articlePrivateFileRoleCreateSchema = z.strictObject({
  articleId: privateFileId,
  fileId: privateFileId,
  roleId: privateFileId,
});
export const articlePrivateFileRoleDeleteSchema =
  articlePrivateFileRoleCreateSchema;

export type IArticlePrivateFileCreate = z.input<
  typeof articlePrivateFileCreateSchema
>;
export type IArticlePrivateFileRole = z.input<
  typeof articlePrivateFileRoleCreateSchema
>;
export function articlePrivateFilesPath(articleId: string) {
  return `${route}/blog-module/articles/${encodeURIComponent(articleId)}/private-files`;
}
export function articlePrivateFileRolePath(props: IArticlePrivateFileRole) {
  return (
    articlePrivateFilesPath(props.articleId) +
    "/" +
    encodeURIComponent(props.fileId) +
    "/roles/" +
    encodeURIComponent(props.roleId)
  );
}
