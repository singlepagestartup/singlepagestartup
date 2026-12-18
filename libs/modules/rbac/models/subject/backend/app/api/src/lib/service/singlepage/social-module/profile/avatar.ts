import { createHash } from "node:crypto";
import { v5 } from "uuid";
import { z } from "zod";
import { undeterminedLanguageCode } from "@sps/shared-utils/localized-text";
import type { Service as FileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service";
import type { IModel as IFile } from "@sps/file-storage/models/file/sdk/model";
import type { Service as ActionService } from "@sps/rbac/models/action/backend/app/api/src/lib/service";
import type { Service as ProfileService } from "@sps/social/models/profile/backend/app/api/src/lib/service";
import type { Service as RelationService } from "@sps/social/relations/profiles-to-file-storage-module-files/backend/app/api/src/lib/service";
import {
  profileAvatarHistoryVariant,
  profileAvatarVariant,
  selectProfileAvatarRelation,
} from "@sps/social/relations/profiles-to-file-storage-module-files/sdk/model";

export interface IConstructorProps {
  file: Pick<FileService, "find" | "findById" | "createUpload">;
  profile: Pick<
    ProfileService,
    "findById" | "advanceAvatarRevision" | "withAvatarLock"
  >;
  relations: Pick<RelationService, "find" | "create" | "update">;
  action: Pick<ActionService, "find" | "findById" | "create" | "update">;
}

export interface IExecuteProps {
  socialModuleProfileId: string | undefined;
  file?: unknown;
  reset: boolean;
  defaultFileVariant?: string;
  requestId?: unknown;
  expectedVersion?: unknown;
}

const input = z.object({
  requestId: z.string().min(1).max(128).optional(),
  expectedVersion: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});
const avatarActionVariant = "profile-avatar-update";
const attemptPayload = z.object({
  type: z.literal(avatarActionVariant),
  scope: z.string().optional(),
  profileId: z.string(),
  version: z.string(),
  digest: z.string(),
  complete: z.boolean(),
});

type TAttemptPayload = z.infer<typeof attemptPayload>;

export class Service {
  constructor(private readonly props: IConstructorProps) {}

  async find(profileId: string | undefined) {
    if (!profileId) {
      throw new Error("Validation error. No profile id provided");
    }
    const selection = await this.selection(profileId);
    return this.result(selection);
  }

  async execute(props: IExecuteProps) {
    const profileId = props.socialModuleProfileId;
    if (!profileId) {
      throw new Error("Validation error. No socialModuleProfileId provided");
    }
    const parsed = input.safeParse(props);
    if (!parsed.success) {
      throw new Error("Validation error. Invalid avatar request ID or version");
    }
    const upload = props.reset ? null : this.avatarUpload(props.file);
    const { requestId, expectedVersion } = parsed.data;
    const scope =
      requestId &&
      v5(JSON.stringify(["sps-profile-avatar", profileId, requestId]), v5.URL);
    const digest = createHash("sha256").update(
      JSON.stringify([
        props.reset,
        props.defaultFileVariant,
        expectedVersion,
        upload?.name,
        upload?.type,
      ]),
    );
    if (upload && scope) {
      digest.update(Buffer.from(await upload.arrayBuffer()));
    }
    const fingerprint = digest.digest("hex");

    const claim = await this.props.profile.withAvatarLock(
      profileId,
      async () => {
        const selection = await this.selection(profileId);
        if (scope) {
          const [existing] = await this.props.action.find({
            params: {
              filters: {
                and: [
                  {
                    column: "variant",
                    method: "eq",
                    value: avatarActionVariant,
                  },
                  { column: "payload->>scope", method: "eq", value: scope },
                ],
              },
            },
          });
          if (existing) {
            const parsed = attemptPayload.safeParse(existing.payload);
            if (
              !parsed.success ||
              parsed.data.profileId !== profileId ||
              parsed.data.digest !== fingerprint ||
              new Date(existing.expiresAt).getTime() <= Date.now()
            ) {
              throw new Error(
                "Conflict error. Avatar request ID cannot be reused with these inputs",
              );
            }
            if (parsed.data.complete) {
              return { selection, attempt: parsed.data, actionId: existing.id };
            }
            this.assertVersion(selection.version, parsed.data.version);
            return { selection, attempt: parsed.data, actionId: existing.id };
          }
        }
        this.assertVersion(selection.version, expectedVersion);
        const attempt: TAttemptPayload = {
          type: avatarActionVariant,
          scope,
          profileId,
          version: selection.version,
          digest: fingerprint,
          complete: false,
        };
        if (scope) {
          const action = await this.props.action.create({
            data: { variant: avatarActionVariant, payload: attempt },
          });
          return { selection, attempt, actionId: action.id };
        }
        return { selection, attempt, actionId: undefined };
      },
    );
    if (claim.attempt.complete) {
      return this.result(claim.selection);
    }

    let file: IFile | null = null;
    if (upload) {
      file = await this.props.file.createUpload({
        upload: { name: "file", file: upload },
        metadata: {
          adminTitle: `Social Module Profile Avatar: ${profileId}`,
          alt: { [undeterminedLanguageCode]: upload.name },
        },
        requestId: scope,
      });
    } else if (props.defaultFileVariant) {
      const defaults = await this.props.file.find({
        params: {
          filters: {
            and: [
              {
                column: "variant",
                method: "eq",
                value: props.defaultFileVariant,
              },
            ],
          },
          orderBy: {
            and: [
              { column: "updatedAt", method: "desc" },
              { column: "createdAt", method: "desc" },
            ],
          },
          limit: 1,
        },
      });
      file = defaults?.[0] ?? null;
      if (!file || !this.isAvatarImage(file)) {
        throw new Error(
          "Not Found error. Default personal assistant avatar not found",
        );
      }
    }

    return this.props.profile.withAvatarLock(profileId, async () => {
      const selection = await this.selection(profileId);
      if (claim.actionId) {
        const action = await this.props.action.findById({ id: claim.actionId });
        const parsed = attemptPayload.safeParse(action?.payload);
        if (
          !action ||
          new Date(action.expiresAt).getTime() <= Date.now() ||
          !parsed.success ||
          parsed.data.digest !== fingerprint ||
          parsed.data.version !== claim.attempt.version
        ) {
          throw new Error(
            "Conflict error. Avatar request has expired or changed",
          );
        }
        if (parsed.data.complete) {
          return this.result(selection);
        }
      }
      this.assertVersion(selection.version, claim.attempt.version);
      await this.replace(profileId, selection, file);
      const updated = await this.props.profile.advanceAvatarRevision(
        profileId,
        new Date(selection.profile.updatedAt),
      );
      if (!updated) {
        throw new Error("Not Found error. Profile not found");
      }
      if (claim.actionId) {
        const completed = await this.props.action.update({
          id: claim.actionId,
          data: { payload: { ...claim.attempt, complete: true } },
        });
        if (!completed) {
          throw new Error(
            "Conflict error. Avatar request could not be completed",
          );
        }
      }
      const current = await this.selection(profileId);
      return this.result(current);
    });
  }

  private async selection(profileId: string) {
    const profile = await this.props.profile.findById({ id: profileId });
    if (!profile) {
      throw new Error("Not Found error. Profile not found");
    }
    const relations = await this.props.relations.find({
      params: {
        filters: {
          and: [{ column: "profileId", method: "eq", value: profileId }],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    });
    const active = relations.filter(
      (relation) => relation.variant === profileAvatarVariant,
    );
    const relation = selectProfileAvatarRelation(relations) ?? null;
    const version = createHash("sha256")
      .update(
        JSON.stringify([
          profile.updatedAt,
          relation?.id,
          relation?.fileStorageModuleFileId,
          active.map(({ id, fileStorageModuleFileId }) => [
            id,
            fileStorageModuleFileId,
          ]),
        ]),
      )
      .digest("hex");
    return { profile, relation, active, version };
  }

  private async result(selection: Awaited<ReturnType<Service["selection"]>>) {
    let file;
    if (selection.relation) {
      file = await this.props.file.findById({
        id: selection.relation.fileStorageModuleFileId,
      });
    }
    return {
      file: file ?? null,
      relation: selection.relation,
      version: selection.version,
    };
  }

  private assertVersion(version: string, expected?: string) {
    if (expected !== undefined && expected !== version) {
      throw new Error(
        "Conflict error. Profile avatar changed while this request was pending",
      );
    }
  }

  private async replace(
    profileId: string,
    selected: Awaited<ReturnType<Service["selection"]>>,
    file: IFile | null,
  ) {
    const reusable =
      file &&
      selected.active.find(
        (relation) => relation.fileStorageModuleFileId === file.id,
      );
    for (const relation of selected.active) {
      if (relation.id !== reusable?.id) {
        const archived = await this.props.relations.update({
          id: relation.id,
          data: { variant: profileAvatarHistoryVariant },
        });
        if (!archived) {
          throw new Error("Conflict error. Avatar link changed");
        }
      }
    }
    if (
      selected.relation &&
      selected.relation.variant !== profileAvatarVariant
    ) {
      await this.props.relations.create({
        data: {
          profileId,
          fileStorageModuleFileId: selected.relation.fileStorageModuleFileId,
          variant: profileAvatarHistoryVariant,
          orderIndex: 0,
        },
      });
    }
    if (file && !reusable) {
      await this.props.relations.create({
        data: {
          profileId,
          fileStorageModuleFileId: file.id,
          variant: profileAvatarVariant,
          orderIndex: 0,
        },
      });
    }
  }

  private isAvatarImage(value: Partial<IFile> | File) {
    const filePath = "file" in value ? String(value.file || "") : "";
    const extension = String(
      "extension" in value
        ? value.extension
        : filePath.split("?")[0].split(".").pop() || "",
    ).toLowerCase();
    const mimeType =
      "type" in value ? String(value.type || "") : String(value.mimeType || "");
    return (
      mimeType.startsWith("image/") ||
      ["avif", "gif", "jpeg", "jpg", "png", "svg", "webp"].includes(extension)
    );
  }

  private avatarUpload(value: unknown): File {
    const file = value as Partial<File> | undefined;
    if (
      !file ||
      typeof file.name !== "string" ||
      typeof file.type !== "string" ||
      typeof file.arrayBuffer !== "function"
    ) {
      throw new Error("Validation error. No profile photo file provided");
    }
    if (!this.isAvatarImage(file as File)) {
      throw new Error("Validation error. Profile photo must be an image");
    }
    return file as File;
  }
}
