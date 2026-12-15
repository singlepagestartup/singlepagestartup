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

export type IArticlePrivateFileChange =
  | { action: "upload"; roleId: string; file: File; orderIndex: number }
  | { action: "grant" | "revoke"; roleId: string; fileId: string };

export function articlePrivateFilesPath(articleId: string) {
  return `${route}/blog-module/articles/${encodeURIComponent(articleId)}/private-files`;
}
