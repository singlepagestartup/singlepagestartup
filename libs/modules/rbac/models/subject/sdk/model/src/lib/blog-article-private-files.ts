import type { IModel as IBlogArticleFilePlacement } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { route } from "./index";

export interface IArticlePrivateFiles {
  files: Array<{
    id: string;
    name: string;
    mimeType: string;
    orderIndex: number;
    roles: Array<{ id: string; title: string; methods: ("GET" | "HEAD")[] }>;
  }>;
}

export interface IArticlePrivateFilePlacements {
  placements: IBlogArticleFilePlacement[];
}

export type IArticlePrivateFileChange =
  | { action: "upload"; roleId: string; file: File; orderIndex: number }
  | { action: "grant" | "revoke"; roleId: string; fileId: string };

export function articlePrivateFilesPath(articleId: string) {
  return `${route}/blog-module/articles/${encodeURIComponent(articleId)}/private-files`;
}

export function articlePrivateFilePlacementsPath(articleId: string) {
  return `${route}/me/blog-module/articles/${encodeURIComponent(articleId)}/private-files`;
}
