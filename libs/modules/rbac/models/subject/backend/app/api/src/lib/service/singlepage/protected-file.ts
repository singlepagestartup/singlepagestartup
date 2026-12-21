import type { Service as Subject } from "./index";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
import { publicationArticleOwnerVariant } from "@sps/rbac/relations/subjects-to-blog-module-articles/sdk/model";
import { publicationFileOwnerVariant } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import { v5 as uuidV5 } from "uuid";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { Service as ChatAttachments } from "../startup/social-module/chat/attachments";

export interface IContentRequest {
  subjectId: string;
  fileId: string;
  current: boolean;
  request: Request;
}

export interface IFileAccess extends Omit<IContentRequest, "request"> {
  method: string;
}

export class Service {
  constructor(protected readonly subject: Subject) {}

  private ownerGrantOperation(fileId: string) {
    const type = "personal-file-record-grants";
    return { type, id: uuidV5(type, fileId) };
  }

  private async issueOwnerGrant(subjectId: string, fileId: string) {
    const roleId =
      await this.subject.protectedContent.personalRoleId(subjectId);
    await this.subject.protectedContent.setRole(
      protectedFileContentPath(subjectId, fileId),
      ["GET", "HEAD"],
      roleId,
      true,
    );
    const operation = this.ownerGrantOperation(fileId);
    await this.subject.module.action.createOperation({
      id: operation.id,
      payload: { type: operation.type, subjectId, fileId },
    });
  }

  private async personalFileCandidates(fileId: string) {
    const [owners, files, articlePlacements, messagePlacements] =
      await Promise.all([
        this.subject.module.subjectsToFileStorageModuleFiles.find({
          params: {
            filters: {
              and: [
                {
                  column: "fileStorageModuleFileId",
                  method: "eq",
                  value: fileId,
                },
              ],
            },
            limit: 2,
          },
        }),
        this.subject.modules.fileStorage.file.privateContent.metadataByIds(
          [fileId],
          { lock: true },
        ),
        this.subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
          [fileId],
        ),
        this.subject.modules.social.messagesToFileStorageModuleFiles.find({
          params: {
            filters: {
              and: [
                {
                  column: "fileStorageModuleFileId",
                  method: "eq",
                  value: fileId,
                },
              ],
            },
            limit: 1,
          },
        }),
      ]);
    const file = files[0];
    const eligible = Boolean(
      file?.privateDigest &&
      ["default", "protected"].includes(file.variant) &&
      !articlePlacements.length &&
      !messagePlacements.length,
    );
    return { owners, eligible };
  }

  async grantNewPersonalFile(subjectId: string, fileId: string) {
    return this.subject.repository.withArticleFileLock(
      [`file:${fileId}`],
      async () => {
        const existing = await this.subject.module.action.findOperation(
          this.ownerGrantOperation(fileId),
        );
        const { owners, eligible } = await this.personalFileCandidates(fileId);
        if (existing || owners.length || !eligible) {
          throw new Error(
            "Conflict error. Personal file grant already initialized or shared",
          );
        }
        await this.subject.module.subjectsToFileStorageModuleFiles.create({
          data: {
            subjectId,
            fileStorageModuleFileId: fileId,
            variant: "owner",
          },
        });
        await this.issueOwnerGrant(subjectId, fileId);
      },
    );
  }

  /** Explicit one-time conversion from the legacy personal owner shortcut. */
  async convertPersonalFile(fileId: string, apply = false) {
    return this.subject.repository.withArticleFileLock(
      [`file:${fileId}`],
      async () => {
        if (
          await this.subject.module.action.findOperation(
            this.ownerGrantOperation(fileId),
          )
        ) {
          return { fileId, status: "already-managed" as const };
        }
        const { owners, eligible } = await this.personalFileCandidates(fileId);
        if (owners.length !== 1 || owners[0].variant !== "owner" || !eligible) {
          return { fileId, status: "ambiguous" as const };
        }
        const subjectId = owners[0].subjectId;
        const permissions =
          await this.subject.module.role.module.permission.find({
            params: {
              filters: {
                and: [
                  { column: "type", method: "eq", value: "HTTP" },
                  {
                    column: "method",
                    method: "inArray",
                    value: ["GET", "HEAD"],
                  },
                  {
                    column: "path",
                    method: "like",
                    value: `/file-storage-module/files/${fileId}/content`,
                  },
                ],
              },
            },
          });
        if (permissions.length) {
          return { fileId, status: "existing-permissions" as const };
        }
        if (apply) {
          await this.issueOwnerGrant(subjectId, fileId);
        }
        return {
          fileId,
          subjectId,
          status: apply ? ("converted" as const) : ("eligible" as const),
        };
      },
    );
  }

  protected async isPublicationAttachment(fileId: string) {
    const placements =
      await this.subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
        [fileId],
      );
    const articleIds = [
      ...new Set(
        placements
          .filter(({ variant }) => variant === "private")
          .map(({ articleId }) => articleId),
      ),
    ];
    if (!articleIds.length) {
      return false;
    }
    const [owner] = await this.subject.module.subjectsToBlogModuleArticles.find(
      {
        params: {
          filters: {
            and: [
              {
                column: "blogModuleArticleId",
                method: "inArray",
                value: articleIds,
              },
              {
                column: "variant",
                method: "eq",
                value: publicationArticleOwnerVariant,
              },
            ],
          },
          limit: 1,
        },
      },
    );
    return Boolean(owner);
  }

  protected async hasPublicationOwner(fileId: string) {
    const [owner] =
      await this.subject.module.subjectsToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [
              {
                column: "fileStorageModuleFileId",
                method: "eq",
                value: fileId,
              },
              {
                column: "variant",
                method: "eq",
                value: publicationFileOwnerVariant,
              },
            ],
          },
          limit: 1,
        },
      });
    return Boolean(owner);
  }

  protected async canRead(input: IFileAccess, variant: string) {
    const { subjectId, fileId, current, method } = input;
    return withConsistencySnapshot(async () => {
      const path = protectedFileContentPath(current ? "me" : subjectId, fileId);
      const granted = await this.subject.isAuthorizedService.canReadExact(
        subjectId,
        path,
        method,
        current,
      );
      if (variant === "chat-attachment") {
        return (
          current &&
          granted &&
          new ChatAttachments(this.subject).canRead(subjectId, fileId)
        );
      }
      return granted;
    });
  }

  async content(input: IContentRequest) {
    const storage = this.subject.modules.fileStorage.file;
    const [file] = await storage.privateContent.metadataByIds([input.fileId]);
    if (
      !file?.privateDigest ||
      !(await this.canRead(
        { ...input, method: input.request.method },
        file.variant,
      ))
    ) {
      throw new Error("Not Found error. File not found");
    }
    // Fetch Metadata distinguishes browser playback from navigation and file saves.
    // It never authorizes a request. Native SDK clients may omit the header.
    const destination = input.request.headers.get("Sec-Fetch-Dest");
    if (
      input.request.method === "GET" &&
      file.mimeType?.toLowerCase().startsWith("video/") &&
      destination &&
      destination !== "video" &&
      (file.variant === privatePublicationFileVariant ||
        (await this.hasPublicationOwner(file.id)) ||
        (await this.isPublicationAttachment(file.id)))
    ) {
      throw new Error("Not Found error. File not found");
    }
    return storage.privateContentResponse({
      id: file.id,
      variant: file.variant,
      digest: file.privateDigest,
      request: input.request,
    });
  }
}
