import type { Service as Subject } from "./index";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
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

  protected async isOwner(subjectId: string, id: string) {
    const [owner] =
      await this.subject.module.subjectsToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subjectId },
              { column: "fileStorageModuleFileId", method: "eq", value: id },
              { column: "variant", method: "eq", value: "owner" },
            ],
          },
          limit: 1,
        },
      });
    return Boolean(owner);
  }

  protected async canRead(input: IFileAccess, variant: string) {
    const { subjectId, fileId, current, method } = input;
    if (variant === "chat-attachment") {
      if (!current) {
        return false;
      }
      return new ChatAttachments(this.subject).canRead(subjectId, fileId);
    }
    if (current) {
      if (
        variant !== privatePublicationFileVariant &&
        variant !== "protected"
      ) {
        return false;
      }
      return withConsistencySnapshot(async () => {
        const path = protectedFileContentPath("me", fileId);
        const granted = await this.subject.isAuthorizedService.canReadExact(
          subjectId,
          path,
          method,
          true,
        );
        if (!granted || variant === privatePublicationFileVariant) {
          return granted;
        }
        return !(await this.subject.modules.blog.articlesToFileStorageModuleFiles.isPublicationAttachment(
          fileId,
        ));
      });
    }
    if (variant === privatePublicationFileVariant) {
      return false;
    }
    if (await this.isOwner(subjectId, fileId)) {
      return true;
    }
    return this.subject.protectedContent.hasGrant(
      subjectId,
      protectedFileContentPath(subjectId, fileId),
      method,
    );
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
      file.variant === privatePublicationFileVariant &&
      file.mimeType?.toLowerCase().startsWith("video/") &&
      destination &&
      destination !== "video"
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
