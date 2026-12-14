import type {
  IArticlePrivateFiles,
  IArticlePrivateFileChange,
} from "@sps/rbac/models/subject/sdk/model/src/lib/blog-article-private-files";
import { privateContentArticleVariant } from "@sps/blog/models/article/sdk/model";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import type { SubjectServiceDependencies } from "../../index";

const methods = ["GET", "HEAD"] as const;
type IFile = IArticlePrivateFiles["files"][number];

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "repository" | "protectedContent"
    >,
  ) {}

  protected async article(articleId: string) {
    const article = await this.subject.modules.blog.article.findById({
      id: articleId,
    });
    if (!article || article.variant !== privateContentArticleVariant) {
      throw new Error("Not Found error. Article not found");
    }
    return article;
  }

  protected async attachments(
    articleId: string,
    fileId?: string,
  ): Promise<IFile[]> {
    const placements =
      await this.subject.modules.blog.articlesToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [
              { column: "articleId", method: "eq", value: articleId },
              { column: "variant", method: "eq", value: "private" },
              ...(fileId
                ? [
                    {
                      column: "fileStorageModuleFileId",
                      method: "eq" as const,
                      value: fileId,
                    },
                  ]
                : []),
            ],
          },
          orderBy: {
            and: [
              { column: "orderIndex", method: "asc" },
              { column: "id", method: "asc" },
            ],
          },
        },
      });
    const files =
      await this.subject.modules.fileStorage.file.privateContent.metadataByIds(
        placements.map((row) => row.fileStorageModuleFileId),
      );
    const byId = new Map(files.map((file) => [file.id, file]));
    const result: IFile[] = [];
    for (const row of placements) {
      const file = byId.get(row.fileStorageModuleFileId);
      if (!file?.privateDigest || file.variant !== "protected") continue;
      byId.delete(file.id);
      result.push({
        id: file.id,
        name: file.adminTitle,
        mimeType: file.mimeType || "application/octet-stream",
        orderIndex: row.orderIndex,
        roles: [],
      });
    }
    return result;
  }

  protected grants(paths: string[]) {
    return this.subject.protectedContent.grants(paths, methods);
  }

  async list(articleId: string): Promise<IArticlePrivateFiles> {
    await this.article(articleId);
    const files = await this.attachments(articleId);
    if (!files.length) return { files };
    const byPath = new Map(
      files.map((file) => [protectedFileContentPath("me", file.id), file]),
    );
    const { permissions, links } = await this.grants([...byPath.keys()]);
    const unconditional = links.filter((link) => !link.condition);
    if (!unconditional.length) return { files };
    const roles = await this.subject.module.role.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: [...new Set(unconditional.map((row) => row.roleId))],
            },
          ],
        },
      },
    });
    const rolesById = new Map(roles.map((role) => [role.id, role]));
    const permissionsById = new Map(permissions.map((row) => [row.id, row]));
    for (const link of unconditional) {
      const role = rolesById.get(link.roleId);
      const permission = permissionsById.get(link.permissionId);
      if (!role || !permission) continue;
      const file = byPath.get(permission.path);
      const method = methods.find((value) => value === permission.method);
      if (!file || !method) continue;
      let entry = file.roles.find((item) => item.id === role.id);
      if (!entry) {
        entry = { id: role.id, title: role.title, methods: [] };
        file.roles.push(entry);
      }
      if (!entry.methods.includes(method)) entry.methods.push(method);
      entry.methods.sort();
    }
    for (const file of files)
      file.roles.sort((a, b) => a.title.localeCompare(b.title));
    return { files };
  }

  async change(articleId: string, data: IArticlePrivateFileChange) {
    const locks = [`article:${articleId}`];
    if (data.action !== "upload") locks.push(`file:${data.fileId}`);
    return this.subject.repository.withArticleFileLock(locks, async () => {
      await this.article(articleId);
      const role = await this.subject.module.role.findById({ id: data.roleId });
      if (!role) throw new Error("Not Found error. Role not found");
      let fileId: string;
      if (data.action === "upload") {
        fileId = (
          await this.createAttachment(articleId, data.file, data.orderIndex)
        ).id;
      } else {
        const [file] = await this.attachments(articleId, data.fileId);
        if (!file) throw new Error("Not Found error. Article file not found");
        fileId = file.id;
      }
      await this.setRole(fileId, role.id, data.action !== "revoke");
      return this.list(articleId);
    });
  }

  async createAttachment(
    articleId: string,
    input: File,
    orderIndex: number,
    variant?: string,
  ) {
    const file = await this.subject.modules.fileStorage.file.createPrivateFile(
      input,
      variant,
    );
    await this.subject.modules.blog.articlesToFileStorageModuleFiles.create({
      data: {
        articleId,
        fileStorageModuleFileId: file.id,
        variant: "private",
        orderIndex,
      },
    });
    return file;
  }

  protected setRole(fileId: string, roleId: string, grant: boolean) {
    return this.subject.protectedContent.setRole(
      protectedFileContentPath("me", fileId),
      methods,
      roleId,
      grant,
    );
  }
}
