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

interface IFileAccess extends Omit<IContentRequest, "request"> {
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

  async canRead(input: IFileAccess, variant: string) {
    const { subjectId, fileId, current, method } = input;
    if (variant === "chat-attachment") {
      if (!current) {
        return false;
      }
      return new ChatAttachments(this.subject).canRead(subjectId, fileId);
    }
    if (variant === privatePublicationFileVariant) {
      return withConsistencySnapshot(() =>
        this.subject.authorPublications.privateFileAccess(
          subjectId,
          fileId,
          method,
          current,
        ),
      );
    }
    if (current && variant !== "protected") return false;
    if (!current && (await this.isOwner(subjectId, fileId))) {
      return true;
    }
    const path = protectedFileContentPath(current ? "me" : subjectId, fileId);
    const granted = await this.subject.protectedContent.hasGrant(
      subjectId,
      path,
      method,
      current,
    );
    if (!granted || !current) return granted;
    return !(await this.subject.modules.blog.articlesToFileStorageModuleFiles.isPublicationAttachment(
      fileId,
    ));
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
    return storage.privateContentResponse({
      id: file.id,
      variant: file.variant,
      digest: file.privateDigest,
      request: input.request,
    });
  }
}
