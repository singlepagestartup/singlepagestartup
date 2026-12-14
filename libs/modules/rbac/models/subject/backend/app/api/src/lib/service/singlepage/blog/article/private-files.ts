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
    protected readonly subject: SubjectServiceDependencies<"repository">,
  ) {}

  protected async lesson(articleId: string) {
    const article = await this.subject.modules.blog.article.findById({
      id: articleId,
    });
    if (!article || article.variant !== privateContentArticleVariant) {
      throw new Error("Not Found error. Lesson not found");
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

  protected async grants(paths: string[]) {
    const { permission, rolesToPermissions } = this.subject.module.role.module;
    const permissions = await permission.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "path", method: "inArray", value: paths },
            { column: "method", method: "inArray", value: [...methods] },
          ],
        },
      },
    });
    const links = permissions.length
      ? await rolesToPermissions.find({
          params: {
            filters: {
              and: [
                {
                  column: "permissionId",
                  method: "inArray",
                  value: permissions.map((row) => row.id),
                },
              ],
            },
          },
        })
      : [];
    return { permissions, links };
  }

  async list(articleId: string): Promise<IArticlePrivateFiles> {
    await this.lesson(articleId);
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
      await this.lesson(articleId);
      const role = await this.subject.module.role.findById({ id: data.roleId });
      if (!role) throw new Error("Not Found error. Role not found");
      let fileId: string;
      if (data.action === "upload") {
        const file =
          await this.subject.modules.fileStorage.file.createPrivateFile(
            data.file,
          );
        fileId = file.id;
        await this.subject.modules.blog.articlesToFileStorageModuleFiles.create(
          {
            data: {
              articleId,
              fileStorageModuleFileId: fileId,
              variant: "private",
              orderIndex: data.orderIndex,
            },
          },
        );
      } else {
        const [file] = await this.attachments(articleId, data.fileId);
        if (!file) throw new Error("Not Found error. Lesson file not found");
        fileId = file.id;
      }
      await this.setRole(fileId, role.id, data.action !== "revoke");
      return this.list(articleId);
    });
  }

  protected async setRole(fileId: string, roleId: string, grant: boolean) {
    const path = protectedFileContentPath("me", fileId);
    const { permission, rolesToPermissions } = this.subject.module.role.module;
    const { permissions, links } = await this.grants([path]);
    const current = links.filter((link) => link.roleId === roleId);
    if (current.some((link) => link.condition)) {
      throw new Error(
        "Conflict error. Conditional file access must be managed in RBAC",
      );
    }
    if (!grant) {
      for (const link of current)
        await rolesToPermissions.delete({ id: link.id });
      return;
    }
    for (const method of methods) {
      const row =
        permissions.find((item) => item.method === method) ??
        (await permission.create({ data: { type: "HTTP", method, path } }));
      if (!current.some((link) => link.permissionId === row.id)) {
        await rolesToPermissions.create({
          data: { permissionId: row.id, roleId },
        });
      }
    }
  }
}
