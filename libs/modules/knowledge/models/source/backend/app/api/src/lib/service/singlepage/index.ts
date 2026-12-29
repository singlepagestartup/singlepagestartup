import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { createModule } from "../module";
import { randomUUID } from "node:crypto";
import { createModules } from "@sps/knowledge/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { consistencyContext, CRUDService } from "@sps/shared-backend-api";
import { assertKnowledgeAttachmentBytes } from "@sps/backend-utils";
import {
  type ISelectSchema,
  Table,
} from "@sps/knowledge/models/source/backend/repository/database";
import {
  CHAT_ATTACHMENT_FORMATS,
  assertSupportedChatAttachments,
} from "@sps/shared-utils";
import type { Repository } from "../../repository";
import type {
  IFileRelationMutation,
  Service as AttachmentRelationService,
} from "@sps/knowledge/relations/sources-to-file-storage-module-files/backend/app/api/src/lib/service";
import {
  attachmentSnapshot,
  hashContent,
  readUserContext,
} from "@sps/knowledge/backend/app/api/src/lib/service/utils";
import type {
  KnowledgeChunkInput,
  KnowledgeSourceInput,
  KnowledgeSearchResult,
} from "@sps/knowledge/backend/app/api/src/lib/types";

type Source = ISelectSchema;
type IndexAttempts = NonNullable<(typeof Table.$inferSelect)["indexAttempts"]>;

export interface IIndexRevision {
  sourceId: string;
  contentHash: string;
  fileSnapshot: string;
  fileIds: string[];
  privateFileIds: string[];
}

interface IIndexPublication {
  revision: IIndexRevision;
  key: string;
  attemptId: string;
}

type SourceFiles = Awaited<
  ReturnType<AttachmentRelationService["sourceFiles"]>
>;
type StoredFile = SourceFiles[number]["file"];

interface IPreparedSourceEdit {
  source: Source;
  files: SourceFiles;
  newFiles: StoredFile[];
}

interface IPreparedContent {
  content: string;
  chunks?: KnowledgeChunkInput[];
}

export interface IUpdateSourceProps {
  sourceId: string;
  content?: string;
  data?: Partial<Source>;
  title?: string;
  description?: string | null;
  expectedContentHash?: string;
  fileIds?: string[];
}
export interface ISourceServices {
  inTransaction: boolean;
  transaction: <T>(operation: (source: Service) => Promise<T>) => Promise<T>;
  readSnapshot: <T>(operation: (source: Service) => Promise<T>) => Promise<T>;
  prepareStoredFileSource: (
    source: Source,
    files: SourceFiles,
  ) => Promise<IPreparedContent | undefined>;
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<Source> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  private services?: ISourceServices;
  configure(services: ISourceServices) {
    this.services = services;
  }
  private dependencies() {
    if (!this.services)
      throw new Error(
        "Configuration error. Knowledge Source services are not configured.",
      );
    return this.services;
  }
  private owner() {
    return this.repository as Repository;
  }
  withTransaction<T>(operation: (source: Service) => Promise<T>) {
    const services = this.dependencies();
    return services.inTransaction
      ? operation(this)
      : services.transaction(operation);
  }
  private async saveRecord(props: { id?: string; data: any }) {
    let source;
    if (props.id) {
      source = await super.update({ id: props.id, data: props.data });
    } else {
      source = await super.create({ data: props.data });
    }
    return source;
  }
  async create(props: { data: any }): Promise<Source> {
    return this.withTransaction(async (scope) => {
      const source = (await scope.saveRecord({
        data: {
          ...props.data,
          contentHash: hashContent(props.data.content || ""),
          indexedContentHash: null,
          lastIndexedAt: null,
        },
      }))!;
      return source;
    });
  }
  async findOrCreate(props: { data: any }) {
    return this.withTransaction(async (scope) => {
      await scope.owner().lockSlug(props.data.slug);
      const [existing] = await scope.find({
        params: {
          filters: {
            and: [{ column: "slug", method: "eq", value: props.data.slug }],
          },
        },
      });
      if (existing) return { entity: existing, statusCode: 200 as const };
      const entity = await scope.create(props);

      return { entity, statusCode: 201 as const };
    });
  }
  async update(props: { id: string; data: any }): Promise<Source | null> {
    return this.updateSource({ sourceId: props.id, data: props.data });
  }
  findSourceById(id: string) {
    return this.findById({ id });
  }
  lock(ids: string[]) {
    return this.owner().lock(ids);
  }
  async findSourcesByIds(ids: string[]) {
    if (!ids.length) return [];
    return this.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
  }
  listSourcesForIndex(props?: {
    sourceId?: string;
    limit?: number;
    afterId?: string;
  }) {
    return this.find({
      params: {
        filters: {
          and: [
            { column: "variant", method: "ne", value: "customer-memory" },
            ...(props?.sourceId
              ? [{ column: "id", method: "eq" as const, value: props.sourceId }]
              : []),
            ...(props?.afterId
              ? [{ column: "id", method: "gt" as const, value: props.afterId }]
              : []),
          ],
        },
        limit: props?.limit,
        orderBy: { and: [{ column: "id", method: "asc" }] },
      },
    });
  }
  async getStatus() {
    const sourceCount = await this.count();
    const chunkCount = await this.module.chunk.count();

    return {
      sources: sourceCount,
      chunks: chunkCount,
    };
  }
  async upsertSourceBySlug(
    input: KnowledgeSourceInput,
    preserveExisting = false,
  ): Promise<Source> {
    return this.withTransaction(async (scope) => {
      await scope.owner().lockSlug(input.slug);
      const [existing] = await scope.find({
        params: {
          filters: {
            and: [{ column: "slug", method: "eq", value: input.slug }],
          },
        },
      });
      if (existing && preserveExisting) return existing;
      const source = (await scope.saveRecord({
        id: existing?.id,
        data: {
          ...existing,
          ...input,
          adminTitle: input.title,
          contentHash: hashContent(input.content),
          ...(!existing
            ? { indexedContentHash: null, lastIndexedAt: null }
            : {}),
        },
      }))!;
      return source;
    });
  }
  private async lockFiles(
    fileIds: string[],
    mode: "key share" | "update" = "key share",
    validate = true,
  ) {
    const ids = [...new Set(fileIds)];
    const files = await this.modules.fileStorage.file.lock(ids, mode);
    if (files.length !== ids.length) {
      const found = new Set(files.map((file) => file.id));
      throw Object.assign(new Error("Stored file was not found."), {
        code: "KNOWLEDGE_FILES_NOT_FOUND" as const,
        fileIds: ids.filter((id) => !found.has(id)),
      });
    }
    if (validate)
      for (const file of files) {
        assertKnowledgeAttachmentBytes({
          bytes: new Uint8Array(),
          name: file.extension ? "file." + file.extension : file.adminTitle,
          mimeType: file.mimeType || undefined,
        });
        assertKnowledgeAttachmentBytes({
          bytes: await this.modules.fileStorage.file.readBytes(file),
          name: file.file || file.adminTitle,
          mimeType: file.mimeType || undefined,
        });
      }
    return files;
  }
  async validateAttachments(fileIds: string[]) {
    await this.loadValidatedFiles(fileIds);
  }

  private async loadValidatedFiles(fileIds: string[]) {
    const ids = [...new Set(fileIds)];
    if (!ids.length) return [];
    const files = await this.modules.fileStorage.file.find({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    });
    if (files.length !== ids.length) {
      const found = new Set(files.map((file) => file.id));
      throw Object.assign(new Error("Stored file was not found."), {
        code: "KNOWLEDGE_FILES_NOT_FOUND" as const,
        fileIds: ids.filter((id) => !found.has(id)),
      });
    }
    for (const file of files) {
      assertKnowledgeAttachmentBytes({
        bytes: new Uint8Array(),
        name: file.extension ? "file." + file.extension : file.file,
        mimeType: file.mimeType || undefined,
      });
      assertKnowledgeAttachmentBytes({
        bytes: await this.modules.fileStorage.file.readBytes(file),
        name: file.file,
        mimeType: file.mimeType || undefined,
      });
    }
    return ids.map((id) => files.find((file) => file.id === id)!);
  }

  async prepareSourceEdit(
    props: IUpdateSourceProps,
  ): Promise<IPreparedSourceEdit> {
    const source = await this.findSourceById(props.sourceId);
    if (!source) {
      throw new Error("Not Found error. Knowledge Source is unavailable.");
    }
    this.assertExpectedContent(source, props.expectedContentHash);
    const files = await this.sourceFiles(source.id, false);
    const oldIds = new Set(files.map(({ file }) => file.id));
    const newFiles = await this.loadValidatedFiles(
      (props.fileIds ?? []).filter((id) => !oldIds.has(id)),
    );
    return { source, files, newFiles };
  }

  async publishSourceEdit(
    props: IUpdateSourceProps,
    edit: IPreparedSourceEdit,
    prepared: IPreparedContent,
  ) {
    const revision = this.revision(
      edit.source.id,
      edit.source.contentHash,
      edit.files,
    );
    return this.withTransaction(async (scope) => {
      const files = await scope.lockIndexFiles(
        revision,
        edit.newFiles.map(({ id }) => id),
      );
      for (const expected of edit.newFiles) {
        const actual = files.find(({ id }) => id === expected.id);
        if (!actual || !scope.sameFileVersion(actual, expected)) {
          throw new Error(
            "Conflict error. Knowledge attachment changed. Refresh and retry.",
          );
        }
      }
      const [source] = await scope.owner().lock([edit.source.id]);
      await scope.lockPrivateIndexFiles(revision.privateFileIds);
      await scope.assertPreparedRevision(source, edit);
      await scope.module.sourcesToFileStorageModuleFiles.append(
        edit.source.id,
        edit.newFiles.map(({ id }) => id),
      );
      return scope.savePreparedContent(source, prepared, props);
    });
  }

  private sameFileVersion(file: StoredFile, expected: StoredFile) {
    return (
      file.file === expected.file &&
      file.adminTitle === expected.adminTitle &&
      file.extension === expected.extension &&
      file.mimeType === expected.mimeType &&
      JSON.stringify(file.alt) === JSON.stringify(expected.alt) &&
      new Date(file.updatedAt).getTime() ===
        new Date(expected.updatedAt).getTime()
    );
  }

  private assertExpectedContent(source: Source, expectedContentHash?: string) {
    if (
      expectedContentHash !== undefined &&
      source.contentHash !== expectedContentHash
    ) {
      throw new Error(
        "Conflict error. Knowledge Source changed. Refresh and retry.",
      );
    }
  }

  private async assertPreparedRevision(
    source: Source | undefined,
    edit: Pick<IPreparedSourceEdit, "source" | "files">,
  ) {
    if (
      !source ||
      source.contentHash !== edit.source.contentHash ||
      new Date(source.updatedAt).getTime() !==
        new Date(edit.source.updatedAt).getTime() ||
      attachmentSnapshot(await this.sourceFiles(source.id, false)) !==
        attachmentSnapshot(edit.files)
    ) {
      throw new Error(
        "Conflict error. Knowledge Source changed. Refresh and retry.",
      );
    }
  }

  private async savePreparedContent(
    source: Source,
    prepared: IPreparedContent,
    props?: IUpdateSourceProps,
  ) {
    if (prepared.chunks) {
      await this.replaceChunks(source.id, prepared.chunks);
    }
    const contentHash = hashContent(prepared.content);
    return (await this.saveRecord({
      id: source.id,
      data: {
        ...source,
        content: prepared.content,
        contentHash,
        ...(prepared.chunks && {
          indexedContentHash: contentHash,
          lastIndexedAt: new Date(),
        }),
        ...(props?.title !== undefined && { title: props.title }),
        ...(props?.description !== undefined && {
          description: props.description,
        }),
      },
    }))!;
  }
  async updateSource(props: IUpdateSourceProps) {
    const update = await this.updateSourceWithAttachments(props);

    return update?.source || null;
  }
  async updateSourceWithAttachments(
    props: IUpdateSourceProps,
  ): Promise<{ source: Source; attachmentsChanged: boolean } | null> {
    return this.withTransaction(async (scope) => {
      await scope.lockFiles(props.fileIds || []);
      const [source] = await scope.owner().lock([props.sourceId]);
      if (!source)
        throw new Error(
          "Knowledge Source " + props.sourceId + " was not found.",
        );
      if (
        props.expectedContentHash !== undefined &&
        source.contentHash !== props.expectedContentHash
      )
        return null;
      const content = props.content ?? props.data?.content ?? source.content;
      const updated = (await scope.saveRecord({
        id: source.id,
        data: {
          ...source,
          ...props.data,
          id: source.id,
          content,
          contentHash: hashContent(content),
          indexedContentHash: source.indexedContentHash,
          lastIndexedAt: source.lastIndexedAt,
          ...(props.title !== undefined ? { title: props.title } : {}),
          ...(props.description !== undefined
            ? { description: props.description }
            : {}),
        },
      }))!;
      const attachmentsChanged =
        await scope.module.sourcesToFileStorageModuleFiles.append(
          source.id,
          props.fileIds || [],
        );
      if (attachmentsChanged) await scope.invalidateSources([updated]);
      const loadedSource = await scope.findById({ id: source.id });

      return {
        source: loadedSource!,
        attachmentsChanged,
      };
    });
  }
  async deleteSourceWithDerivedData(sourceId: string): Promise<Source | null> {
    return this.withTransaction(async (scope) => {
      const [source] = await scope.owner().lock([sourceId]);
      if (!source) return null;
      return scope.delete({ id: sourceId, cascade: true });
    });
  }

  private async clearSourceChunks(sourceIds: string[]) {
    const ids = await this.module.sourcesToChunks.unlinkSources(sourceIds);
    await this.module.sourcesToChunks.removeUnlinkedChunks(ids);
  }
  async clearDerivedData() {
    return this.withTransaction(async (scope) => {
      const candidates = await scope.find();
      const sources = await scope
        .owner()
        .lock(candidates.map((source) => source.id));
      await scope.clearSourceChunks(sources.map((source) => source.id));
      // Explicit clear also removes orphan chunks left by historical imports.
      await scope.module.sourcesToChunks.removeUnlinkedChunks(
        (await scope.module.chunk.find()).map(({ id }) => id),
      );
      for (const source of sources)
        await scope.saveRecord({
          id: source.id,
          data: { ...source, indexedContentHash: null, lastIndexedAt: null },
        });
    });
  }
  async invalidateFileContent(
    sourceId: string,
    userContext: string,
    expectedContentHash: string,
  ): Promise<Source | null> {
    return this.withTransaction(async (scope) => {
      const [source] = await scope.owner().lock([sourceId]);
      if (!source || source.contentHash !== expectedContentHash) return null;
      await scope.clearSourceChunks([sourceId]);
      const saved = await scope.saveRecord({
        id: source.id,
        data: {
          ...source,
          content: userContext,
          contentHash: hashContent(userContext),
          description: null,
          indexedContentHash: null,
          lastIndexedAt: null,
        },
      });
      return saved;
    });
  }
  async publishChunks(
    sourceId: string,
    contentHash: string,
    chunks: KnowledgeChunkInput[],
    publication?: IIndexPublication,
  ): Promise<boolean> {
    return this.withTransaction(async (scope) => {
      if (publication) {
        await scope.lockIndexFiles(publication.revision);
      }
      const [source] = await scope.owner().lock([sourceId]);
      if (!source || source.contentHash !== contentHash) return false;
      if (publication) {
        const { key, attemptId, revision } = publication;
        await scope.lockPrivateIndexFiles(revision.privateFileIds);
        const attempts = source.indexAttempts ?? {};
        const attempt = attempts[key];
        if (attempt?.id !== attemptId || attempt.status !== "running") {
          return false;
        }
        const fresh = await scope.indexRevision(sourceId, contentHash);
        if (
          Object.values(attempts).some(
            (entry) =>
              entry.status === "published" && entry.sequence > attempt.sequence,
          )
        ) {
          return false;
        }
        const status =
          fresh.fileSnapshot === revision.fileSnapshot ? "published" : "failed";
        const remaining =
          status === "published"
            ? Object.fromEntries(
                Object.entries(attempts).filter(
                  ([, attempt]) =>
                    attempt.status === "running" ||
                    attempt.status === "uncertain",
                ),
              )
            : attempts;
        await scope.owner().saveIndexAttempts(sourceId, {
          ...remaining,
          [key]: { ...attempt, status },
        });
        if (status === "failed") {
          return false;
        }
      }
      await scope.replaceChunks(sourceId, chunks);
      await scope.saveRecord({
        id: sourceId,
        data: {
          ...source,
          indexedContentHash: contentHash,
          lastIndexedAt: new Date(),
        },
      });
      return true;
    });
  }

  private async replaceChunks(sourceId: string, chunks: KnowledgeChunkInput[]) {
    await this.clearSourceChunks([sourceId]);
    for (const input of chunks) {
      const chunk = await this.module.chunk.create({ data: input });
      await this.module.sourcesToChunks.create({
        data: { sourceId, chunkId: chunk.id, orderIndex: chunk.chunkIndex },
      });
    }
  }

  inIndexTransaction() {
    return (
      this.dependencies().inTransaction ||
      Boolean(consistencyContext.getStore()?.database)
    );
  }

  async indexRevision(
    sourceId: string,
    contentHash: string,
  ): Promise<IIndexRevision> {
    const files = await this.sourceFiles(sourceId, false);
    return this.revision(sourceId, contentHash, files);
  }

  private revision(
    sourceId: string,
    contentHash: string,
    files: SourceFiles,
  ): IIndexRevision {
    const privateFileIds = new Set(
      files
        .filter(({ relation }) =>
          ["private-image", "private-material"].includes(relation.variant),
        )
        .map(({ file }) => file.id),
    );
    return {
      sourceId,
      contentHash,
      fileSnapshot: attachmentSnapshot(files),
      fileIds: files
        .map(({ file }) => file.id)
        .filter((id) => !privateFileIds.has(id)),
      privateFileIds: [...privateFileIds],
    };
  }

  indexAttempts(sourceId: string) {
    return this.owner().indexAttempts(sourceId);
  }

  async claimIndex(props: {
    revision: IIndexRevision;
    key: string;
    observed?: IndexAttempts[string];
    force: boolean;
  }): Promise<{ id: string; start: boolean } | undefined> {
    const { sourceId, contentHash } = props.revision;
    return this.withTransaction(async (scope) => {
      const [source] = await scope.owner().lock([sourceId]);
      if (source?.contentHash !== contentHash) {
        return undefined;
      }
      const fresh = await scope.indexRevision(sourceId, contentHash);
      if (fresh.fileSnapshot !== props.revision.fileSnapshot) {
        return undefined;
      }
      const attempts = source.indexAttempts ?? {};
      const previous = attempts[props.key];
      if (previous?.status === "uncertain") {
        throw Object.assign(
          new Error("Knowledge indexing provider outcome is unknown."),
          { status: 503 },
        );
      }
      if (
        previous?.status === "running" ||
        (previous?.status === "published" &&
          source.indexedContentHash === contentHash &&
          (!props.force ||
            props.observed?.status !== "published" ||
            previous.id !== props.observed.id))
      ) {
        return { id: previous.id, start: false };
      }
      // Only a new request that observed this failure may retry. A concurrent
      // request that was waiting for the lock belongs to the failed attempt.
      if (
        previous?.status === "failed" &&
        (props.observed?.status !== "failed" ||
          props.observed.id !== previous.id)
      ) {
        throw new Error(
          "Conflict error. Knowledge indexing attempt failed. Request reindexing.",
        );
      }
      const id = randomUUID();
      const sequence =
        Math.max(
          0,
          ...Object.values(attempts).map((attempt) => attempt.sequence),
        ) + 1;
      await scope.owner().saveIndexAttempts(sourceId, {
        ...attempts,
        [props.key]: { id, status: "running", sequence },
      });
      return { id, start: true };
    });
  }

  async failIndexAttempt(
    sourceId: string,
    key: string,
    id: string,
    status: "failed" | "uncertain",
  ) {
    await this.withTransaction(async (scope) => {
      const [source] = await scope.owner().lock([sourceId]);
      const attempts = source?.indexAttempts ?? {};
      if (attempts[key]?.id === id && attempts[key].status === "running") {
        await scope.owner().saveIndexAttempts(sourceId, {
          ...attempts,
          [key]: { ...attempts[key], status },
        });
      }
    });
  }

  private async lockIndexFiles(
    revision: IIndexRevision,
    extraIds: string[] = [],
  ) {
    return this.modules.fileStorage.file.lock(
      [...revision.fileIds, ...extraIds],
      "update",
    );
  }

  private async lockPrivateIndexFiles(ids: string[]) {
    if (!ids.length) {
      return;
    }
    await this.modules.fileStorage.file.privateContent.metadataByIds(ids, {
      lock: true,
    });
  }
  async saveAnalyzedContent(props: {
    sourceId: string;
    expectedContentHash: string;
    fileSnapshot: string;
    content: string;
  }): Promise<Source | null> {
    return this.withTransaction(async (scope) => {
      const [source] = await scope.owner().lock([props.sourceId]);
      if (!source || source.contentHash !== props.expectedContentHash)
        return null;
      if (
        attachmentSnapshot(await scope.sourceFiles(source.id, false)) !==
        props.fileSnapshot
      )
        return null;
      const saved = await scope.saveRecord({
        id: source.id,
        data: {
          ...source,
          content: props.content,
          contentHash: hashContent(props.content),
        },
      });
      return saved;
    });
  }
  readFileBytes(file: { file: string | null }) {
    return this.modules.fileStorage.file.readBytes(file);
  }
  sourceFiles(sourceId: string, verifyBytes?: boolean) {
    if (verifyBytes === undefined) {
      return this.module.sourcesToFileStorageModuleFiles.sourceFiles(sourceId);
    }
    return this.module.sourcesToFileStorageModuleFiles.sourceFiles(
      sourceId,
      verifyBytes,
    );
  }
  private async attachedSources(fileId: string) {
    const files = this.module.sourcesToFileStorageModuleFiles.indexBindings();
    const sources = this.owner().indexOwners();
    await files.track({
      and: [{ column: "fileStorageModuleFileId", method: "eq", value: fileId }],
    });
    await sources.track();
    const attached = this.readQueries
      .select({ id: files.records.sourceId })
      .from(files.records)
      .where(eq(files.records.fileStorageModuleFileId, fileId));
    return this.readQueries
      .select()
      .from(sources.records)
      .where(inArray(sources.records.id, attached))
      .orderBy(sources.records.id)
      .for("update");
  }

  async invalidateFileSources(fileId: string) {
    await this.withTransaction(async (scope) => {
      const sources = await scope.attachedSources(fileId);
      await scope.invalidateSources(sources);
    });
  }

  private async invalidateSources(sources: Source[]) {
    for (const source of sources) {
      const content = readUserContext(source.content);
      await this.clearSourceChunks([source.id]);
      if (source.deletedAt) {
        await this.owner().clearHiddenIndex(
          source.id,
          content,
          hashContent(content),
        );
        continue;
      }
      await this.saveRecord({
        id: source.id,
        data: {
          ...source,
          content,
          contentHash: hashContent(content),
          indexedContentHash: null,
          lastIndexedAt: null,
          description: null,
        },
      });
    }
  }
  async mutateFileRelation(props: IFileRelationMutation) {
    if (
      ["private-image", "private-material"].includes(props.data?.variant ?? "")
    ) {
      throw new Error(
        "Validation error. Attach private images from the authorized conversation.",
      );
    }
    return this.withTransaction(async (scope) => {
      const relationService = scope.module.sourcesToFileStorageModuleFiles;
      let previous;
      if (props.id) {
        previous = await relationService.findById({
          id: props.id,
          ...(props.action === "restore" && {
            params: { deleted: "only" as const },
          }),
        });
      } else {
        previous = null;
      }
      if (props.action !== "create" && !previous)
        throw new Error(
          "Not Found error. Knowledge file relation was not found.",
        );
      const ids = [
        previous?.fileStorageModuleFileId,
        props.data?.fileStorageModuleFileId,
      ].filter(Boolean) as string[];
      if (
        previous &&
        ["private-image", "private-material"].includes(previous.variant)
      ) {
        if (props.action === "update")
          throw new Error(
            "Permission error. Private attachments require the owning operation",
          );
        await scope.lockPrivateIndexFiles(ids);
      } else {
        await scope.lockFiles(ids, "key share", props.action !== "delete");
      }
      const sourceIds = [
        ...new Set([previous?.sourceId, props.data?.sourceId].filter(Boolean)),
      ] as string[];
      const sources = await scope.owner().lock(sourceIds);
      if (previous && props.action !== "restore") {
        const current = await relationService.lockById(previous.id);
        if (
          !current ||
          current.sourceId !== previous.sourceId ||
          current.fileStorageModuleFileId !== previous.fileStorageModuleFileId
        )
          throw new Error(
            "Conflict error. Knowledge file relation changed. Retry the operation.",
          );
      }
      let relation;
      if (props.action === "create") {
        relation = await relationService.create({ data: props.data });
      } else if (props.action === "delete") {
        relation = await relationService.delete({
          id: props.id!,
          cascade: props.cascade,
        });
      } else if (props.action === "restore") {
        relation = await relationService.restore({
          id: props.id!,
          deletedAt: props.deletedAt!,
        });
      } else {
        relation = await relationService.update({
          id: props.id!,
          data: { ...previous!, ...props.data },
        });
      }
      await scope.invalidateSources(sources);
      return { relation, sourceIds };
    });
  }
  async mutateStoredFile(props: {
    action: "update" | "delete";
    id: string;
    data?: any;
  }) {
    const previous = await this.modules.fileStorage.file.findById({
      id: props.id,
    });
    if (!previous) {
      throw new Error("Not Found error. Stored file was not found.");
    }
    const fileLinks = await this.storedFileLinks(props.id);
    const sourceIds = [
      ...new Set(fileLinks.map((link) => link.sourceId)),
    ].sort();
    const next = { ...previous, ...props.data };
    if (props.action === "update" && sourceIds.length) {
      assertKnowledgeAttachmentBytes({
        bytes: new Uint8Array(),
        name: next.extension ? "file." + next.extension : next.file,
        mimeType: next.mimeType || undefined,
      });
      assertKnowledgeAttachmentBytes({
        bytes: await this.modules.fileStorage.file.readBytes(next),
        name: next.file || next.adminTitle,
        mimeType: next.mimeType || undefined,
      });
    }
    const edits = await Promise.all(
      sourceIds.map(async (id) => {
        const source = await this.findSourceById(id);
        if (!source) {
          throw new Error("Conflict error. Attached Knowledge Source changed.");
        }
        const files = await this.sourceFiles(id, false);
        const nextFiles = files.flatMap((entry) => {
          if (entry.file.id !== props.id) {
            return [entry];
          }
          return props.action === "delete" ? [] : [{ ...entry, file: next }];
        });
        const prepared = await this.dependencies().prepareStoredFileSource(
          source,
          nextFiles,
        );
        return { source, files, prepared };
      }),
    );
    const revisions = edits.map(({ source, files }) =>
      this.revision(source.id, source.contentHash, files),
    );
    return this.withTransaction(async (scope) => {
      await scope.lockFiles(
        [props.id, ...revisions.flatMap(({ fileIds }) => fileIds)],
        "update",
        false,
      );
      const sources = await scope.owner().lock(sourceIds);
      const byId = new Map(sources.map((source) => [source.id, source]));
      await scope.lockPrivateIndexFiles(
        revisions.flatMap(({ privateFileIds }) => privateFileIds),
      );
      const fileService = scope.modules.fileStorage.file;
      const current = await fileService.findById({ id: props.id });
      const currentLinks = await scope.storedFileLinks(props.id);
      const ids = (links: typeof fileLinks) =>
        links
          .map(({ id }) => id)
          .sort()
          .join();
      if (
        !current ||
        !scope.sameFileVersion(current, previous) ||
        ids(currentLinks) !== ids(fileLinks)
      ) {
        throw new Error(
          "Conflict error. Stored File or its Knowledge associations changed.",
        );
      }
      for (const edit of edits) {
        await scope.assertPreparedRevision(byId.get(edit.source.id), edit);
      }
      let file;
      if (props.action === "delete") {
        // The File lifecycle invalidates derived data. Keep links for restoration.
        file = await fileService.delete({ id: props.id });
      } else {
        file = await fileService.update({
          id: props.id,
          data: { ...current, ...props.data },
        });
        if (!file) {
          throw new Error(
            "Conflict error. Stored File update did not persist.",
          );
        }
      }
      for (const edit of edits) {
        const source = byId.get(edit.source.id)!;
        if (edit.prepared) {
          await scope.savePreparedContent(source, edit.prepared, {
            sourceId: source.id,
            description: null,
          });
        } else {
          await scope.invalidateSources([source]);
        }
      }
      return { file, sourceIds };
    });
  }

  private storedFileLinks(id: string) {
    return this.module.sourcesToFileStorageModuleFiles.find({
      params: {
        filters: {
          and: [{ column: "fileStorageModuleFileId", method: "eq", value: id }],
        },
      },
    });
  }
  async attachFiles(sourceId: string, fileIds: string[]) {
    if (!fileIds.length) return;
    return this.withTransaction(async (scope) => {
      await scope.lockFiles(fileIds);
      const sources = await scope.owner().lock([sourceId]);
      if (!sources.length)
        throw new Error("Not Found error. Knowledge Source was not found.");
      if (
        await scope.module.sourcesToFileStorageModuleFiles.append(
          sourceId,
          fileIds,
        )
      ) {
        await scope.invalidateSources(sources);
      }
    });
  }
  // Called by the employee conversation after resolving the attachment in its authorized thread.
  async attachPrivateImage(
    sourceId: string,
    image: { id: string; digest: string },
  ) {
    return this.withTransaction(async (scope) => {
      const [source] = await scope.owner().lock([sourceId]);
      if (!source) {
        throw new Error("Not Found error. Knowledge Source was not found.");
      }
      const file =
        await scope.modules.fileStorage.file.privateContent.findById(image);
      if (
        !file ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.mimeType)
      ) {
        throw new Error("Validation error. The training image is unavailable.");
      }
      assertKnowledgeAttachmentBytes({
        name: file.name,
        mimeType: file.mimeType,
        bytes: file.bytes,
      });
      const relations = scope.module.sourcesToFileStorageModuleFiles;
      const links = await relations.forSource(sourceId);
      if (links.some((link) => link.fileStorageModuleFileId === image.id)) {
        return;
      }
      await relations.create({
        data: {
          sourceId,
          fileStorageModuleFileId: image.id,
          variant: "private-image",
          orderIndex: (links.at(-1)?.orderIndex ?? -1) + 1,
        },
      });
      await scope.invalidateSources([source]);
    });
  }

  async editMaterials(
    sourceId: string,
    uploads: File[],
    removeFileIds: string[],
  ) {
    const relations = this.module.sourcesToFileStorageModuleFiles;
    const current = await relations.forSource(sourceId);
    if (
      removeFileIds.some(
        (id) => !current.some((link) => link.fileStorageModuleFileId === id),
      )
    ) {
      throw new Error("Conflict error. The source attachments have changed.");
    }
    for (const link of current) {
      if (removeFileIds.includes(link.fileStorageModuleFileId)) {
        await relations.delete({ id: link.id });
      }
    }
    assertSupportedChatAttachments(uploads);
    let orderIndex =
      Math.max(-1, ...current.map((link) => link.orderIndex)) + 1;
    for (const upload of uploads) {
      const extension = upload.name
        .split(".")
        .pop()!
        .toLowerCase() as keyof typeof CHAT_ATTACHMENT_FORMATS;
      const mimeType = CHAT_ATTACHMENT_FORMATS[extension][0];
      const bytes = new Uint8Array(await upload.arrayBuffer());
      assertKnowledgeAttachmentBytes({ bytes, name: upload.name, mimeType });
      const file =
        await this.modules.fileStorage.file.privateContent.writeKnowledgeMaterial(
          { bytes, name: upload.name, mimeType },
        );
      await relations.create({
        data: {
          sourceId,
          fileStorageModuleFileId: file.id,
          variant: "private-material",
          orderIndex,
        },
      });
      orderIndex++;
    }
  }

  async readPrivateMaterial(sourceId: string, fileId: string) {
    const links =
      await this.module.sourcesToFileStorageModuleFiles.forSource(sourceId);
    const link = links.find((item) => item.fileStorageModuleFileId === fileId);
    if (
      !link ||
      !["private-image", "private-material"].includes(link.variant)
    ) {
      throw new Error("Not Found error. File is not attached to this source.");
    }
    const file = await this.modules.fileStorage.file.privateContent.findById({
      id: fileId,
      ...(link.variant === "private-material" && {
        variant: "knowledge-material",
      }),
    });
    if (
      !file ||
      (link.variant === "private-image" &&
        !["image/jpeg", "image/png", "image/webp"].includes(file.mimeType))
    ) {
      throw new Error("Not Found error. The attached file is unavailable.");
    }
    return file;
  }

  fileSourceIds(fileId: string) {
    return this.module.sourcesToFileStorageModuleFiles.fileSourceIds(fileId);
  }
  async setFiles(
    sourceId: string,
    fileIds: string[],
    expectedFileIds?: string[],
    expectedContentHash?: string,
  ) {
    return this.withTransaction(async (scope) => {
      const previous = await scope.sourceFiles(sourceId);
      // Legacy unsupported files can be detached; only newly attached bytes are validated.
      const existingIds = new Set(previous.map(({ file }) => file.id));
      const retainedPrivateIds = new Set(
        previous
          .filter(({ relation }) =>
            ["private-image", "private-material"].includes(relation.variant),
          )
          .map(({ file }) => file.id),
      );
      await scope.lockFiles(
        fileIds.filter((id) => !retainedPrivateIds.has(id)),
        "key share",
        false,
      );
      await scope.lockFiles(fileIds.filter((id) => !existingIds.has(id)));
      const sources = await scope.owner().lock([sourceId]);
      if (!sources.length)
        throw new Error("Not Found error. Knowledge Source was not found.");
      if (
        expectedContentHash !== undefined &&
        sources[0].contentHash !== expectedContentHash
      )
        throw new Error(
          "Conflict error. Knowledge Source changed. Refresh and retry the operation.",
        );
      await scope.module.sourcesToFileStorageModuleFiles.replace(
        sourceId,
        fileIds,
        expectedFileIds,
      );
      await scope.invalidateSources(sources);
    });
  }
  async ensureFileForSource(props: { sourceId: string; filePath: string }) {
    const slug = props.filePath
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 180);
    const existing = (await this.sourceFiles(props.sourceId)).find(
      ({ file }) => file.slug === slug,
    );
    if (existing) return existing.file;
    const file = await this.modules.fileStorage.file.importPath({
      filePath: props.filePath,
      slug,
      validate: (bytes) =>
        assertKnowledgeAttachmentBytes({ bytes, name: props.filePath }),
    });
    await this.attachFiles(props.sourceId, [file.id]);
    return file;
  }
  freshHeaders(ids: string[], includeCustomerMemory = false) {
    return this.owner().freshHeaders(ids, includeCustomerMemory);
  }
  async hasEmbeddingIndex(
    sourceIds: string[],
    embeddingIndex?: string,
    includeCustomerMemory = false,
  ) {
    if (!sourceIds.length) {
      return false;
    }
    const headers = await this.freshHeaders(sourceIds, includeCustomerMemory);
    const links = await this.module.sourcesToChunks.forSources(
      headers.map((source) => source.id),
    );
    return this.module.chunk.hasEmbeddingIndex(
      links.map((link) => link.chunkId),
      embeddingIndex,
    );
  }

  /** Rank only current, public index entries, without loading Source text. */
  private async searchPublicIndex(props: {
    embedding: number[];
    topK: number;
    minSimilarity?: number;
    embeddingIndex?: string;
  }) {
    const placements =
      this.module.sourcesToChunks.readProjection("search_links");
    const sources = this.readProjection("search_sources");
    const chunks = this.module.chunk.readProjection("search_chunks");
    await placements.track();
    await sources.track();
    await chunks.track();
    const link = placements.records;
    const source = sources.records;
    const chunk = chunks.records;
    const vector = `[${props.embedding.join(",")}]`;
    const distance = sql<number>`${chunk.embedding} <=> ${vector}::vector`;
    const rows = await this.readQueries
      .select({
        id: chunk.id,
        text: chunk.text,
        chunkIndex: chunk.chunkIndex,
        metadata: chunk.metadata,
        distance,
        similarity: sql<number>`1 - (${distance})`,
        sourceId: source.id,
        sourceTitle: source.title,
        sourceVersion: source.contentHash,
      })
      .from(chunk)
      .innerJoin(link, eq(link.chunkId, chunk.id))
      .innerJoin(source, eq(source.id, link.sourceId))
      .where(
        and(
          eq(source.indexedContentHash, source.contentHash),
          ne(source.variant, "customer-memory"),
          props.embeddingIndex
            ? sql`${chunk.metadata}->>'embeddingIndex' = ${props.embeddingIndex}`
            : sql`${chunk.metadata}->>'embeddingIndex' IS NULL`,
          sql`1 - (${distance}) >= ${props.minSimilarity ?? -1}`,
        ),
      )
      .orderBy(distance)
      .limit(props.topK);
    return rows.map((row) => ({
      ...row,
      distance: Number(row.distance),
      similarity: Number(row.similarity),
    }));
  }

  async searchChunks(props: {
    embedding: number[];
    topK: number;
    minSimilarity?: number;
    sourceIds?: string[];
    embeddingIndex?: string;
    includeCustomerMemory?: boolean;
  }): Promise<KnowledgeSearchResult[]> {
    if (
      (props.includeCustomerMemory && !props.sourceIds) ||
      (props.embeddingIndex &&
        (props.embedding.length !== 768 ||
          props.embedding.some((value) => !Number.isFinite(value))))
    ) {
      throw new Error(
        "Validation error. A scoped query requires the index dimensions and source IDs",
      );
    }
    if (props.sourceIds && !props.sourceIds.length) {
      return [];
    }
    if (!this.dependencies().inTransaction) {
      return this.dependencies().readSnapshot((source) =>
        source.searchChunks(props),
      );
    }

    if (!props.sourceIds) {
      const rows = await this.searchPublicIndex(props);
      return rows.map((row) => ({ ...row, retrievalRole: "seed" as const }));
    }
    const sources = await this.freshHeaders(
      props.sourceIds,
      props.includeCustomerMemory,
    );
    const links = await this.module.sourcesToChunks.forSources(
      sources.map((source) => source.id),
    );
    const chunks = await this.module.chunk.search({
      ...props,
      ids: links.map((link) => link.chunkId),
    });
    const sourceById = new Map(sources.map((source) => [source.id, source]));
    const linkByChunk = new Map(links.map((link) => [link.chunkId, link]));
    return chunks.flatMap((chunk) => {
      const link = linkByChunk.get(chunk.id);
      const source = link && sourceById.get(link.sourceId);
      if (!source) return [];
      return [
        {
          ...chunk,
          sourceId: source.id,
          sourceTitle: source.title,
          sourceVersion: source.contentHash,
          retrievalRole: "seed" as const,
        },
      ];
    });
  }
  async findNeighborChunks(props: {
    seeds: {
      sourceId: string;
      sourceVersion?: string;
      chunkIndex: number;
      distance?: number | null;
      similarity?: number | null;
    }[];
    window: number;
    embeddingIndex?: string;
    includeCustomerMemory?: boolean;
  }): Promise<KnowledgeSearchResult[]> {
    if (!this.dependencies().inTransaction)
      return this.dependencies().readSnapshot((source) =>
        source.findNeighborChunks(props),
      );
    const result: KnowledgeSearchResult[] = [];
    for (const seed of props.seeds) {
      const [source] = await this.freshHeaders(
        [seed.sourceId],
        props.includeCustomerMemory,
      );
      if (
        !source ||
        (seed.sourceVersion && source.contentHash !== seed.sourceVersion)
      ) {
        continue;
      }
      const links = await this.module.sourcesToChunks.forSources([source.id]);
      if (!links.length) continue;
      const chunks = await this.module.chunk.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "inArray",
                value: links.map((link) => link.chunkId),
              },
              {
                column: "chunkIndex",
                method: "gte",
                value: seed.chunkIndex - props.window,
              },
              {
                column: "chunkIndex",
                method: "lte",
                value: seed.chunkIndex + props.window,
              },
            ],
          },
        },
      });
      for (const chunk of chunks.sort((a, b) => a.chunkIndex - b.chunkIndex)) {
        if (
          (chunk.metadata?.embeddingIndex ?? undefined) !== props.embeddingIndex
        ) {
          continue;
        }
        result.push({
          id: chunk.id,
          text: chunk.text,
          chunkIndex: chunk.chunkIndex,
          metadata: chunk.metadata,
          sourceId: source.id,
          sourceTitle: source.title,
          sourceVersion: source.contentHash,
          distance: seed.distance ?? null,
          similarity: seed.similarity ?? null,
          retrievalRole: "neighbor",
        });
      }
    }
    return result;
  }
}
