import type { Service as Subject } from "./index";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model/src/lib/protected-file";
import { Service as ChatAttachments } from "../startup/social-module/chat/attachments";

export interface IContentRequest {
  subjectId: string;
  fileId: string;
  current: boolean;
  request: Request;
}

export class Service {
  constructor(protected readonly subject: Subject) {}

  async currentSubjectId(token: string) {
    const actor = await this.subject.me({ token });
    if (!actor || actor.variant === "hidden" || actor.variant === "anonymous") {
      return undefined;
    }
    return actor.id;
  }

  async isAuthenticated(subjectId: string, current: boolean) {
    // The existing personal path also serves subject-scoped machine grants.
    if (!current) {
      return true;
    }
    const [identity] = await this.subject.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
        limit: 1,
      },
    });
    return Boolean(identity);
  }

  async hasGrant(
    subjectId: string,
    path: string,
    method: string,
    shared = false,
  ) {
    const permission = await this.subject.module.role.module.permission.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "method", method: "eq", value: method },
            { column: "path", method: "eq", value: path },
          ],
        },
      },
    });
    if (!permission.length) {
      return false;
    }

    const [links, grants] = await Promise.all([
      this.subject.module.role.module.rolesToPermissions.find({
        params: {
          filters: {
            and: [
              {
                column: "permissionId",
                method: "inArray",
                value: permission.map((entry) => entry.id),
              },
            ],
          },
        },
      }),
      this.subject.module.subjectsToRoles.find({
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subjectId }],
          },
        },
      }),
    ]);
    const roles = new Set(grants.map((entry) => entry.roleId));
    // A project-specific condition needs an evaluator in Startup. Never
    // interpret an unknown condition as unconditional access to shared media.
    return links.some(
      (entry) => roles.has(entry.roleId) && (!shared || !entry.condition),
    );
  }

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

  protected async canRead(input: IContentRequest, variant: string) {
    const { subjectId, fileId, current, request } = input;
    if (variant === "chat-attachment") {
      if (!current) {
        return false;
      }
      return new ChatAttachments(this.subject).canRead(subjectId, fileId);
    }
    if (current && variant !== "protected") {
      return false;
    }
    if (!current && (await this.isOwner(subjectId, fileId))) {
      return true;
    }
    const path = protectedFileContentPath(current ? "me" : subjectId, fileId);
    return this.hasGrant(subjectId, path, request.method, current);
  }

  async content(input: IContentRequest) {
    const storage = this.subject.modules.fileStorage.file;
    const [file] = await storage.privateContent.metadataByIds([input.fileId]);
    if (!file?.privateDigest || !(await this.canRead(input, file.variant))) {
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
