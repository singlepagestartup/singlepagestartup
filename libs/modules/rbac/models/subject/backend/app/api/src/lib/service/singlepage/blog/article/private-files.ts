import { route as placementsRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import type {
  IArticlePrivateFiles,
  IArticlePrivateFileChange,
  IArticlePrivateFilePlacements,
} from "@sps/rbac/models/subject/sdk/model/src/lib/blog-article-private-files";
import {
  privateContentArticleVariant,
  privatePublicationArticleVariant,
} from "@sps/blog/models/article/sdk/model";
import {
  route as filesRoute,
  privatePublicationFileVariant,
} from "@sps/file-storage/models/file/sdk/model";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { SubjectServiceDependencies } from "../../index";

const methods = ["GET", "HEAD"] as const;
type IFile = IArticlePrivateFiles["files"][number];

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      "repository" | "protectedContent" | "protectedFile"
    >,
  ) {}

  protected async article(articleId: string, reader = false) {
    const article = await this.subject.modules.blog.article.findById({
      id: articleId,
    });
    if (
      !article ||
      (article.variant !== privateContentArticleVariant &&
        !(reader && article.variant === privatePublicationArticleVariant))
    ) {
      throw new Error("Not Found error. Article not found");
    }
    return article;
  }

  async readPlacements(
    articleId: string,
    subjectId: string,
  ): Promise<IArticlePrivateFilePlacements> {
    return withConsistencySnapshot(async () => {
      const article = await this.article(articleId, true);
      const placements =
        await this.subject.modules.blog.articlesToFileStorageModuleFiles.privatePlacements(
          articleId,
        );
      const metadata =
        await this.subject.modules.fileStorage.file.privateContent.metadataByIds(
          placements.map(
            ({ fileStorageModuleFileId }) => fileStorageModuleFileId,
          ),
        );
      const variant =
        article.variant === privatePublicationArticleVariant
          ? privatePublicationFileVariant
          : "protected";
      const access = new Map(
        await Promise.all(
          metadata
            .filter((file) => file.variant === variant)
            .map(async (file) => {
              const allowed = await this.subject.protectedFile.canRead(
                {
                  subjectId,
                  fileId: file.id,
                  current: true,
                  method: "HEAD",
                },
                file.variant,
              );
              return [file.id, allowed] as const;
            }),
        ),
      );
      return {
        placements: placements.filter(({ fileStorageModuleFileId }) =>
          access.get(fileStorageModuleFileId),
        ),
      };
    });
  }

  protected async attachments(
    articleId: string,
    fileId?: string,
  ): Promise<IFile[]> {
    const placements =
      await this.subject.modules.blog.articlesToFileStorageModuleFiles.privatePlacements(
        articleId,
        fileId,
      );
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
    if (!links.length) return { files };
    const roles = await this.subject.module.role.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: [...new Set(links.map((row) => row.roleId))],
            },
          ],
        },
      },
    });
    const rolesById = new Map(roles.map((role) => [role.id, role]));
    const permissionsById = new Map(permissions.map((row) => [row.id, row]));
    for (const link of links) {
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

  async setRole(fileId: string, roleId: string, grant: boolean) {
    const placements =
      await this.subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
        [fileId],
      );
    for (const { id, variant } of placements) {
      if (variant === "private")
        await this.subject.protectedContent.setRole(
          `${placementsRoute}/${id}`,
          ["GET"],
          roleId,
          grant,
        );
    }
    await this.subject.protectedContent.setRole(
      `${filesRoute}/${fileId}`,
      ["GET"],
      roleId,
      grant,
    );
    return this.subject.protectedContent.setRole(
      protectedFileContentPath("me", fileId),
      methods,
      roleId,
      grant,
    );
  }
}
