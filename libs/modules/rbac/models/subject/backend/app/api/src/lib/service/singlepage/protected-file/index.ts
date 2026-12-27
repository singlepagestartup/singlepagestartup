import type { Service as Subject } from "../index";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";

import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { Service as ChatAttachments } from "../../startup/social-module/chat/attachments";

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

  private async issueOwnerGrant(subjectId: string, fileId: string) {
    const roleId =
      await this.subject.protectedContent.personalRoleId(subjectId);
    await this.subject.protectedContent.setRole(
      protectedFileContentPath(subjectId, fileId),
      ["GET", "HEAD"],
      roleId,
      true,
    );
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
        const { owners, eligible } = await this.personalFileCandidates(fileId);
        if (owners.length || !eligible) {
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

  protected async isPublicationAttachment(fileId: string) {
    const placements =
      await this.subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
        [fileId],
      );
    const articleIds = [
      ...new Set(placements.map(({ articleId }) => articleId)),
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
                value: "publication",
              },
            ],
          },
          limit: 1,
        },
      },
    );
    return Boolean(owner);
  }

  protected async publicationOwners(fileId: string) {
    const owners =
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
                value: "publication-owner",
              },
            ],
          },
          limit: 2,
        },
      });
    return owners;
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
      if (!granted) return false;
      const messages =
        await this.subject.modules.social.messagesToFileStorageModuleFiles.find(
          {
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
          },
        );
      if (messages.length || variant === "chat-attachment") {
        return (
          current &&
          new ChatAttachments(this.subject).canRead(subjectId, fileId)
        );
      }
      const placements =
        await this.subject.modules.blog.articlesToFileStorageModuleFiles.placementsForFiles(
          [fileId],
        );
      // The exact stream permission is separate from listing or metadata access.
      // An archived article must never keep its inherited stream grant alive.
      if (placements.length) return true;
      return this.subject.protectedContent.hasIndependentFileGrant(
        subjectId,
        fileId,
        path,
        method,
      );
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
      destination !== "video"
    ) {
      const owners = await this.publicationOwners(file.id);
      // The author needs the original to move a saved video to a public block.
      // Purchased access remains playback-only. Both require the exact grant above.
      const editing =
        input.current &&
        destination === "empty" &&
        owners.length === 1 &&
        owners[0].subjectId === input.subjectId;
      if (
        !editing &&
        (owners.length > 0 || (await this.isPublicationAttachment(file.id)))
      ) {
        throw new Error("Not Found error. File not found");
      }
    }
    return storage.privateContentResponse({
      id: file.id,
      variant: file.variant,
      digest: file.privateDigest,
      request: input.request,
    });
  }
}
