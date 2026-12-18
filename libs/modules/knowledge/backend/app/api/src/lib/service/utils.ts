import { createHash } from "node:crypto";

export function normalizeContent(content: string) {
  return content.replace(/\r\n?/g, "\n").trim();
}

export function hashContent(content: string) {
  return createHash("sha256").update(normalizeContent(content)).digest("hex");
}

interface IAttachmentVersion {
  relation: {
    id: string;
    fileStorageModuleFileId: string;
    orderIndex: number;
    variant: string;
  };
  file: { updatedAt: Date | string; file: string };
}

export function attachmentSnapshot(files: IAttachmentVersion[]) {
  return JSON.stringify(
    files.map(({ relation, file }) => [
      relation.id,
      relation.fileStorageModuleFileId,
      relation.orderIndex,
      relation.variant,
      file.updatedAt,
      file.file,
    ]),
  );
}

export {
  readKnowledgeUserContext as readUserContext,
  assembleKnowledgeContent as assembleContent,
} from "@sps/shared-utils";
